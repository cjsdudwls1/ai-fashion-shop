// 쇼핑몰 기본 정보 (환경변수로 변경 가능, 없으면 기본값)
// 통신판매/PG 심사에 필요한 사업자 정보는 푸터에 노출된다.
export const SHOP = {
  name: process.env.NEXT_PUBLIC_SHOP_NAME || 'MODIC',
  slogan: process.env.NEXT_PUBLIC_SHOP_SLOGAN || '매일 입고 싶은 옷, 합리적인 가격으로.',
  companyName: process.env.NEXT_PUBLIC_COMPANY_NAME || '모딕 (MODIC)',
  ceo: process.env.NEXT_PUBLIC_COMPANY_CEO || '천영진',
  businessNumber: process.env.NEXT_PUBLIC_BUSINESS_NUMBER || '796-24-02124',
  mailOrderNumber: process.env.NEXT_PUBLIC_MAIL_ORDER_NUMBER || '',
  phone: process.env.NEXT_PUBLIC_CONTACT_PHONE || '010-7773-1342',
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'cjsdudwls1357@gmail.com',
  address: process.env.NEXT_PUBLIC_COMPANY_ADDRESS || '경기도 의정부시 능곡로 13 102동 210호 (신곡동)',
};
