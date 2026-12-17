// 배송비 계산 (클라이언트·서버 공용). 실제 금액은 서버에서 다시 계산한다.
import type { ShopSettings } from './types';

export function calcShippingFee(itemsAmount: number, s: Pick<ShopSettings, 'shippingFee' | 'freeShippingThreshold'>): number {
  if (itemsAmount <= 0) return 0;
  if (s.freeShippingThreshold > 0 && itemsAmount >= s.freeShippingThreshold) return 0;
  return s.shippingFee;
}
