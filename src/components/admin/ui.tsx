'use client';

// 관리자 화면 공용 UI 조각
import { useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';
import { getStatusInfo } from '@/lib/orderUtils';

/** fetch + JSON + 에러 메시지 처리 */
export async function api<T = unknown>(url: string, init?: RequestInit): Promise<T> {
    const res = await fetch(url, {
        ...init,
        headers: init?.body instanceof FormData ? init?.headers : { 'Content-Type': 'application/json', ...init?.headers },
        cache: 'no-store',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `오류가 발생했습니다 (${res.status})`);
    return data as T;
}

export function PageTitle({ title, desc, right }: { title: string; desc?: string; right?: React.ReactNode }) {
    return (
        <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
            <div>
                <h1 className="text-2xl md:text-3xl font-extrabold">{title}</h1>
                {desc && <p className="text-gray-500 mt-1 text-base">{desc}</p>}
            </div>
            {right}
        </div>
    );
}

export function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
    return <div className={`bg-white rounded-2xl border border-gray-200 shadow-sm ${className}`}>{children}</div>;
}

export function Loading({ text = '불러오는 중...' }: { text?: string }) {
    return (
        <div className="flex items-center justify-center gap-3 py-20 text-gray-500 text-lg">
            <Loader2 className="animate-spin" /> {text}
        </div>
    );
}

export function StatusBadge({ status }: { status: string }) {
    const info = getStatusInfo(status);
    return <span className={`inline-block px-3 py-1 rounded-full text-sm font-bold whitespace-nowrap ${info.color}`}>{info.label}</span>;
}

export const btn = {
    primary: 'inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl whitespace-nowrap bg-blue-600 text-white text-base font-bold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed',
    dark: 'inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl whitespace-nowrap bg-gray-900 text-white text-base font-bold hover:bg-black disabled:opacity-50',
    outline: 'inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl whitespace-nowrap border-2 border-gray-300 bg-white text-gray-800 text-base font-bold hover:bg-gray-50 disabled:opacity-50',
    danger: 'inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl whitespace-nowrap border-2 border-red-200 bg-white text-red-600 text-base font-bold hover:bg-red-50 disabled:opacity-50',
    green: 'inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl whitespace-nowrap bg-green-600 text-white text-base font-bold hover:bg-green-700 disabled:opacity-50',
};

/** 휴대폰: 하단 메뉴(68px + 아이폰 홈바 여백) 바로 위에 붙는 고정 바 / PC: 화면 맨 아래 */
export const bottomBar = 'fixed inset-x-0 md:left-56 z-30 bottom-[calc(68px+env(safe-area-inset-bottom,0px))] md:bottom-0';

/** 탭 버튼 묶음: 휴대폰에서는 옆으로 숨지 않게 여러 줄로, PC에서는 한 줄 */
export const tabGrid = 'grid grid-cols-3 gap-2 md:flex md:flex-wrap';

export const input = 'w-full px-4 py-3 rounded-xl border-2 border-gray-200 bg-white text-gray-900 text-lg focus:border-blue-500 focus:outline-none placeholder:text-gray-400';
export const label = 'block text-base font-bold text-gray-700 mb-2';

export function formatDate(iso?: string | null, withTime = true) {
    if (!iso) return '-';
    const d = new Date(iso);
    return d.toLocaleString('ko-KR', {
        timeZone: 'Asia/Seoul', year: '2-digit', month: '2-digit', day: '2-digit',
        ...(withTime ? { hour: '2-digit', minute: '2-digit', hour12: false } : {}),
    });
}

/**
 * 휴대폰에서 다른 앱을 보다가 돌아왔을 때 + 화면을 켜둔 동안 1분마다 새로 불러오기
 * (새 주문이 들어왔는지 따로 새로고침을 누르지 않아도 되게)
 */
export function useAutoRefresh(refresh: () => void, everyMs = 60_000) {
    const fn = useRef(refresh);
    useEffect(() => { fn.current = refresh; });
    useEffect(() => {
        let last = Date.now();
        const run = () => {
            if (document.visibilityState !== 'visible') return;
            if (Date.now() - last < 5_000) return; // 너무 자주는 안 함
            last = Date.now();
            fn.current();
        };
        document.addEventListener('visibilitychange', run);
        window.addEventListener('focus', run);
        const timer = setInterval(run, everyMs);
        return () => {
            document.removeEventListener('visibilitychange', run);
            window.removeEventListener('focus', run);
            clearInterval(timer);
        };
    }, [everyMs]);
}
