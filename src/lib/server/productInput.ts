// 관리자 상품 저장 입력값 검증/정리 (서버 전용)
import { UserError } from '@/services/orderService';
import type { Variant, ProductImage } from '@/lib/types';

export interface ProductInput {
    name: string;
    description: string;
    price: number;
    originalPrice: number | null;
    category: string;
    gender: string;
    fabric: string;
    images: ProductImage[];
    variants: Variant[];
    isActive: boolean;
}

export function toDbProduct(body: Partial<ProductInput>) {
    const name = String(body.name || '').trim();
    if (!name) throw new UserError('상품명을 입력해주세요.');
    const price = Math.round(Number(body.price));
    if (!Number.isFinite(price) || price < 100) throw new UserError('판매가격을 100원 이상으로 입력해주세요.');
    const originalPrice = body.originalPrice ? Math.round(Number(body.originalPrice)) : null;
    if (originalPrice !== null && (!Number.isFinite(originalPrice) || originalPrice < 0)) throw new UserError('정가가 올바르지 않습니다.');

    const images = (body.images || []).filter(i => i && typeof i.url === 'string' && i.url.startsWith('http'))
        .map(i => ({ url: i.url, color: (i.color || '').trim() }));
    if (images.length === 0) throw new UserError('상품 사진을 1장 이상 올려주세요.');

    const seen = new Set<string>();
    const variants: Variant[] = [];
    for (const v of body.variants || []) {
        const color = String(v.color || '').trim();
        const size = String(v.size || '').trim();
        const key = `${color}|${size}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const stock = Math.max(0, Math.round(Number(v.stock) || 0));
        variants.push({ color, size, stock });
    }
    if (variants.length === 0) variants.push({ color: '', size: '', stock: 0 });

    return {
        name,
        description: String(body.description || '').trim(),
        price,
        original_price: originalPrice && originalPrice > price ? originalPrice : null,
        category: String(body.category || 'etc'),
        gender: ['female', 'male', 'unisex'].includes(String(body.gender)) ? String(body.gender) : 'unisex',
        fabric: String(body.fabric || '').trim(),
        image_url: images[0].url,
        gallery_images: images,
        variants,
        is_active: body.isActive !== false,
        updated_at: new Date().toISOString(),
    };
}
