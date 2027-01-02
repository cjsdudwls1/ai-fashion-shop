'use client';

// 장바구니 상품의 최신 가격/재고를 서버에서 확인하고 장바구니에 반영
import { useCartStore } from '@/store/cartStore';

export interface CartCheckResult {
    id: string;
    selectedColor?: string;
    selectedSize?: string;
    title?: string;
    valid: boolean;
    stock: number;
    price?: number;
    message?: string;
}

/** 주문할 상품 목록: 바로구매면 그 상품 하나, 아니면 장바구니 전체 */
export function checkoutItems(buyNow: boolean) {
    const st = useCartStore.getState();
    return buyNow ? (st.buyNowItem ? [st.buyNowItem] : []) : st.items;
}

export async function syncCart(buyNow = false): Promise<CartCheckResult[]> {
    const items = checkoutItems(buyNow);
    if (items.length === 0) return [];
    const res = await fetch('/api/cart/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: items.map(i => ({ id: i.id, selectedColor: i.selectedColor, selectedSize: i.selectedSize, quantity: i.quantity })) }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '재고 확인 중 오류가 발생했습니다.');
    const results: CartCheckResult[] = data.results;

    // 최신 가격 반영
    const priceMap: Record<string, number> = {};
    results.forEach(r => { if (typeof r.price === 'number') priceMap[r.id] = r.price; });
    useCartStore.getState().updatePrices(priceMap);
    return results;
}

/** 문제 있는 상품 안내 문구 */
export function invalidMessage(results: CartCheckResult[]): string | null {
    const st = useCartStore.getState();
    const items = st.buyNowItem ? [...st.items, st.buyNowItem] : st.items;
    const bad = results.filter(r => !r.valid);
    if (bad.length === 0) return null;
    return bad.map(r => {
        const title = r.title || items.find(i => i.id === r.id)?.title || '상품';
        const opt = [r.selectedColor, r.selectedSize].filter(Boolean).join('/');
        return `${title}${opt ? ` (${opt})` : ''}: ${r.message}`;
    }).join('\n');
}
