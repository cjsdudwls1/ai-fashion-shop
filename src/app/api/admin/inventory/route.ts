// 재고 관리: GET 최근 재고 변동 기록 / POST 옵션 재고 수량 변경
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { adminApi, throwDbError } from '@/lib/server/api';
import { UserError } from '@/services/orderService';
import { revalidatePath } from 'next/cache';

export async function GET(req: NextRequest) {
    return adminApi(async () => {
        const productId = req.nextUrl.searchParams.get('productId');
        let q = supabaseAdmin.from('stock_logs').select('*').order('created_at', { ascending: false }).limit(100);
        if (productId) q = q.eq('product_id', productId);
        const { data, error } = await q;
        if (error) throw new Error(error.message);
        return NextResponse.json({ logs: data });
    });
}

export async function POST(req: NextRequest) {
    return adminApi(async () => {
        const { changes, memo } = (await req.json()) as {
            changes: { productId: string; color: string; size: string; stock: number; base?: number }[];
            memo?: string;
        };
        if (!Array.isArray(changes) || changes.length === 0) throw new UserError('변경된 재고가 없습니다.');
        for (const c of changes) {
            const stock = Math.round(Number(c.stock));
            if (!Number.isFinite(stock) || stock < 0) throw new UserError('재고는 0 이상의 숫자로 입력해주세요.');
            const { error } = await supabaseAdmin.rpc('set_variant_stock', {
                p_product_id: c.productId, p_color: c.color || '', p_size: c.size || '', p_stock: stock, p_memo: memo || null,
                // 화면을 열었을 때 보던 재고: 그 사이 주문이 들어왔으면 바꾼 만큼만 반영
                p_expected: Number.isFinite(Number(c.base)) ? Math.round(Number(c.base)) : null,
            });
            if (error) throwDbError(error);
        }
        revalidatePath('/', 'layout');
        return NextResponse.json({ success: true, count: changes.length });
    });
}
