// PATCH: 관리자 주문 처리 (입금확인 / 발송 / 배송완료 / 취소 / 메모)
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { adminApi } from '@/lib/server/api';
import { adminCancelOrder, needsRefund, retryCardRefund, UserError } from '@/services/orderService';
import { revalidatePath } from 'next/cache';

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
    return adminApi(async () => {
        const { id } = await params;
        const body = await req.json();
        const action: string = body.action;
        const now = new Date().toISOString();

        const { data: order } = await supabaseAdmin.from('orders').select('id, status, payment_method, paid_at, refunded').eq('id', id).maybeSingle();
        if (!order) throw new UserError('주문을 찾을 수 없습니다.');

        // 상태 전이 규칙: 지정된 이전 상태일 때만 변경
        const update = async (from: string[], patch: Record<string, unknown>) => {
            if (!from.includes(order.status)) throw new UserError('현재 주문 상태에서는 이 작업을 할 수 없습니다. 새로고침 해주세요.');
            const { error } = await supabaseAdmin.from('orders').update({ ...patch, updated_at: now }).eq('id', id).in('status', from);
            if (error) throw new Error(error.message);
        };

        switch (action) {
            case 'confirm_deposit':
                await update(['payment_confirming'], { status: 'paid', paid_at: now });
                break;
            case 'ship': {
                const company = String(body.trackingCompany || '').trim();
                const number = String(body.trackingNumber || '').trim();
                if (!company || !number) throw new UserError('택배사와 송장번호를 입력해주세요.');
                await update(['paid', 'shipped'], { status: 'shipped', tracking_company: company, tracking_number: number, shipped_at: now });
                break;
            }
            case 'deliver':
                await update(['shipped'], { status: 'delivered', delivered_at: now });
                break;
            case 'back_to_paid':
                await update(['shipped', 'delivered'], { status: 'paid' });
                break;
            case 'cancel': {
                const r = await adminCancelOrder(id, String(body.reason || '판매자 취소'), String(body.refundAccount || ''));
                revalidatePath('/', 'layout');
                return NextResponse.json({ success: true, refunded: r.refunded });
            }
            case 'refund_account': {
                // 무통장 환불 계좌 저장/수정
                const { error } = await supabaseAdmin.from('orders')
                    .update({ refund_account: String(body.refundAccount || '').trim().slice(0, 200), updated_at: now }).eq('id', id);
                if (error) throw new Error(error.message);
                break;
            }
            case 'refund_done': {
                // 무통장: 관리자가 고객 계좌로 직접 송금했음을 표시
                if (!needsRefund(order)) throw new UserError('환불할 주문이 아닙니다. 새로고침 해주세요.');
                const { error } = await supabaseAdmin.from('orders').update({ refunded: true, updated_at: now }).eq('id', id);
                if (error) throw new Error(error.message);
                break;
            }
            case 'refund_card':
                // 카드: 자동 환불이 실패했던 주문 다시 환불
                await retryCardRefund(id);
                break;
            case 'memo': {
                const { error } = await supabaseAdmin.from('orders').update({ admin_memo: String(body.memo || ''), updated_at: now }).eq('id', id);
                if (error) throw new Error(error.message);
                break;
            }
            default:
                throw new UserError('알 수 없는 작업입니다.');
        }
        return NextResponse.json({ success: true });
    });
}
