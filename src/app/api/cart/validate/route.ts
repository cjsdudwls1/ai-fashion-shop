// POST: 장바구니 상품의 최신 가격/재고/판매여부 확인
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { findVariant } from '@/lib/productUtils';
import type { Variant } from '@/lib/types';
import { safeApi } from '@/lib/server/api';

interface Item { id: string; selectedColor?: string; selectedSize?: string; quantity: number }

export async function POST(req: NextRequest) {
    return safeApi(async () => {
        const { items } = (await req.json()) as { items: Item[] };
        if (!Array.isArray(items)) return NextResponse.json({ error: 'Invalid items' }, { status: 400 });

        const ids = [...new Set(items.map(i => i.id))].filter(id => /^[0-9a-f-]{36}$/i.test(id));
        const { data } = ids.length
            ? await supabaseAdmin.from('products').select('id, name, price, image_url, variants, is_active, deleted_at').in('id', ids)
            : { data: [] };
        const map = new Map((data || []).map(p => [p.id, p]));

        const results = items.map(it => {
            const p = map.get(it.id);
            if (!p || p.deleted_at || p.is_active === false) {
                return { ...it, valid: false, stock: 0, message: '판매 종료된 상품입니다.' };
            }
            const v = findVariant((p.variants || []) as Variant[], it.selectedColor, it.selectedSize);
            if (!v) return { ...it, valid: false, stock: 0, message: '옵션이 변경되었습니다. 다시 담아주세요.' };
            const stock = Number(v.stock) || 0;
            return {
                ...it,
                price: p.price ?? 0,
                title: p.name,
                image_url: p.image_url,
                stock,
                valid: stock >= it.quantity,
                message: stock <= 0 ? '품절' : stock < it.quantity ? `재고 부족 (남은 수량 ${stock}개)` : undefined,
            };
        });
        return NextResponse.json({ results });
    });
}
