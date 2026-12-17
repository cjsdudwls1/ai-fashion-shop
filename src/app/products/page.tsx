// 전체 상품 목록 (서버에서 DB 조회 → 클라이언트 필터)
import { Suspense } from 'react';
import { getActiveProducts } from '@/lib/server/products';
import { ProductGrid } from '@/components/products/ProductGrid';

export const dynamic = 'force-dynamic';
export const metadata = { title: '전체 상품' };

export default async function ProductsPage() {
    const products = await getActiveProducts();
    return (
        <div className="container-main pt-10 md:pt-16 pb-24">
            <h1 className="text-2xl md:text-4xl font-serif font-medium mb-8 tracking-tight">SHOP</h1>
            <Suspense>
                <ProductGrid products={products} />
            </Suspense>
        </div>
    );
}
