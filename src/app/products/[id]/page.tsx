import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { getProductById } from '@/lib/server/products';
import { ProductDetailView } from '@/components/ProductDetailView';

export const dynamic = 'force-dynamic';

// generateMetadata 와 페이지가 같은 상품을 두 번 조회하지 않도록 캐시
const getProduct = cache((id: string) => getProductById(id));

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { id } = await params;
    const product = await getProduct(id);
    if (!product) return { title: '상품을 찾을 수 없습니다' };
    const description = product.description.slice(0, 120) || `${product.name} - ${product.price.toLocaleString()}원`;
    return {
        title: product.name,
        description,
        openGraph: { title: product.name, description, images: product.imageUrl ? [product.imageUrl] : [] },
    };
}

export default async function ProductPage({ params }: Props) {
    const { id } = await params;
    const product = await getProduct(id);
    if (!product) notFound();
    return <ProductDetailView product={product} />;
}
