import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { createSupabaseServerClient } from '@/lib/authUtils';

const NAVER_STATE_COOKIE = 'naver_oauth_state';

export async function GET(request: Request) {
    const { searchParams, origin } = new URL(request.url);
    const code = searchParams.get('code');
    const state = searchParams.get('state');
    const error = searchParams.get('error');

    // [보안] state 검증 (로그인 CSRF 방지) — 1회용이므로 바로 삭제
    const cookieStore = await cookies();
    const savedState = cookieStore.get(NAVER_STATE_COOKIE)?.value;
    cookieStore.delete({ name: NAVER_STATE_COOKIE, path: '/api/auth/naver' });

    if (error || !code || !state) {
        return NextResponse.redirect(`${origin}/login?error=naver_auth_failed`);
    }
    if (!savedState || savedState !== state) {
        return NextResponse.redirect(`${origin}/login?error=naver_state_mismatch`);
    }

    const clientId = process.env.NAVER_CLIENT_ID;
    const clientSecret = process.env.NAVER_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
        return NextResponse.redirect(`${origin}/login?error=naver_not_configured`);
    }

    try {
        // 1. 액세스 토큰 발급
        const tokenUrl = new URL('https://nid.naver.com/oauth2.0/token');
        tokenUrl.search = new URLSearchParams({
            grant_type: 'authorization_code', client_id: clientId, client_secret: clientSecret, code, state,
        }).toString();
        const tokenResponse = await fetch(tokenUrl, { cache: 'no-store' });
        const tokenData = await tokenResponse.json();
        if (!tokenResponse.ok || !tokenData.access_token) {
            return NextResponse.redirect(`${origin}/login?error=naver_token_failed`);
        }

        // 2. 네이버 프로필 조회
        const profileResponse = await fetch('https://openapi.naver.com/v1/nid/me', {
            headers: { Authorization: `Bearer ${tokenData.access_token}` },
            cache: 'no-store',
        });
        const profileData = await profileResponse.json();
        if (profileData.resultcode !== '00') {
            return NextResponse.redirect(`${origin}/login?error=naver_profile_failed`);
        }
        const naverUser = profileData.response; // { id, name, email, mobile, profile_image }
        if (!naverUser.email) {
            return NextResponse.redirect(`${origin}/login?error=naver_email_required`);
        }
        const email = String(naverUser.email).toLowerCase();

        // 3. 처음 로그인이면 계정 생성 (이미 있으면 '이미 가입됨' 오류 → 그대로 진행)
        //    ※ 예전 방식(listUsers 로 찾기)은 회원이 50명을 넘으면 기존 회원을 못 찾아 로그인이 실패했음
        //    ※ 예전 방식은 로그인할 때마다 비밀번호를 임의값으로 바꿔버려 기존 비밀번호 로그인이 막혔음
        const { error: createError } = await supabaseAdmin.auth.admin.createUser({
            email,
            email_confirm: true,
            user_metadata: {
                full_name: naverUser.name || '네이버유저',
                phone_number: naverUser.mobile || null,
                avatar_url: naverUser.profile_image || null,
                provider: 'naver',
            },
        });
        if (createError && createError.code !== 'email_exists' && !/already/i.test(createError.message)) {
            console.error('Naver Signup Error:', createError);
            return NextResponse.redirect(`${origin}/login?error=naver_signup_failed`);
        }

        // 4. 비밀번호를 건드리지 않고 1회용 로그인 토큰으로 세션 생성
        const { data: link, error: linkError } = await supabaseAdmin.auth.admin.generateLink({ type: 'magiclink', email });
        const tokenHash = link?.properties?.hashed_token;
        if (linkError || !tokenHash) {
            console.error('Naver generateLink Error:', linkError);
            return NextResponse.redirect(`${origin}/login?error=naver_session_failed`);
        }
        const supabaseClient = await createSupabaseServerClient();
        const { data: authData, error: authError } = await supabaseClient.auth.verifyOtp({ token_hash: tokenHash, type: 'magiclink' });
        if (authError || !authData.session || !authData.user) {
            console.error('Naver Session Error:', authError);
            return NextResponse.redirect(`${origin}/login?error=naver_session_failed`);
        }

        // 5. 프로필 설정 완료 여부 확인
        const { data: profile } = await supabaseAdmin
            .from('profiles')
            .select('is_setup_finished')
            .eq('id', authData.user.id)
            .maybeSingle();

        const forwardedHost = request.headers.get('x-forwarded-host');
        const isLocalEnv = process.env.NODE_ENV === 'development';
        const redirectBase = isLocalEnv ? origin : forwardedHost ? `https://${forwardedHost}` : origin;

        if (!profile || !profile.is_setup_finished) {
            return NextResponse.redirect(`${redirectBase}/profile/setup`);
        }
        return NextResponse.redirect(`${redirectBase}/`);
    } catch (e) {
        console.error('Naver OAuth Error:', e);
        return NextResponse.redirect(`${origin}/login?error=naver_internal_error`);
    }
}
