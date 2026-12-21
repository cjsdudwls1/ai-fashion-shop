'use client';

// 쇼핑몰 푸터 (사업자 정보 — 전자상거래법/PG 심사 필수 표기). 관리자 화면에서는 숨김.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { SHOP } from '@/lib/shop';

export function ShopFooter() {
  const pathname = usePathname();
  if (pathname.startsWith('/admin')) return null;

  return (
    <footer className="py-16 px-6 text-[13px] border-t border-[var(--border-color)] bg-[var(--bg-dark)]">
      <div className="container-main">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 mb-12">
          <div className="md:col-span-5">
            <h3 className="text-xl font-bold font-serif tracking-[0.3em] mb-4">{SHOP.name}</h3>
            <p className="text-[13px] text-[var(--text-secondary)] leading-loose max-w-sm">{SHOP.slogan}</p>
          </div>
          <div className="md:col-span-3">
            <h4 className="text-[11px] font-bold uppercase tracking-[0.2em] mb-4">고객센터</h4>
            <ul className="flex flex-col gap-3 text-[var(--text-secondary)]">
              <li><a href={`tel:${SHOP.phone}`} className="text-lg font-semibold text-[var(--text-primary)]">{SHOP.phone}</a></li>
              <li><Link href="/order-lookup" className="hover:text-[var(--text-primary)]">비회원 주문조회</Link></li>
              <li><Link href="/refund" className="hover:text-[var(--text-primary)]">교환/반품 안내</Link></li>
              <li><Link href="/partnership" className="hover:text-[var(--text-primary)]">문의하기</Link></li>
            </ul>
          </div>
          <div className="md:col-span-4">
            <h4 className="text-[11px] font-bold uppercase tracking-[0.2em] mb-4">사업자 정보</h4>
            <div className="flex flex-col gap-1.5 text-[12px] text-[var(--text-secondary)] leading-relaxed">
              <p>상호: {SHOP.companyName} | 대표자: {SHOP.ceo}</p>
              <p>사업자등록번호: {SHOP.businessNumber} <span className="font-medium text-[var(--text-primary)]">(간이과세자)</span></p>
              {SHOP.mailOrderNumber && <p>통신판매업 신고번호: {SHOP.mailOrderNumber}</p>}
              <p>전화: {SHOP.phone} | 이메일: {SHOP.email}</p>
              <p>주소: {SHOP.address}</p>
            </div>
          </div>
        </div>
        <div className="pt-6 border-t border-[var(--border-color)] flex flex-col md:flex-row justify-between gap-3 text-[11px] text-[var(--text-muted)]">
          <p>&copy; {new Date().getFullYear()} {SHOP.name}. All Rights Reserved.</p>
          <div className="flex gap-5">
            <Link href="/terms" className="hover:text-[var(--text-primary)]">이용약관</Link>
            <Link href="/privacy" className="font-semibold hover:text-[var(--text-primary)]">개인정보처리방침</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
