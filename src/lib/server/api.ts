// API Route 공용 헬퍼 (서버 전용)
import { NextResponse } from 'next/server';
import { requireAdmin, handleAuthError } from '@/lib/authUtils';
import { UserError } from '@/services/orderService';

/** 관리자 전용 API 래퍼: 권한 검사 + 에러 처리 */
export async function adminApi(fn: () => Promise<Response>): Promise<Response> {
    try {
        await requireAdmin();
    } catch (e) {
        return handleAuthError(e) ?? NextResponse.json({ error: '인증 오류' }, { status: 401 });
    }
    return safeApi(fn);
}

/** 공용 에러 처리: UserError 는 메시지 그대로, 나머지는 일반 메시지 */
export async function safeApi(fn: () => Promise<Response>): Promise<Response> {
    try {
        return await fn();
    } catch (e) {
        if (e instanceof UserError) {
            return NextResponse.json({ error: e.message }, { status: 400 });
        }
        console.error('[API Error]', e);
        const msg = e instanceof Error ? e.message : '';
        return NextResponse.json({ error: `처리 중 오류가 발생했습니다. ${msg}`.trim() }, { status: 500 });
    }
}
