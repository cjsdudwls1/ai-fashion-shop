'use client';

// 상품 상세: 사진 + 옵션 선택 + 장바구니/바로구매
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'react-hot-toast';
import type { Product } from '@/lib/types';
import { useCartStore } from '@/store/cartStore';
import { ProductGallery } from '@/components/product/ProductGallery';
import { ProductOptions } from '@/components/product/ProductOptions';
import { ProductCTA } from '@/components/product/ProductCTA';
import { ProductAccordion } from '@/components/product/ProductAccordion';
import { colorsOf, discountRate, findVariant, sizesOf, totalStock } from '@/lib/productUtils';

export function ProductDetailView({ product }: { product: Product }) {
    const router = useRouter();
    const addItem = useCartStore(s => s.addItem);
    const setBuyNowItem = useCartStore(s => s.setBuyNowItem);
    const colors = colorsOf(product.variants);
    const sizes = sizesOf(product.variants);
    const soldOut = totalStock(product.variants) <= 0;

    // 기본 선택: 재고 있는 첫 옵션
    const firstAvailable = product.variants.find(v => v.stock > 0) || product.variants[0];
    const [selectedColor, setSelectedColor] = useState(firstAvailable?.color || '');
    const [selectedSize, setSelectedSize] = useState(firstAvailable?.size || '');
    const [rawQuantity, setQuantity] = useState(1);
    const [activeIndex, setActiveIndex] = useState(0);
    const [isPurchasing, setIsPurchasing] = useState(false);

    const maxStock = useMemo(
        () => findVariant(product.variants, selectedColor, selectedSize)?.stock ?? 0,
        [product.variants, selectedColor, selectedSize],
    );

    // 색상 변경 시: 해당 색상 사진으로 이동 + 품절 사이즈면 재고 있는 사이즈로
    const changeColor = (c: string) => {
        setSelectedColor(c);
        const imgIdx = product.images.findIndex(img => img.color === c);
        if (imgIdx >= 0) setActiveIndex(imgIdx);
        if (sizes.length > 0 && (findVariant(product.variants, c, selectedSize)?.stock ?? 0) <= 0) {
            const next = product.variants.find(v => v.color === c && v.stock > 0);
            if (next) setSelectedSize(next.size);
        }
    };

    // 옵션을 바꿔 재고보다 많아지면 자동으로 줄여서 사용
    const quantity = Math.max(1, Math.min(rawQuantity, maxStock));

    const validate = (): string | null => {
        if (colors.length > 0 && !selectedColor) return '색상을 선택해주세요.';
        if (sizes.length > 0 && !selectedSize) return '사이즈를 선택해주세요.';
        if (maxStock <= 0) return '선택한 옵션은 품절입니다.';
        if (quantity > maxStock) return `재고가 부족합니다. (최대 ${maxStock}개)`;
        return null;
    };

    const cartItem = () => ({
        id: product.id,
        title: product.name,
        price: product.price,
        image_url: product.imageUrl,
        category: product.category,
        selectedColor: selectedColor || undefined,
        selectedSize: selectedSize || undefined,
        quantity,
    });

    const handleAddToCart = () => {
        const err = validate();
        if (err) return toast.error(err);
        addItem(cartItem());
        toast.success(
            <div className="flex flex-col gap-2">
                <span>장바구니에 담았습니다.</span>
                <button onClick={() => router.push('/cart')} className="text-xs bg-black text-white px-2 py-1 w-fit">장바구니 가기</button>
            </div>,
            { duration: 4000 },
        );
    };

    const handleBuyNow = () => {
        const err = validate();
        if (err) return toast.error(err);
        setIsPurchasing(true);
        // 장바구니에 담긴 다른 상품은 그대로 두고, 이 상품만 결제
        setBuyNowItem(cartItem());
        router.push('/checkout?buy=now');
    };

    const rate = discountRate(product);

    return (
        <div className="container-main pt-6 md:pt-12 pb-32 lg:pb-16 animate-fade-in">
            <div className="text-[12px] text-[var(--text-muted)] mb-6 flex items-center gap-2">
                <Link href="/" className="hover:text-[var(--text-primary)]">HOME</Link> /
                <Link href="/products" className="hover:text-[var(--text-primary)]">SHOP</Link>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-16">
                <ProductGallery name={product.name} images={product.images} activeIndex={activeIndex} setActiveIndex={setActiveIndex} />

                <div className="flex flex-col">
                    <h1 className="text-2xl md:text-3xl font-medium text-[var(--text-primary)] mb-4 leading-snug">{product.name}</h1>
                    <div className="flex items-baseline gap-3 mb-8 pb-6 border-b border-[var(--border-color)]">
                        {rate > 0 && <span className="text-2xl font-bold text-red-600">{rate}%</span>}
                        <span className="text-2xl font-bold">{product.price.toLocaleString()}원</span>
                        {rate > 0 && <span className="text-[var(--text-muted)] line-through">{product.originalPrice!.toLocaleString()}원</span>}
                    </div>

                    {soldOut ? (
                        <p className="py-6 text-center border border-[var(--border-color)] text-lg font-semibold">일시 품절된 상품입니다</p>
                    ) : (
                        <>
                            <ProductOptions
                                variants={product.variants}
                                selectedColor={selectedColor}
                                setSelectedColor={changeColor}
                                selectedSize={selectedSize}
                                setSelectedSize={setSelectedSize}
                                quantity={quantity}
                                setQuantity={setQuantity}
                                maxStock={maxStock}
                            />
                            <div className="mt-8 flex justify-between items-center text-[15px]">
                                <span className="text-[var(--text-secondary)]">총 상품금액</span>
                                <span className="text-xl font-bold">{(product.price * quantity).toLocaleString()}원</span>
                            </div>
                            <ProductCTA onAddToCart={handleAddToCart} onBuyNow={handleBuyNow} isPurchasing={isPurchasing} />
                        </>
                    )}

                    <ProductAccordion product={product} />
                </div>
            </div>
        </div>
    );
}
