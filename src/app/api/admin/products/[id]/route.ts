// 관리자 상품 단건 조회 / 수정 / 판매상태 변경 / 삭제
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { adminApi, throwDbError } from '@/lib/server/api';
import { getProductById } from '@/lib/server/products';
import { toDbProduct } from '@/lib/server/productInput';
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
        const { variants, ...row } = toDbProduct(body);
        // 수정 화면을 열었을 때의 재고 (없으면 화면 값 그대로 저장)
        const baseVariants = Array.isArray(body.baseVariants) ? body.baseVariants : [];

        // 1) 이름·가격·사진 등 재고 외 정보
        const { error } = await supabaseAdmin.from('products').update(row).eq('id', id);
        if (error) throw new Error(error.message);

        // 2) 옵션·재고: 화면을 연 뒤 주문/취소로 바뀐 재고는 살리고, 관리자가 바꾼 만큼만 반영 (DB 함수, 원자적)
        const { error: vErr } = await supabaseAdmin.rpc('save_product_variants', {
            p_product_id: id, p_variants: variants, p_base: baseVariants,
        });
        if (vErr) throwDbError(vErr);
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
