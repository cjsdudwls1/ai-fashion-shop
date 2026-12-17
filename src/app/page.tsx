// 홈: 메인 배너 + 신상품
import Link from 'next/link';
import Image from 'next/image';
import { getActiveProducts } from '@/lib/server/products';
import { ProductCard } from '@/components/products/ProductCard';
import { SHOP } from '@/lib/shop';

export const dynamic = 'force-dynamic';

// 메인 배너 이미지: 환경변수 NEXT_PUBLIC_HERO_IMAGE 로 교체 가능
const HERO = process.env.NEXT_PUBLIC_HERO_IMAGE ||
    'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?q=80&w=2070&auto=format&fit=crop';

export default async function HomePage() {
    const products = (await getActiveProducts()).slice(0, 8);

    return (
        <>
            <section className="relative w-full h-[70vh] min-h-[420px] flex items-center justify-center overflow-hidden">
                <Image src={HERO} alt={SHOP.name} fill priority className="object-cover object-center" sizes="100vw" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-black/40" />
                <div className="relative z-10 text-center text-white px-6 animate-fade-in">
                    <h1 className="font-serif text-5xl md:text-7xl font-bold tracking-[0.15em] mb-5 drop-shadow-lg">{SHOP.name}</h1>
                    <p className="text-sm md:text-base text-gray-200 mb-10 tracking-wide">{SHOP.slogan}</p>
                    <Link href="/products" className="inline-block px-10 py-4 bg-white text-black text-[13px] uppercase tracking-[0.2em] font-medium hover:bg-gray-100 transition-colors">
                        Shop Now
                    </Link>
                </div>
            </section>

            {products.length > 0 && (
                <section className="container-main py-16 md:py-24">
                    <div className="flex items-end justify-between mb-8 md:mb-12">
                        <h2 className="font-serif text-2xl md:text-4xl">New Arrivals</h2>
                        <Link href="/products" className="text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline underline-offset-4">전체보기</Link>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-x-3 gap-y-8 md:gap-x-6 md:gap-y-12">
                        {products.map((p, i) => <ProductCard key={p.id} product={p} priority={i < 2} />)}
                    </div>
                </section>
            )}
        </>
    );
}
