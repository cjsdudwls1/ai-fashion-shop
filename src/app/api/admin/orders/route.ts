// GET: 관리자 주문 목록 (?status=paid&q=검색어)
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { adminApi } from '@/lib/server/api';
import { expireStalePendingOrders } from '@/services/orderService';
import { ORDER_STATUSES } from '@/lib/orderUtils';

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
        if (status !== 'all') query = query.eq('status', status);
        else query = query.neq('status', 'pending_payment');
        if (q) {
            const safe = q.replace(/[,%()]/g, '');
            query = query.or(`guest_order_code.ilike.%${safe}%,shipping_name.ilike.%${safe}%,shipping_phone.ilike.%${safe}%,depositor_name.ilike.%${safe}%`);
        }
        const { data, error } = await query;
        if (error) throw new Error(error.message);

        // 상태별 건수 (탭 배지용)
        // (예전엔 전체 주문을 불러와 셌는데, Supabase 는 한 번에 최대 1000행만 주므로 주문이 쌓이면 숫자가 틀렸음)
        const counts: Record<string, number> = {};
        await Promise.all(ORDER_STATUSES.map(async st => {
            const { count } = await supabaseAdmin.from('orders').select('id', { count: 'exact', head: true }).eq('status', st);
            if (count) counts[st] = count;
        }));

        return NextResponse.json({ orders: data, counts });
    });
}
