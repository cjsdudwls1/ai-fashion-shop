'use client';

// 저장하지 않은 내용이 있을 때 다른 화면으로 나가기 전에 물어본다.
// - 메뉴/링크를 누를 때: 큰 확인창
// - 새로고침·창 닫기: 브라우저 기본 경고
import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ask } from '@/components/admin/Dialog';

export function useUnsavedGuard(dirty: boolean, message = '저장하지 않은 내용이 있습니다.\n이대로 나가면 입력한 내용이 사라집니다.') {
    const router = useRouter();
    const dirtyRef = useRef(dirty);
    useEffect(() => { dirtyRef.current = dirty; }, [dirty]);

    useEffect(() => {
        const onBeforeUnload = (e: BeforeUnloadEvent) => {
            if (!dirtyRef.current) return;
            e.preventDefault();
            e.returnValue = '';
        };

        // 링크 클릭을 React(Next Link)보다 먼저 가로챈다 (capture 단계)
        const onClick = (e: MouseEvent) => {
            if (!dirtyRef.current || e.defaultPrevented || e.button !== 0) return;
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            const a = (e.target as HTMLElement | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
            if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
            const url = new URL(a.href, window.location.href);
            if (url.origin !== window.location.origin) return;
            if (url.pathname === window.location.pathname && url.search === window.location.search) return;

            e.preventDefault();
            e.stopPropagation();
            ask({ title: '저장하지 않고 나갈까요?', message, confirmText: '저장 안 하고 나가기', cancelText: '계속 작성하기', danger: true })
                .then(ok => {
                    if (!ok) return;
                    dirtyRef.current = false;
                    router.push(url.pathname + url.search + url.hash);
                });
        };

        window.addEventListener('beforeunload', onBeforeUnload);
        window.addEventListener('click', onClick, true);
        return () => {
            window.removeEventListener('beforeunload', onBeforeUnload);
            window.removeEventListener('click', onClick, true);
        };
    }, [router, message]);
}
