// 상품/재고 관련 순수 유틸 (클라이언트·서버 공용)
import type { Product, Variant } from './types';

/**
 * 상품 ID 형식 검사 (DB 조회 전 걸러내기용)
 * - 새 DB: 순수 UUID (products.id uuid)
 * - 기존 운영 DB: `prod_<uuid>` (products.id text, 예전 버전에서 만든 상품)
 * 두 형식을 모두 허용해야 기존 상품 상세/장바구니가 404·판매종료로 떨어지지 않는다.
 */
const PRODUCT_ID_RE = /^(prod_)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isProductId = (id: unknown): id is string => typeof id === 'string' && PRODUCT_ID_RE.test(id);

/** 옵션 키 (색상|사이즈) */
export const variantKey = (color?: string | null, size?: string | null) => `${color || ''}|${size || ''}`;

/** 옵션 표시용 문자열: "블랙 / M" */
export function variantLabel(color?: string | null, size?: string | null): string {
  return [color, size].filter(Boolean).join(' / ') || '단일 옵션';
}

export function totalStock(variants: Variant[]): number {
  return variants.reduce((sum, v) => sum + (v.stock || 0), 0);
}

export function findVariant(variants: Variant[], color?: string, size?: string): Variant | undefined {
  return variants.find(v => (v.color || '') === (color || '') && (v.size || '') === (size || ''));
}

/** 등장 순서를 유지한 고유 색상 목록 (빈 값 제외) */
export function colorsOf(variants: Variant[]): string[] {
  return [...new Set(variants.map(v => v.color).filter(Boolean))];
}

export function sizesOf(variants: Variant[]): string[] {
  return [...new Set(variants.map(v => v.size).filter(Boolean))];
}

export function isSoldOut(p: Pick<Product, 'variants'>): boolean {
  return totalStock(p.variants) <= 0;
}

/** 할인율(%) — 정가가 판매가보다 높을 때만 */
export function discountRate(p: Pick<Product, 'price' | 'originalPrice'>): number {
  if (!p.originalPrice || p.originalPrice <= p.price) return 0;
  return Math.round((1 - p.price / p.originalPrice) * 100);
}

export const won = (n: number) => `${(n || 0).toLocaleString('ko-KR')}원`;
