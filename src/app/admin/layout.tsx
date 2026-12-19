import { redirect } from 'next/navigation';
import { getCurrentUser, isAdminUser } from '@/lib/authUtils';
import AdminShell from '@/components/admin/AdminShell';
import type { Metadata, Viewport } from 'next';

// 휴대폰 [홈 화면에 추가] 하면 'MODIC 관리' 앱 아이콘이 생기고, 누르면 바로 관리자 화면이 열린다
export const metadata: Metadata = {
    title: '관리자',
    manifest: '/modic-admin.webmanifest',
    icons: { icon: '/modic-admin-192.png', apple: '/modic-admin-apple.png' },
    appleWebApp: { capable: true, title: 'MODIC 관리', statusBarStyle: 'default' },
};

// 관리자 화면은 항상 밝은 화면 (상단 상태바도 흰색)
export const viewport: Viewport = { themeColor: '#ffffff' };
export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
    // 이중 방어: 미들웨어(로그인 여부) + 여기서 관리자 권한 확인
    const user = await getCurrentUser();
    if (!user) redirect('/login?next=/admin');
    if (!(await isAdminUser(user))) redirect('/');

    return <AdminShell>{children}</AdminShell>;
}
