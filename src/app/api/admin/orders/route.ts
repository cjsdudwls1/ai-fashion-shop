// GET: 관리자 주문 목록 (?status=paid&q=검색어)
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { adminApi } from '@/lib/server/api';
import { expireStalePendingOrders, needsRefund } from '@/services/orderService';

export async function GET(req: NextRequest) {
    return adminApi(async () => {
        await expireStalePendingOrders().catch(e => console.error(e));

        const status = req.nextUrl.searchParams.get('status') || 'all';
        const q = (req.nextUrl.searchParams.get('q') || '').trim();

        let query = supabaseAdmin
            .from('orders')
            .select('*, order_items ( id, product_id, product_title, product_image, quantity, price_at_purchase, item_option )')
            .order('created_at', { ascending: false })
            .limit(300);
        if (status === 'refund') {
            // 입금/결제 확인 뒤 취소됐는데 아직 환불 안 된 주문
            query = query.eq('status', 'cancelled').not('paid_at', 'is', null).eq('refunded', false);
        } else if (status !== 'all') query = query.eq('status', status);
        else query = query.neq('status', 'pending_payment');
        if (q) {
            const safe = q.replace(/[,%()]/g, '');
            query = query.or(`guest_order_code.ilike.%${safe}%,shipping_name.ilike.%${safe}%,shipping_phone.ilike.%${safe}%,depositor_name.ilike.%${safe}%`);
        }
        const { data, error } = await query;
        if (error) throw new Error(error.message);

        // 상태별 건수 (탭 배지용)
        const { data: all } = await supabaseAdmin.from('orders').select('status, paid_at, refunded');
        const counts: Record<string, number> = {};
        (all || []).forEach(o => {
            counts[o.status] = (counts[o.status] || 0) + 1;
            if (needsRefund(o)) counts.refund = (counts.refund || 0) + 1;
        });

        return NextResponse.json({ orders: data, counts });
    });
}
