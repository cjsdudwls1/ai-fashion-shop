'use client';

// 관리자 화면 틀: PC는 왼쪽 메뉴, 휴대폰은 아래쪽 탭 메뉴. 글씨를 크게.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Shirt, Boxes, ClipboardList, Settings, Store, type LucideIcon } from 'lucide-react';
import { SHOP } from '@/lib/shop';
import { AdminDialogHost } from '@/components/admin/Dialog';

const MENU: { name: string; path: string; icon: LucideIcon; exact?: boolean }[] = [
    { name: '홈', path: '/admin', icon: Home, exact: true },
    { name: '주문', path: '/admin/orders', icon: ClipboardList },
    { name: '상품', path: '/admin/products', icon: Shirt },
    { name: '재고', path: '/admin/inventory', icon: Boxes },
    { name: '설정', path: '/admin/settings', icon: Settings },
];

export default function AdminShell({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const isActive = (m: (typeof MENU)[number]) => (m.exact ? pathname === m.path : pathname.startsWith(m.path));

    return (
        <div className="admin-root min-h-screen bg-gray-100 text-gray-900" style={{ colorScheme: 'light' }}>
            {/* 상단바 */}
            <header className="sticky top-0 z-40 bg-white border-b border-gray-200">
                <div className="h-16 px-4 md:px-6 flex items-center justify-between">
                    <Link href="/admin" className="text-xl font-extrabold tracking-wide">
                        {SHOP.name} <span className="text-blue-600">관리자</span>
                    </Link>
                    <Link href="/" target="_blank" className="flex items-center gap-2 text-base font-semibold text-gray-600 border border-gray-300 rounded-xl px-4 py-2 hover:bg-gray-50">
                        <Store size={20} /> 쇼핑몰 보기
                    </Link>
                </div>
            </header>

            <div className="flex">
                {/* PC 사이드 메뉴 */}
                <aside className="hidden md:block w-56 shrink-0 bg-white border-r border-gray-200 min-h-[calc(100vh-64px)] sticky top-16 self-start">
                    <nav className="p-3 space-y-1">
                        {MENU.map(m => (
                            <Link
                                key={m.path}
                                href={m.path}
                                className={`flex items-center gap-3 px-4 py-4 rounded-xl text-lg font-bold transition-colors ${isActive(m) ? 'bg-blue-50 text-blue-700' : 'text-gray-600 hover:bg-gray-50'}`}
                            >
                                <m.icon size={24} /> {m.name}
                            </Link>
                        ))}
                    </nav>
                </aside>

                <main className="flex-1 min-w-0 p-4 md:p-8 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] md:pb-12 text-[17px]">
                    <div className="max-w-6xl mx-auto">{children}</div>
                </main>
            </div>

            {/* 휴대폰 하단 탭 */}
            <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-gray-200 grid grid-cols-5"
                style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
                {MENU.map(m => (
                    <Link key={m.path} href={m.path}
                        className={`h-[68px] flex flex-col items-center justify-center gap-0.5 text-[14px] font-bold ${isActive(m) ? 'text-blue-600 bg-blue-50' : 'text-gray-500'}`}>
                        <m.icon size={26} strokeWidth={isActive(m) ? 2.5 : 2} />
                        {m.name}
                    </Link>
                ))}
            </nav>

            <AdminDialogHost />
        </div>
    );
}
