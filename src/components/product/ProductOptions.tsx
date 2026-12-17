'use client';

import type { Variant } from '@/lib/types';
import { colorsOf, findVariant, sizesOf } from '@/lib/productUtils';

interface Props {
    variants: Variant[];
    selectedColor: string;
    setSelectedColor: (c: string) => void;
    selectedSize: string;
    setSelectedSize: (s: string) => void;
    quantity: number;
    setQuantity: (q: number) => void;
    maxStock: number;
}

const optBtn = (selected: boolean, disabled: boolean) => `
    min-w-[64px] px-4 py-3 border text-[13px] font-medium transition-colors relative
    ${selected ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-dark)]' : 'border-[var(--border-color)] text-[var(--text-primary)] hover:border-[var(--text-primary)]'}
    ${disabled ? 'opacity-35 cursor-not-allowed line-through' : ''}`;

export function ProductOptions({ variants, selectedColor, setSelectedColor, selectedSize, setSelectedSize, quantity, setQuantity, maxStock }: Props) {
    const colors = colorsOf(variants);
    const sizes = sizesOf(variants);
    const colorStock = (c: string) => variants.filter(v => v.color === c).reduce((s, v) => s + v.stock, 0);

    return (
        <div className="space-y-7">
            {colors.length > 0 && (
                <div>
                    <p className="text-[12px] font-bold tracking-widest text-[var(--text-primary)] mb-3">색상 <span className="font-normal text-[var(--text-secondary)] ml-2">{selectedColor}</span></p>
                    <div className="flex flex-wrap gap-2">
                        {colors.map(c => {
                            const out = colorStock(c) <= 0;
                            return (
                                <button key={c} disabled={out} onClick={() => setSelectedColor(c)} className={optBtn(selectedColor === c, out)}>
                                    {c}{out && ' (품절)'}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {sizes.length > 0 && (
                <div>
                    <p className="text-[12px] font-bold tracking-widest text-[var(--text-primary)] mb-3">사이즈 <span className="font-normal text-[var(--text-secondary)] ml-2">{selectedSize}</span></p>
                    <div className="flex flex-wrap gap-2">
                        {sizes.map(s => {
                            const v = findVariant(variants, colors.length ? selectedColor : '', s);
                            const out = !v || v.stock <= 0;
                            return (
                                <button key={s} disabled={out} onClick={() => setSelectedSize(s)} className={optBtn(selectedSize === s, out)}>
                                    {s}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            <div>
                <p className="text-[12px] font-bold tracking-widest text-[var(--text-primary)] mb-3">수량</p>
                <div className="flex items-center gap-4">
                    <div className="flex items-center border border-[var(--border-color)]">
                        <button className="w-12 h-12 text-lg disabled:opacity-30" onClick={() => setQuantity(Math.max(1, quantity - 1))} disabled={quantity <= 1}>−</button>
                        <span className="w-12 text-center text-[15px] font-medium">{quantity}</span>
                        <button className="w-12 h-12 text-lg disabled:opacity-30" onClick={() => setQuantity(Math.min(maxStock, quantity + 1))} disabled={quantity >= maxStock}>+</button>
                    </div>
                    {maxStock > 0 && maxStock <= 5 && <span className="text-[13px] text-red-600 font-medium">남은 수량 {maxStock}개</span>}
                    {maxStock <= 0 && <span className="text-[13px] text-red-600 font-medium">선택한 옵션은 품절입니다</span>}
                </div>
            </div>
        </div>
    );
}
