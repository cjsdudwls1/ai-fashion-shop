// 비밀번호 재설정 (이름 + 휴대전화 번호 확인)
// [보안] 관리자 계정은 이 경로로 비밀번호를 바꿀 수 없다 (이름·전화번호만 알면 관리자 탈취 가능했던 문제 차단).
//        같은 이름+전화번호 계정이 여러 개면 어떤 계정인지 특정할 수 없으므로 거부한다.
import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { digitsOnly } from '@/lib/orderUtils';
import { SHOP } from '@/lib/shop';

const CONTACT_MSG = `고객센터(${SHOP.phone})로 문의해주세요.`;

/** 이름 + 전화번호(숫자만 비교)로 일반 회원 계정 1개를 찾는다 */
async function findUser(name: string, phone: string): Promise<{ id: string } | { error: string; status: number }> {
    const cleanName = String(name || '').trim();
    const cleanPhone = digitsOnly(String(phone || ''));
    if (!cleanName || cleanPhone.length < 9) {
        return { error: '이름과 전화번호를 정확히 입력해주세요.', status: 400 };
    }

    const { data, error } = await supabaseAdmin
        .from('profiles')
        .select('id, phone_number, role')
        .eq('full_name', cleanName)
        .limit(20);
    if (error) return { error: '서버 내부 오류가 발생했습니다.', status: 500 };

    const matches = (data || []).filter(p => digitsOnly(p.phone_number || '') === cleanPhone);
    if (matches.length === 0) return { error: '일치하는 계정 정보를 찾을 수 없습니다.', status: 404 };
    if (matches.length > 1) return { error: `같은 정보로 가입된 계정이 여러 개 있습니다. ${CONTACT_MSG}`, status: 409 };
    if (matches[0].role === 'admin') return { error: `이 계정은 온라인으로 비밀번호를 재설정할 수 없습니다. ${CONTACT_MSG}`, status: 403 };
    return { id: matches[0].id };
}

export async function POST(request: Request) {
    try {
        const { action, name, phone, newPassword } = await request.json();

        if (action === 'verify-user') {
            const r = await findUser(name, phone);
            if ('error' in r) return NextResponse.json({ error: r.error }, { status: r.status });
            return NextResponse.json({ message: '확인되었습니다.' });
        }

        if (action === 'reset-password') {
            if (typeof newPassword !== 'string' || newPassword.length < 6) {
                return NextResponse.json({ error: '비밀번호는 6자 이상으로 입력해주세요.' }, { status: 400 });
            }
            const r = await findUser(name, phone);
            if ('error' in r) return NextResponse.json({ error: r.error }, { status: r.status });

            const { error } = await supabaseAdmin.auth.admin.updateUserById(r.id, { password: newPassword });
            if (error) {
                console.error('Password update failure:', error);
                return NextResponse.json({ error: '비밀번호 변경에 실패했습니다. 잠시 후 다시 시도해주세요.' }, { status: 500 });
            }
            return NextResponse.json({ message: '비밀번호가 성공적으로 변경되었습니다.' });
        }

        return NextResponse.json({ error: '올바르지 않은 요청입니다.' }, { status: 400 });
    } catch (error) {
        console.error('Account recovery error:', error);
        return NextResponse.json({ error: '서버 내부 오류가 발생했습니다.' }, { status: 500 });
    }
}
