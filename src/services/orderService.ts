// 주문 생성 / 결제 확인 / 취소 비즈니스 로직 (서버 전용)
// 원칙: 가격·배송비·재고는 절대 클라이언트 값을 믿지 않고 DB 기준으로 다시 계산한다.
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { generateOrderCode, digitsOnly } from '@/lib/orderUtils';
import type { CreateOrderInput, Order } from '@/types/order';
import { getShopSettings } from '@/lib/server/settings';
import { calcShippingFee } from '@/lib/shipping';
import { variantLabel } from '@/lib/productUtils';
import { getPayment, cancelPayment } from '@/lib/server/portone';
import { sendTelegramNotification } from '@/lib/telegramUtils';

/** 사용자에게 그대로 보여줘도 되는 오류 */
export class UserError extends Error {}

const PENDING_EXPIRE_MINUTES = 30;

export interface CreatedOrder {
    orderId: string;
    orderCode: string;
    totalAmount: number;
    orderName: string;
    paymentId: string | null;
}

export async function createOrder(input: CreateOrderInput, userId: string | null): Promise<CreatedOrder> {
    const { items, shippingInfo: s, paymentMethod } = input;
    const depositorName = (input.depositorName || '').trim();

    // 1. 입력값 검증
    if (!Array.isArray(items) || items.length === 0) throw new UserError('주문할 상품이 없습니다.');
    if (items.length > 50) throw new UserError('한 번에 주문 가능한 상품 수를 초과했습니다.');
    if (paymentMethod !== 'card' && paymentMethod !== 'bank_transfer') throw new UserError('결제 방법을 선택해주세요.');
    if (!s?.name?.trim() || !s?.phone?.trim() || !s?.roadAddress?.trim()) throw new UserError('배송지 정보를 입력해주세요.');
    if (digitsOnly(s.phone).length < 9) throw new UserError('연락처를 정확히 입력해주세요.');
    if (paymentMethod === 'bank_transfer' && !depositorName) throw new UserError('입금자명을 입력해주세요.');
    for (const it of items) {
        if (!Number.isInteger(it.quantity) || it.quantity < 1 || it.quantity > 99) throw new UserError('수량이 올바르지 않습니다.');
    }

    // 2. DB 기준 가격 조회
    const ids = [...new Set(items.map(i => i.id))];
    const { data: products, error } = await supabaseAdmin
        .from('products')
        .select('id, name, price, image_url, is_active, deleted_at')
        .in('id', ids);
    if (error) throw new Error(error.message);
    const map = new Map((products || []).map(p => [p.id, p]));

    const lines = items.map(it => {
        const p = map.get(it.id);
        if (!p || p.deleted_at || p.is_active === false) {
            throw new UserError('판매가 종료된 상품이 장바구니에 있습니다. 장바구니를 확인해주세요.');
        }
        return {
            product_id: p.id,
            product_title: p.name,
            product_image: p.image_url,
            color: it.selectedColor || '',
            size: it.selectedSize || '',
            quantity: it.quantity,
            price: p.price ?? 0,
        };
    });

    const itemsAmount = lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
    const settings = await getShopSettings();
    const shippingFee = calcShippingFee(itemsAmount, settings);
    const totalAmount = itemsAmount + shippingFee;
    if (totalAmount <= 0) throw new UserError('결제 금액이 올바르지 않습니다.');

    const orderName = lines.length > 1 ? `${lines[0].product_title} 외 ${lines.length - 1}건` : lines[0].product_title;
    const orderCode = generateOrderCode();
    const paymentId = paymentMethod === 'card' ? `pay-${orderCode}-${crypto.randomUUID().slice(0, 8)}` : null;
    const fullAddress = `[${s.zonecode || ''}] ${s.roadAddress} ${s.detailAddress || ''}`.trim();

    // 3. 재고 차감 + 주문 저장 (DB 함수 하나로 원자적 처리)
    const { data, error: rpcError } = await supabaseAdmin.rpc('create_order', {
        p_order: {
            user_id: userId || '',
            status: paymentMethod === 'card' ? 'pending_payment' : 'payment_confirming',
            total_amount: totalAmount,
            items_amount: itemsAmount,
            shipping_fee: shippingFee,
            order_name: orderName,
            shipping_name: s.name.trim(),
            shipping_phone: s.phone.trim(),
            shipping_address: fullAddress,
            shipping_memo: (s.memo || '').trim(),
            depositor_name: paymentMethod === 'bank_transfer' ? depositorName : '',
            guest_order_code: orderCode,
            payment_method: paymentMethod,
            payment_id: paymentId || '',
        },
        p_items: lines,
    });
    if (rpcError || !data?.order_id) {
        console.error('[createOrder] rpc error:', rpcError);
        const msg = rpcError?.message || '';
        if (/재고|판매 중|옵션|수량/.test(msg)) throw new UserError(msg);
        throw new Error('주문 저장에 실패했습니다.');
    }

    // 4. 무통장입금은 즉시 알림 (카드는 결제 완료 후)
    if (paymentMethod === 'bank_transfer') {
        notifyNewOrder({
            orderCode, totalAmount, method: '무통장입금', who: `${s.name} (입금자: ${depositorName})`,
            items: lines.map(l => `${l.product_title} [${variantLabel(l.color, l.size)}] x${l.quantity}`).join('\n'),
        });
    }

    return { orderId: data.order_id, orderCode, totalAmount, orderName, paymentId };
}

