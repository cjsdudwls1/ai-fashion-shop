import { redirect } from 'next/navigation';
import { getCurrentUser, isAdminUser } from '@/lib/authUtils';
import AdminShell from '@/components/admin/AdminShell';

export const metadata = { title: '관리자' };
export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
    // 이중 방어: 미들웨어(로그인 여부) + 여기서 관리자 권한 확인
    const user = await getCurrentUser();
    if (!user) redirect('/login?next=/admin');
    if (!(await isAdminUser(user))) redirect('/');

    return <AdminShell>{children}</AdminShell>;
}
