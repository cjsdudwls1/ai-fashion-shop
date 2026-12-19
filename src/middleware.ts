import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
    let response = NextResponse.next({
        request: {
            headers: request.headers,
        },
    })

    const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
            cookies: {
                getAll() {
                    return request.cookies.getAll()
                },
                setAll(cookiesToSet) {
                    cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
                    response = NextResponse.next({
                        request: {
                            headers: request.headers,
                        },
                    })
                    cookiesToSet.forEach(({ name, value, options }) =>
                        response.cookies.set(name, value, options)
                    )
                },
            },
        }
    )

    let user = null
    try {
        const { data, error } = await supabase.auth.getUser()
        if (error) {
            // 그냥 로그인 안 한 방문자(세션 없음)는 비로그인 상태로 통과
            // (이걸 오류로 보면 '문의하기' 같은 공개 페이지에서도 로그인 화면으로 튕겨나감)
            // Invalid Refresh Token 등 진짜 인증 오류일 때만 세션 삭제 후 로그인 화면으로
            if (
                error.name !== 'AuthSessionMissingError' && (
                    error.message?.includes('Refresh Token Not Found') ||
                    error.message?.includes('Invalid Refresh Token') ||
                    error.status === 400 ||
                    error.status === 401
                )
            ) {
                await supabase.auth.signOut()
                const url = request.nextUrl.clone()
                url.pathname = '/login'
                response = NextResponse.redirect(url)
                return response
            }
        } else {
            user = data.user
        }
    } catch {
        // 네트워크 오류 등 예외 발생 시 비로그인 상태로 처리
    }

    // 1. Admin 로그인 여부만 체크 (role 검증은 admin/layout.tsx에서 DB 조회로 처리)
    if (request.nextUrl.pathname.startsWith('/admin')) {
        if (!user) {
            // 미로그인 시 로그인 페이지로 리다이렉트
            const url = request.nextUrl.clone()
            url.pathname = '/login'
            url.searchParams.set('next', request.nextUrl.pathname)
            return NextResponse.redirect(url)
        }
        // role 검증은 admin/layout.tsx 서버 컴포넌트에서 profiles DB 조회로 처리
    }

    // 2. Profile Setup Enforcement
    // 로그인한 사용자가 프로필 설정을 완료하지 않은 경우 설정 페이지로 강제 이동
    if (user) {
        if (request.nextUrl.pathname === '/profile/setup') {
            return response
        }

        const isSetupFinished = user.user_metadata.is_setup_finished === true

        if (!isSetupFinished) {
            return NextResponse.redirect(new URL('/profile/setup', request.url))
        }
    }

    return response
}

export const config = {
    matcher: [
        /*
         * Match all request paths except for the ones starting with:
         * - _next/static (static files)
         * - _next/image (image optimization files)
         * - favicon.ico (favicon file)
         * - modic-admin* (관리자 홈 화면 앱 아이콘/manifest)
         * - login (login page)
         * - auth (auth callback)
         * - api (API routes)
         */
        '/((?!_next/static|_next/image|favicon.ico|modic-admin|login|auth|api|checkout|order-lookup|cart|products|terms|privacy|refund|$).*)',
    ],
}
