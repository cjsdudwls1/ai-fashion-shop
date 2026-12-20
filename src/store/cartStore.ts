import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// [2026-03-06] 그룹 H: CartItem 타입을 공유 타입 파일로 이동
// 기존 import 경로 호환을 위해 re-export 유지
// 근거: .docs/refactoring-group-h-type-safety.md L-13
export type { CartItem } from '@/types/cart';
import type { CartItem } from '@/types/cart';

// 서버 주문 API 가 1~99개만 허용하므로 장바구니에서도 같은 범위로 제한
const MAX_QTY = 99;
const clampQty = (q: number) => Math.min(MAX_QTY, Math.max(1, Math.floor(q) || 1));

interface CartStore {
    items: CartItem[];
    addItem: (item: Omit<CartItem, 'quantity'> & { quantity?: number }) => void;
    removeItem: (id: string, selectedColor?: string, selectedSize?: string) => void;
    updateQuantity: (id: string, selectedColor: string | undefined, selectedSize: string | undefined, quantity: number) => void;
    updatePrices: (priceMap: Record<string, number>) => void;
    clearCart: () => void;
    getTotalPrice: () => number;
    getTotalItems: () => number;
}

export const useCartStore = create<CartStore>()(
    persist(
        (set, get) => ({
            items: [],
            addItem: (newItem) => {
                set((state) => {
                    const quantityToAdd = newItem.quantity || 1;
                    const existingItemIndex = state.items.findIndex((item) =>
                        item.id === newItem.id &&
                        item.selectedColor === newItem.selectedColor &&
                        item.selectedSize === newItem.selectedSize
                    );

                    if (existingItemIndex !== -1) {
                        // 기존 객체를 직접 수정하지 않고 새 객체로 교체 (화면 갱신 누락 방지)
                        const newItems = state.items.map((item, i) =>
                            i === existingItemIndex ? { ...item, quantity: clampQty(item.quantity + quantityToAdd) } : item
                        );
                        return { items: newItems };
                    }
                    return { items: [...state.items, { ...newItem, quantity: clampQty(quantityToAdd) }] };
                });
            },
            removeItem: (id, selectedColor, selectedSize) => {
                set((state) => ({
                    items: state.items.filter((item) =>
                        !(item.id === id && item.selectedColor === selectedColor && item.selectedSize === selectedSize)
                    ),
                }));
            },
            updateQuantity: (id, selectedColor, selectedSize, quantity) => {
                set((state) => ({
                    items: state.items.map((item) =>
                        (item.id === id && item.selectedColor === selectedColor && item.selectedSize === selectedSize)
                            ? { ...item, quantity: clampQty(quantity) }
                            : item
                    ),
                }));
            },
            updatePrices: (priceMap) => {
                set((state) => {
                    let hasChanges = false;
                    const newItems = state.items.map(item => {
                        const newPrice = priceMap[item.id];
                        if (newPrice !== undefined && newPrice !== item.price) {
                            hasChanges = true;
                            return { ...item, price: newPrice };
                        }
                        return item;
                    });
                    return hasChanges ? { items: newItems } : state;
                });
            },
            clearCart: () => {
                set({ items: [] });
            },
            getTotalPrice: () => {
                return get().items.reduce((total, item) => total + item.price * item.quantity, 0);
            },
            getTotalItems: () => {
                return get().items.reduce((total, item) => total + item.quantity, 0);
            },
        }),
        {
            name: 'shopping-cart-storage', // local storage key
        }
    )
);
