// 쇼핑몰 설정 조회/저장 (서버 전용)
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import type { ShopSettings } from '@/lib/types';

// DB 설정이 비어 있을 때 사용할 기본값 (환경변수 → 기본값 순)
const DEFAULTS: ShopSettings = {
  shippingFee: 3000,
  freeShippingThreshold: 50000,
  bankName: process.env.ADMIN_BANK_NAME || '',
  bankAccount: process.env.ADMIN_BANK_ACCOUNT || '',
  bankHolder: process.env.ADMIN_BANK_HOLDER || '',
  notice: '',
};

export async function getShopSettings(): Promise<ShopSettings> {
  const { data, error } = await supabaseAdmin
    .from('shop_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();
  if (error || !data) {
    if (error) console.error('[getShopSettings]', error.message);
    return DEFAULTS;
  }
  return {
    shippingFee: data.shipping_fee ?? DEFAULTS.shippingFee,
    freeShippingThreshold: data.free_shipping_threshold ?? DEFAULTS.freeShippingThreshold,
    bankName: data.bank_name || DEFAULTS.bankName,
    bankAccount: data.bank_account || DEFAULTS.bankAccount,
    bankHolder: data.bank_holder || DEFAULTS.bankHolder,
    notice: data.notice || '',
  };
}

export async function saveShopSettings(s: ShopSettings): Promise<void> {
  const { error } = await supabaseAdmin.from('shop_settings').upsert({
    id: 1,
    shipping_fee: Math.max(0, Math.round(s.shippingFee)),
    free_shipping_threshold: Math.max(0, Math.round(s.freeShippingThreshold)),
    bank_name: s.bankName.trim(),
    bank_account: s.bankAccount.trim(),
    bank_holder: s.bankHolder.trim(),
    notice: s.notice.trim(),
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}
