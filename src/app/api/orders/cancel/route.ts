// POST: 고객 직접 주문 취소 (발송 전까지만)
// - 비회원: { code, phone } 로 본인 확인
// - 회원:   { orderId } + 로그인 세션으로 본인 확인
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { digitsOnly } from '@/lib/orderUtils';
import { getCurrentUser } from '@/lib/authUtils';
import { safeApi } from '@/lib/server/api';
import { customerCancelOrder, UserError } from '@/services/orderService';
import { revalidatePath } from 'next/cache';
import type { Order } from '@/types/order';

export async function POST(req: NextRequest) {
    return safeApi(async () => {
        const body = await req.json();
        const reason = String(body.reason || '').trim().slice(0, 100);
        const refundAccount = String(body.refundAccount || '');

        let order: Order | null = null;
        if (body.code && body.phone) {
            const { data } = await supabaseAdmin.from('orders').select('*')
                .eq('guest_order_code', String(body.code).trim().toUpperCase()).maybeSingle();
            if (data && digitsOnly(data.shipping_phone) === digitsOnly(String(body.phone))) order = data as Order;
        } else if (body.orderId) {
            const user = await getCurrentUser().catch(() => null);
            if (!user) throw new UserError('로그인이 필요합니다.');
            const { data } = await supabaseAdmin.from('orders').select('*').eq('id', String(body.orderId)).maybeSingle();
            if (data && data.user_id === user.id) order = data as Order;
        }
        if (!order) return NextResponse.json({ error: '주문을 찾을 수 없습니다.' }, { status: 404 });

        const r = await customerCancelOrder(order, reason, refundAccount);
        revalidatePath('/', 'layout');
        return NextResponse.json({ success: true, ...r });
    });
}
