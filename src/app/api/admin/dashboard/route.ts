// GET: 관리자 대시보드 요약
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { adminApi } from '@/lib/server/api';
import { expireStalePendingOrders } from '@/services/orderService';
import { getAllProductsForAdmin } from '@/lib/server/products';
import { totalStock } from '@/lib/productUtils';

const LOW_STOCK = 3;

/** 한국시간 기준 n일 전 자정(UTC ISO) */
function kstDayStart(daysAgo = 0) {
    const now = new Date(Date.now() + 9 * 3600 * 1000);
    now.setUTCHours(0, 0, 0, 0);
    return new Date(now.getTime() - 9 * 3600 * 1000 - daysAgo * 86400 * 1000).toISOString();
}

export async function GET() {
    return adminApi(async () => {
        await expireStalePendingOrders().catch(e => console.error(e));

        const since30 = kstDayStart(29);
        const { data: orders } = await supabaseAdmin
            .from('orders')
            .select('status, total_amount, created_at, paid_at')
            .gte('created_at', since30);

        const sales = (orders || []).filter(o => ['paid', 'shipped', 'delivered'].includes(o.status));
        const today = kstDayStart(0);
        const monthStart = (() => { const d = new Date(Date.now() + 9 * 3600 * 1000); d.setUTCDate(1); d.setUTCHours(0, 0, 0, 0); return new Date(d.getTime() - 9 * 3600 * 1000).toISOString(); })();

        // 최근 7일 일별 매출
        const daily = Array.from({ length: 7 }, (_, i) => {
            const start = kstDayStart(6 - i);
            const end = i === 6 ? new Date(Date.now() + 86400000).toISOString() : kstDayStart(5 - i);
            const list = sales.filter(o => o.created_at >= start && o.created_at < end);
            return { date: start, amount: list.reduce((s, o) => s + o.total_amount, 0), count: list.length };
        });

        const { data: statusRows } = await supabaseAdmin.from('orders').select('status').in('status', ['payment_confirming', 'paid', 'shipped']);
        const cnt = (s: string) => (statusRows || []).filter(r => r.status === s).length;

        // 취소됐는데 아직 환불 안 된 주문
        const { count: refundCount } = await supabaseAdmin.from('orders').select('id', { count: 'exact', head: true })
            .eq('status', 'cancelled').not('paid_at', 'is', null).eq('refunded', false);

        const products = await getAllProductsForAdmin();
        const lowStock = products
            .filter(p => p.isActive)
            .flatMap(p => p.variants.filter(v => v.stock <= LOW_STOCK).map(v => ({ productId: p.id, name: p.name, imageUrl: p.imageUrl, color: v.color, size: v.size, stock: v.stock })))
            .sort((a, b) => a.stock - b.stock)
            .slice(0, 30);

        return NextResponse.json({
            todaySales: sales.filter(o => o.created_at >= today).reduce((s, o) => s + o.total_amount, 0),
            todayOrders: sales.filter(o => o.created_at >= today).length,
            monthSales: sales.filter(o => o.created_at >= monthStart).reduce((s, o) => s + o.total_amount, 0),
            waitingDeposit: cnt('payment_confirming'),
            toShip: cnt('paid'),
            shipping: cnt('shipped'),
            refundCount: refundCount || 0,
            productCount: products.length,
            activeCount: products.filter(p => p.isActive).length,
            soldOutCount: products.filter(p => p.isActive && totalStock(p.variants) === 0).length,
            lowStock,
            daily,
        });
    });
}