/** 텔레그램 알림에 붙일 관리자 화면 링크 (휴대폰에서 누르면 바로 해당 주문 목록) */
function adminLink(status: string, label: string): string {
    const base = (process.env.NEXT_PUBLIC_SITE_URL || process.env.URL || '').replace(/\/$/, '');
    return base ? `\n\n👉 <a href="${base}/admin/orders?status=${status}">${label}</a>` : '';
}

function notifyNewOrder(o: { orderCode: string; totalAmount: number; method: string; who: string; items: string }) {
    const isBank = o.method.includes('무통장');
    const msg = `🛍 <b>새 주문</b> (${o.method})\n주문번호: ${o.orderCode}\n주문자: ${escapeHtml(o.who)}\n금액: ${o.totalAmount.toLocaleString()}원\n상품:\n${escapeHtml(o.items)}`
        + adminLink(isBank ? 'payment_confirming' : 'paid', isBank ? '입금 확인하러 가기' : '발송 처리하러 가기');
    sendTelegramNotification(msg).catch(err => console.error('telegram', err));
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function getOrderBy(column: 'id' | 'payment_id', value: string): Promise<Order | null> {
    const { data } = await supabaseAdmin
        .from('orders')
        .select('*, order_items(*)')
        .eq(column, value)
        .maybeSingle();
    return (data as Order) || null;
}

/** 주문 취소 + 재고 복구 (DB 함수). allowed 를 주면 그 상태일 때만 취소 */
export async function cancelOrderInDb(orderId: string, reason: string, allowed?: string[]) {
    const { data, error } = await supabaseAdmin.rpc('cancel_order', {
        p_order_id: orderId, p_reason: reason, ...(allowed ? { p_allowed: allowed } : {}),
    });
    if (error) {
        if (error.code === 'PGRST202' || error.code === '42883') {
            throw new UserError('DB 업데이트가 필요합니다. 판매자에게 문의해주세요.');
        }
        throw new Error(error.message);
    }
    return data as { success: boolean; already: boolean; not_allowed?: boolean; previous_status: string };
}

/**
 * 포트원 결제 상태를 조회해 주문에 반영 (결제완료 페이지 / 웹훅 / 자동정리 공용, 여러 번 호출돼도 안전)
 */
export async function syncPayment(paymentId: string): Promise<{ status: string; orderCode: string | null; message?: string }> {
    const order = await getOrderBy('payment_id', paymentId);
    if (!order) throw new UserError('주문 정보를 찾을 수 없습니다.');

    const payment = await getPayment(paymentId);

    if (payment.status === 'PAID') {
        // 금액 위변조 검사
        if (payment.amount?.total !== order.total_amount) {
            await cancelPayment(paymentId, '결제 금액 불일치').catch(e => console.error(e));
            await cancelOrderInDb(order.id, '결제 금액 불일치 - 자동 환불');
            await supabaseAdmin.from('orders').update({ refunded: true }).eq('id', order.id);
            return { status: 'cancelled', orderCode: order.guest_order_code, message: '결제 금액이 일치하지 않아 자동 환불되었습니다.' };
        }
        if (order.status === 'pending_payment') {
            const { data: updated } = await supabaseAdmin
                .from('orders')
                .update({
                    status: 'paid',
                    paid_at: new Date().toISOString(),
                    pg_provider: payment.channel?.pgProvider || 'portone',
                    pg_transaction_id: payment.transactionId || null,
                    updated_at: new Date().toISOString(),
                })
                .eq('id', order.id)
                .eq('status', 'pending_payment') // 동시 호출 시 한 번만 처리
                .select('id');
            if (updated && updated.length > 0) {
                notifyNewOrder({
                    orderCode: order.guest_order_code || '', totalAmount: order.total_amount, method: '카드결제',
                    who: order.shipping_name,
                    items: (order.order_items || []).map(i => `${i.product_title} [${variantLabel(i.item_option?.color, i.item_option?.size)}] x${i.quantity}`).join('\n'),
                });
            }
            return { status: 'paid', orderCode: order.guest_order_code };
        }
        if (order.status === 'cancelled' && !order.refunded) {
            // 결제창을 너무 오래 띄워 주문이 자동 취소된 뒤 결제된 경우 → 자동 환불
            await cancelPayment(paymentId, '결제 시간 초과로 주문 취소');
            await supabaseAdmin.from('orders').update({ refunded: true }).eq('id', order.id);
            return { status: 'cancelled', orderCode: order.guest_order_code, message: '결제 시간이 초과되어 주문이 취소되었고, 결제는 자동 환불되었습니다.' };
        }
        return { status: order.status, orderCode: order.guest_order_code };
    }

    if (['FAILED', 'CANCELLED'].includes(payment.status) && order.status === 'pending_payment') {
        await cancelOrderInDb(order.id, '결제 실패/취소');
        return { status: 'cancelled', orderCode: order.guest_order_code, message: '결제가 완료되지 않았습니다.' };
    }

    return { status: order.status, orderCode: order.guest_order_code };
}

/** 고객이 결제창을 닫았을 때: 결제 진행중 주문을 취소하고 재고 복구 */
export async function cancelPendingOrder(paymentId: string): Promise<void> {
    const order = await getOrderBy('payment_id', paymentId);
    if (!order || order.status !== 'pending_payment') return;
    // 혹시 실제로는 결제가 됐는지 확인
    try {
        const payment = await getPayment(paymentId);
        if (payment.status === 'PAID') {
            await syncPayment(paymentId);
            return;
        }
    } catch {
        // 결제 시도 기록이 없으면(404) 그냥 취소
    }
    await cancelOrderInDb(order.id, '고객 결제 취소');
}

/** 30분 넘게 '결제 진행중'인 주문 자동 정리 (관리자 화면 열 때 실행) */
export async function expireStalePendingOrders(): Promise<number> {
    const cutoff = new Date(Date.now() - PENDING_EXPIRE_MINUTES * 60 * 1000).toISOString();
    const { data } = await supabaseAdmin
        .from('orders')
        .select('id, payment_id')
        .eq('status', 'pending_payment')
        .lt('created_at', cutoff)
        .limit(50);
    let count = 0;
    for (const o of data || []) {
        try {
            if (o.payment_id) {
                const r = await syncPayment(o.payment_id).catch(() => null);
                if (r && r.status !== 'pending_payment') continue;
            }
            await cancelOrderInDb(o.id, '결제 시간 초과 (자동 취소)');
            count++;
        } catch (e) {
            console.error('[expireStalePendingOrders]', e);
        }
    }
    return count;
}

/** 관리자 주문 취소: 카드결제는 포트원 환불까지 처리. 무통장은 환불 계좌만 기록 */
export async function adminCancelOrder(orderId: string, reason: string, refundAccount?: string): Promise<{ refunded: boolean }> {
    const order = await getOrderBy('id', orderId);
    if (!order) throw new UserError('주문을 찾을 수 없습니다.');
    if (order.status === 'cancelled') throw new UserError('이미 취소된 주문입니다.');
    if (refundAccount?.trim()) {
        await supabaseAdmin.from('orders').update({ refund_account: refundAccount.trim().slice(0, 200) }).eq('id', orderId);
    }

    let refunded = false;
    if (order.payment_method === 'card' && order.payment_id && !order.refunded && order.status !== 'pending_payment') {
        await cancelPayment(order.payment_id, reason || '판매자 주문 취소');
        refunded = true;
    }
    await cancelOrderInDb(orderId, reason || '판매자 취소');
    if (refunded) await supabaseAdmin.from('orders').update({ refunded: true }).eq('id', orderId);
    return { refunded };
}

/** 취소됐지만 아직 돈을 돌려주지 않은 주문인지 (입금/결제가 확인된 뒤 취소된 경우) */
export function needsRefund(o: Pick<Order, 'status' | 'paid_at' | 'refunded'>): boolean {
    return o.status === 'cancelled' && !!o.paid_at && !o.refunded;
}

/** 고객이 직접 취소할 수 있는 상태: 입금 대기 / 발송 전 */
export const CUSTOMER_CANCELABLE = ['payment_confirming', 'paid'];

/**
 * 고객 직접 취소 (발송 전까지만)
 * - 입금 전: 바로 취소 + 재고 복구
 * - 카드결제: 취소 + 카드 환불
 * - 무통장 입금 완료: 취소 + 환불 계좌 기록 → 관리자가 '환불 필요'에서 송금
 */
export async function customerCancelOrder(
    order: Order,
    reason: string,
    refundAccount: string,
): Promise<{ refunded: boolean; needsManualRefund: boolean }> {
    if (!CUSTOMER_CANCELABLE.includes(order.status)) {
        throw new UserError('이미 발송 준비가 시작되어 직접 취소할 수 없습니다. 판매자에게 연락해주세요.');
    }
    const isCard = order.payment_method === 'card';
    const wasPaid = order.status === 'paid';
    const account = refundAccount.trim().slice(0, 200);
    if (wasPaid && !isCard && !account) throw new UserError('환불받으실 계좌를 입력해주세요.');

    // 1) 상태 확인과 취소를 DB에서 한 번에 (그 사이 관리자가 발송 처리했으면 취소 안 됨)
    const r = await cancelOrderInDb(order.id, `고객 취소: ${reason || '사유 없음'}`.slice(0, 200), CUSTOMER_CANCELABLE);
    if (r.not_allowed) throw new UserError('방금 발송 처리되어 직접 취소할 수 없습니다. 판매자에게 연락해주세요.');
    if (account) await supabaseAdmin.from('orders').update({ refund_account: account }).eq('id', order.id);

    // 2) 카드결제는 바로 환불. 실패하면 관리자 '환불 필요' 목록에 남는다.
    let refunded = false;
    if (wasPaid && isCard && order.payment_id) {
        try {
            await cancelPayment(order.payment_id, '고객 주문 취소');
            await supabaseAdmin.from('orders').update({ refunded: true }).eq('id', order.id);
            refunded = true;
        } catch (e) {
            console.error('[customerCancelOrder] card refund', e);
        }
    }
    const needsManualRefund = wasPaid && !refunded;

    const lines = [
        `❌ <b>고객이 주문을 취소했어요</b>`,
        `주문번호: ${order.guest_order_code}`,
        `주문자: ${escapeHtml(order.shipping_name || '')}`,
        `금액: ${order.total_amount.toLocaleString()}원`,
        `사유: ${escapeHtml(reason || '-')}`,
        needsManualRefund
            ? (isCard ? '⚠️ 카드 자동 환불 실패 → 관리자 화면 [환불 필요]에서 처리해주세요' : `💸 환불 필요: ${escapeHtml(account)}`)
            : wasPaid ? '카드 환불 완료' : '입금 전 취소 (환불 없음)',
        '재고는 자동으로 복구됐습니다.',
    ];
    const link = needsManualRefund ? adminLink('refund', '환불 처리하러 가기') : adminLink('cancelled', '취소 주문 보기');
    sendTelegramNotification(lines.join('\n') + link).catch(err => console.error('telegram', err));
    return { refunded, needsManualRefund };
}

/** 관리자: 카드결제 환불 다시 시도 (취소는 됐는데 카드 환불이 실패한 경우) */
export async function retryCardRefund(orderId: string): Promise<void> {
    const order = await getOrderBy('id', orderId);
    if (!order) throw new UserError('주문을 찾을 수 없습니다.');
    if (!needsRefund(order) || order.payment_method !== 'card' || !order.payment_id) {
        throw new UserError('카드 환불할 주문이 아닙니다. 새로고침 해주세요.');
    }
    await cancelPayment(order.payment_id, '주문 취소 환불');
    await supabaseAdmin.from('orders').update({ refunded: true, updated_at: new Date().toISOString() }).eq('id', orderId);
}
