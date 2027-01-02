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

/** DB 함수(rpc) 오류를 사람이 읽을 수 있는 메시지로 바꿔 던진다 */
export function throwDbError(error: { code?: string; message: string }): never {
    // PGRST202 / 42883: 함수가 없거나 인자가 안 맞음 → setup.sql 을 아직 다시 실행하지 않은 경우
    if (error.code === 'PGRST202' || error.code === '42883') {
        throw new UserError('DB 업데이트가 필요합니다. Supabase SQL Editor에서 supabase/setup.sql 을 다시 실행해주세요. (운영가이드 참고)');
    }
    throw new Error(error.message);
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
