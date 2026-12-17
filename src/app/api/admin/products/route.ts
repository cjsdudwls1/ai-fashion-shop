// 관리자 상품 목록 / 등록
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { adminApi } from '@/lib/server/api';
import { getAllProductsForAdmin } from '@/lib/server/products';
import { toDbProduct } from '@/lib/server/productInput';
import { revalidatePath } from 'next/cache';

export async function GET() {
    return adminApi(async () => NextResponse.json({ products: await getAllProductsForAdmin() }));
}

export async function POST(req: NextRequest) {
    return adminApi(async () => {
        const row = toDbProduct(await req.json());
        const { data, error } = await supabaseAdmin.from('products').insert(row).select('id').single();
        if (error) throw new Error(error.message);
        // 처음 등록 재고를 입고 기록으로 남김
        const logs = row.variants.filter(v => v.stock > 0).map(v => ({
            product_id: data.id, product_name: row.name, color: v.color, size: v.size,
            change: v.stock, stock_after: v.stock, reason: 'edit', memo: '상품 등록',
        }));
        if (logs.length) await supabaseAdmin.from('stock_logs').insert(logs);
        revalidatePath('/', 'layout');
        return NextResponse.json({ success: true, id: data.id });
    });
}
