import { NextResponse } from 'next/server';

const NAVER_STATE_COOKIE = 'naver_oauth_state';

export async function GET(request: Request) {
    const { origin } = new URL(request.url);
    const clientId = process.env.NAVER_CLIENT_ID;

    if (!clientId) {
        return NextResponse.redirect(`${origin}/login?error=naver_not_configured`);
    }

    // 콜백 주소 (네이버 개발자센터에 등록된 주소와 같아야 함)
    const redirectUri = encodeURIComponent(`${origin}/api/auth/naver/callback`);

    // [보안] CSRF 방지용 state: 쿠키에 저장해 두고 콜백에서 같은지 확인
    const state = crypto.randomUUID();
    const naverAuthUrl = `https://nid.naver.com/oauth2.0/authorize?response_type=code&client_id=${encodeURIComponent(clientId)}&redirect_uri=${redirectUri}&state=${state}`;

    const res = NextResponse.redirect(naverAuthUrl);
    res.cookies.set(NAVER_STATE_COOKIE, state, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/api/auth/naver',
        maxAge: 600,
    });
    return res;
}
