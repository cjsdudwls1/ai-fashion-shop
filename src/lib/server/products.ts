// 상품 조회/변환 (서버 전용: service role 클라이언트 사용)
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import type { Product, Variant, ProductImage, Gender } from '@/lib/types';
import { isProductId } from '@/lib/productUtils';

export const PRODUCT_COLUMNS =
  'id, name, description, price, original_price, category, gender, fabric, image_url, gallery_images, variants, is_active, created_at, updated_at';

export interface DbProductRow {
  id: string;
  name: string;
  description: string | null;
  price: number | null;
  original_price: number | null;
  category: string | null;
  gender: string | null;
  fabric: string | null;
  image_url: string | null;
  gallery_images: { url: string; color?: string }[] | null;
  variants: Variant[] | null;
  is_active: boolean | null;
  created_at: string;
  updated_at: string | null;
}

export function mapProduct(row: DbProductRow): Product {
  const gallery: ProductImage[] = (row.gallery_images || [])
    .filter(g => g && g.url)
    .map(g => ({ url: g.url, color: g.color || '' }));
  // 대표 이미지가 갤러리에 없으면 맨 앞에 추가
  if (row.image_url && !gallery.some(g => g.url === row.image_url)) {
    gallery.unshift({ url: row.image_url, color: '' });
  }
  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    price: row.price ?? 0,
    originalPrice: row.original_price ?? null,
    category: row.category || 'etc',
    gender: (row.gender as Gender) || 'unisex',
    fabric: row.fabric || '',
    imageUrl: row.image_url || gallery[0]?.url || '',
    images: gallery,
    variants: (row.variants || []).map(v => ({
      color: v.color || '',
      size: v.size || '',
      stock: Number(v.stock) || 0,
    })),
    isActive: row.is_active !== false,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** 쇼핑몰 노출용: 판매중 + 미삭제 */
export async function getActiveProducts(): Promise<Product[]> {
  const { data, error } = await supabaseAdmin
    .from('products')
    .select(PRODUCT_COLUMNS)
    .is('deleted_at', null)
    .eq('is_active', true)
    .order('created_at', { ascending: false });
  if (error) {
    console.error('[getActiveProducts]', error);
    return [];
  }
  return (data as DbProductRow[]).map(mapProduct);
}

/** 관리자용: 숨김 포함 전체 (삭제 제외) */
export async function getAllProductsForAdmin(): Promise<Product[]> {
  const { data, error } = await supabaseAdmin
    .from('products')
    .select(PRODUCT_COLUMNS)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data as DbProductRow[]).map(mapProduct);
}

/** 단건 조회. includeHidden=false 면 숨김 상품은 undefined */
export async function getProductById(id: string, includeHidden = false): Promise<Product | undefined> {
  if (!isProductId(id)) return undefined;
  const { data, error } = await supabaseAdmin
    .from('products')
    .select(PRODUCT_COLUMNS)
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle();
  if (error || !data) return undefined;
  const p = mapProduct(data as DbProductRow);
  if (!includeHidden && !p.isActive) return undefined;
  return p;
}
