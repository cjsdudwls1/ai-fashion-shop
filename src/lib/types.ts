// 공용 도메인 타입 정의

// 역할 타입
export type UserRole = 'user' | 'admin';

export type Gender = 'female' | 'male' | 'unisex';

/** 옵션(색상×사이즈) 별 재고. 색상/사이즈가 없는 상품은 빈 문자열('') */
export interface Variant {
  color: string;
  size: string;
  stock: number;
}

/** 상품 이미지 (첫 번째가 대표 이미지) */
export interface ProductImage {
  url: string;
  color?: string;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  originalPrice: number | null; // 할인 전 가격 (없으면 null)
  category: string;
  gender: Gender;
  fabric: string;
  imageUrl: string; // 대표 이미지
  images: ProductImage[]; // 전체 이미지 (대표 포함)
  variants: Variant[];
  isActive: boolean; // 판매중(true) / 숨김(false)
  createdAt: string;
  updatedAt: string | null;
}

export interface Profile {
  id: string;
  username: string | null;
  full_name: string | null;
  phone_number: string | null;
  avatar_url: string | null;
  is_setup_finished: boolean;
  role: UserRole;
  updated_at?: string;
}

/** 쇼핑몰 설정 (관리자 > 설정) */
export interface ShopSettings {
  shippingFee: number;
  freeShippingThreshold: number; // 0 이면 무료배송 없음
  bankName: string;
  bankAccount: string;
  bankHolder: string;
  notice: string;
}
