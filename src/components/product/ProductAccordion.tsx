'use client';

import { ChevronDown } from 'lucide-react';
import type { Product } from '@/lib/types';
import { GENDER_LABEL, categoryLabel } from '@/lib/constants';
import { useShopSettings } from '@/hooks/useShopSettings';

export function ProductAccordion({ product }: { product: Product }) {
    const { settings } = useShopSettings();
    return (
        <div className="mt-12 border-t border-[var(--border-color)]">
            <Section title="상품 정보" defaultOpen>
                {product.description && <p className="whitespace-pre-line leading-7 mb-4 text-[var(--text-primary)]">{product.description}</p>}
                <ul className="space-y-1">
                    <li>분류: {categoryLabel(product.category)}</li>
                    <li>대상: {GENDER_LABEL[product.gender] || '남녀공용'}</li>
                    {product.fabric && <li>소재: {product.fabric}</li>}
                </ul>
            </Section>
            <Section title="배송 / 교환 / 반품">
                <ul className="space-y-2">
                    <li>배송비 {settings.shippingFee.toLocaleString()}원{settings.freeShippingThreshold > 0 && ` (${settings.freeShippingThreshold.toLocaleString()}원 이상 구매 시 무료)`}</li>
                    <li>결제 확인 후 영업일 기준 1~3일 내 발송됩니다.</li>
                    <li>상품 수령 후 7일 이내 교환/반품 가능 (미착용, 택 제거 전 상태)</li>
                    <li>단순 변심에 의한 반품 시 왕복 배송비는 고객 부담입니다.</li>
                </ul>
            </Section>
        </div>
    );
}

function Section({ title, children, defaultOpen }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
    return (
        <details className="group border-b border-[var(--border-color)]" open={defaultOpen}>
            <summary className="flex cursor-pointer items-center justify-between py-5 text-[13px] font-bold tracking-wider list-none">
                {title}
                <ChevronDown size={16} className="transition-transform group-open:rotate-180" />
            </summary>
            <div className="pb-6 text-[13px] text-[var(--text-secondary)] leading-relaxed">{children}</div>
        </details>
    );
}
