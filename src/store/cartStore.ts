import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// [2026-03-06] 그룹 H: CartItem 타입을 공유 타입 파일로 이동
// 기존 import 경로 호환을 위해 re-export 유지
// 근거: .docs/refactoring-group-h-type-safety.md L-13
export type { CartItem } from '@/types/cart';
import type { CartItem } from '@/types/cart';

interface CartStore {
    items: CartItem[];
    /** [바로 구매]로 고른 상품: 장바구니에 담긴 다른 상품과 섞이지 않게 따로 보관 */
    buyNowItem: CartItem | null;
    setBuyNowItem: (item: CartItem | null) => void;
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
            buyNowItem: null,
            setBuyNowItem: (item) => set({ buyNowItem: item }),
            addItem: (newItem) => {
                set((state) => {
                    const quantityToAdd = newItem.quantity || 1;
                    const existingItemIndex = state.items.findIndex((item) =>
                        item.id === newItem.id &&
                        item.selectedColor === newItem.selectedColor &&
                        item.selectedSize === newItem.selectedSize
                    );

                    if (existingItemIndex !== -1) {
                        const newItems = [...state.items];
                        newItems[existingItemIndex].quantity += quantityToAdd;
                        return { items: newItems };
                    }
                    return { items: [...state.items, { ...newItem, quantity: quantityToAdd }] };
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
                            ? { ...item, quantity: Math.max(1, quantity) }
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
                    // 바로구매 상품 가격도 최신으로
                    const b = state.buyNowItem;
                    const buyNowItem = b && priceMap[b.id] !== undefined && priceMap[b.id] !== b.price ? { ...b, price: priceMap[b.id] } : b;
                    if (buyNowItem !== b) hasChanges = true;
                    return hasChanges ? { items: newItems, buyNowItem } : state;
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
