'use client';

// 관리자 설정의 공지를 쇼핑몰 상단 띠로 표시
import { usePathname } from 'next/navigation';
import { useShopSettings } from '@/hooks/useShopSettings';

export function NoticeBar() {
    const pathname = usePathname();
    const { settings } = useShopSettings();
    if (!settings.notice || pathname.startsWith('/admin')) return null;
    return (
        <div className="bg-[var(--text-primary)] text-[var(--bg-dark)] text-center text-[12px] md:text-[13px] py-2 px-4">
            {settings.notice}
        </div>
    );
}
