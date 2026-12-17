// 상품 카드 (목록/홈 공용, 서버 컴포넌트에서도 사용 가능)
import Image from 'next/image';
import Link from 'next/link';
import type { Product } from '@/lib/types';
import { colorsOf, discountRate, isSoldOut } from '@/lib/productUtils';
import { colorHex } from '@/lib/constants';

export function ProductCard({ product, priority = false }: { product: Product; priority?: boolean }) {
    const soldOut = isSoldOut(product);
    const rate = discountRate(product);
    const colors = colorsOf(product.variants);

    return (
        <Link href={`/products/${product.id}`} className="group flex flex-col w-full">
            <div className="relative w-full aspect-[3/4] bg-[var(--bg-elevated)] overflow-hidden">
                {product.imageUrl && (
                    <Image
                        src={product.imageUrl}
                        alt={product.name}
                        fill
                        priority={priority}
                        sizes="(max-width: 768px) 50vw, (max-width: 1200px) 33vw, 25vw"
                        className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                    />
                )}
                {soldOut && (
                    <div className="absolute inset-0 bg-white/50 flex items-center justify-center">
                        <span className="text-black font-semibold text-xs tracking-[0.2em] bg-white/90 px-4 py-2">SOLD OUT</span>
                    </div>
                )}
                {rate > 0 && !soldOut && (
                    <span className="absolute top-2 left-2 bg-red-600 text-white text-[11px] font-bold px-2 py-1">{rate}%</span>
                )}
            </div>

            <div className="pt-3 pb-2 flex flex-col gap-1">
                <h3 className="text-[13px] md:text-sm font-medium text-[var(--text-primary)] line-clamp-2 leading-snug">{product.name}</h3>
                <div className="flex items-baseline gap-2 flex-wrap">
                    {rate > 0 && <span className="text-[13px] font-bold text-red-600">{rate}%</span>}
                    <span className="text-sm font-bold text-[var(--text-primary)]">{product.price.toLocaleString()}원</span>
                    {rate > 0 && <span className="text-[11px] text-[var(--text-muted)] line-through">{product.originalPrice!.toLocaleString()}원</span>}
                </div>
                {colors.length > 1 && (
                    <div className="flex items-center gap-1 mt-1">
                        {colors.slice(0, 6).map(c => (
                            <span key={c} title={c} className="w-2.5 h-2.5 rounded-full border border-gray-300"
                                style={{ backgroundColor: colorHex(c) || '#ddd' }} />
                        ))}
                        {colors.length > 6 && <span className="text-[10px] text-[var(--text-muted)]">+{colors.length - 6}</span>}
                    </div>
                )}
            </div>
        </Link>
    );
}
