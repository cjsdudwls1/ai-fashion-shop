// 관리자 상품 단건 조회 / 수정 / 판매상태 변경 / 삭제
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { adminApi } from '@/lib/server/api';
import { getProductById } from '@/lib/server/products';
import { toDbProduct } from '@/lib/server/productInput';
import { variantKey } from '@/lib/productUtils';
import { revalidatePath } from 'next/cache';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
    return adminApi(async () => {
        const { id } = await params;
        const product = await getProductById(id, true);
        if (!product) return NextResponse.json({ error: '상품을 찾을 수 없습니다.' }, { status: 404 });
        return NextResponse.json({ product });
    });
}

// 전체 수정
export async function PUT(req: NextRequest, { params }: Ctx) {
    return adminApi(async () => {
        const { id } = await params;
        const before = await getProductById(id, true);
        if (!before) return NextResponse.json({ error: '상품을 찾을 수 없습니다.' }, { status: 404 });
        const body = await req.json();
        const row = toDbProduct(body);

        // [초과판매 방지] 수정 화면을 열어둔 사이 주문으로 재고가 줄었으면,
        // 화면의 숫자로 덮어쓰지 않고 '관리자가 바꾼 만큼(증감)'만 현재 재고에 반영한다.
        //   예) 열 때 10개 → 그 사이 2개 판매(현재 8) → 관리자가 10 그대로 저장 → 8 유지
        //       열 때 10개 → 그 사이 2개 판매(현재 8) → 관리자가 15로 저장(+5) → 13
        const loaded: { color?: string; size?: string; stock?: number }[] | undefined = Array.isArray(body.loadedVariants) ? body.loadedVariants : undefined;
        if (loaded) {
            const loadedMap = new Map(loaded.map(v => [variantKey(v.color, v.size), Number(v.stock) || 0]));
            const current = new Map(before.variants.map(v => [variantKey(v.color, v.size), v.stock]));
            row.variants = row.variants.map(v => {
                const k = variantKey(v.color, v.size);
                if (!loadedMap.has(k) || !current.has(k)) return v;
                return { ...v, stock: Math.max(0, current.get(k)! + (v.stock - loadedMap.get(k)!)) };
            });
        }

        const { error } = await supabaseAdmin.from('products').update(row).eq('id', id);
        if (error) throw new Error(error.message);

        // 재고 변경분 기록
        const old = new Map(before.variants.map(v => [variantKey(v.color, v.size), v.stock]));
        const logs = row.variants
            .map(v => ({ v, diff: v.stock - (old.get(variantKey(v.color, v.size)) ?? 0) }))
            .filter(x => x.diff !== 0)
            .map(({ v, diff }) => ({
                product_id: id, product_name: row.name, color: v.color, size: v.size,
                change: diff, stock_after: v.stock, reason: 'edit', memo: '상품 수정',
            }));
        if (logs.length) await supabaseAdmin.from('stock_logs').insert(logs);
        revalidatePath('/', 'layout');
        return NextResponse.json({ success: true });
    });
}

// 판매중/숨김 전환
export async function PATCH(req: NextRequest, { params }: Ctx) {
    return adminApi(async () => {
        const { id } = await params;
        const { isActive } = await req.json();
        const { error } = await supabaseAdmin.from('products')
            .update({ is_active: !!isActive, updated_at: new Date().toISOString() }).eq('id', id);
        if (error) throw new Error(error.message);
        revalidatePath('/', 'layout');
        return NextResponse.json({ success: true });
    });
}

// 삭제 (주문 기록 보존을 위해 실제로는 숨김 + 삭제표시)
export async function DELETE(_req: NextRequest, { params }: Ctx) {
    return adminApi(async () => {
        const { id } = await params;
        const { error } = await supabaseAdmin.from('products')
            .update({ deleted_at: new Date().toISOString(), is_active: false }).eq('id', id);
        if (error) throw new Error(error.message);
        revalidatePath('/', 'layout');
        return NextResponse.json({ success: true });
    });
}
