'use client';

// 저장하지 않은 내용이 있을 때 다른 화면으로 나가기 전에 물어본다.
// - 메뉴/링크를 누를 때: 큰 확인창
// - 휴대폰 [뒤로가기]: 큰 확인창 (화면은 그대로 둔 채로)
// - 새로고침·창 닫기: 브라우저 기본 경고
//
// 저장이 끝나서 다른 화면으로 보낼 때는 돌려받은 leaveTo(url) 를 쓴다.
import { useCallback, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ask } from '@/components/admin/Dialog';
import { goBackForReal, onBack, popSilently, pushEntry } from '@/components/admin/backButton';

const DEFAULT_MESSAGE = '저장하지 않은 내용이 있습니다.\n이대로 나가면 입력한 내용이 사라집니다.';

export function useUnsavedGuard(dirty: boolean, message = DEFAULT_MESSAGE) {
    const router = useRouter();
    const dirtyRef = useRef(dirty);
    const messageRef = useRef(message);
    const entryRef = useRef(false);   // 뒤로가기용 기록을 쌓아뒀는지
    const leavingRef = useRef(false); // 나가기로 했음 (더 이상 막지 않음)
    const askingRef = useRef(false);  // 확인창을 띄우는 중

    useEffect(() => { messageRef.current = message; }, [message]);

    const confirmLeave = () => ask({
        title: '저장하지 않고 나갈까요?',
        message: messageRef.current,
        confirmText: '저장 안 하고 나가기',
        cancelText: '계속 작성하기',
        danger: true,
    });

    // 고친 내용이 생기면 기록 한 칸을 쌓고, 저장/되돌리기로 없어지면 치운다
    useEffect(() => {
        dirtyRef.current = dirty;
        if (leavingRef.current) return;
        if (dirty && !entryRef.current) {
            pushEntry();
            entryRef.current = true;
        } else if (!dirty && entryRef.current && !askingRef.current) {
            entryRef.current = false;
            popSilently();
        }
    }, [dirty]);

    useEffect(() => {
        // 휴대폰 뒤로가기
        const offBack = onBack(() => {
            if (!entryRef.current || leavingRef.current) return false;
            // 쌓아둔 한 칸이 방금 없어졌다 → 다시 쌓고 물어본다
            pushEntry();
            if (!dirtyRef.current) {
                // 그 사이 저장됨: 그냥 원래 하려던 뒤로가기
                leavingRef.current = true;
                goBackForReal(2);
                return true;
            }
            if (askingRef.current) return true;
            askingRef.current = true;
            confirmLeave().then(ok => {
                askingRef.current = false;
                if (!ok) return;
                leavingRef.current = true;
                goBackForReal(2); // 쌓아둔 칸 + 현재 화면을 건너 이전 화면으로
            });
            return true;
        });

        const onBeforeUnload = (e: BeforeUnloadEvent) => {
            if (!dirtyRef.current || leavingRef.current) return;
            e.preventDefault();
            e.returnValue = '';
        };

        // 링크 클릭을 React(Next Link)보다 먼저 가로챈다 (capture 단계)
        const onClick = (e: MouseEvent) => {
            if (!dirtyRef.current || leavingRef.current || e.defaultPrevented || e.button !== 0) return;
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            const a = (e.target as HTMLElement | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
            if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
            const url = new URL(a.href, window.location.href);
            if (url.origin !== window.location.origin) return;
            if (url.pathname === window.location.pathname && url.search === window.location.search) return;

            e.preventDefault();
            e.stopPropagation();
            if (askingRef.current) return;
            askingRef.current = true;
            confirmLeave().then(ok => {
                askingRef.current = false;
                if (!ok) return;
                leavingRef.current = true;
                // 쌓아둔 칸 자리에 새 화면을 넣는다 (뒤로가기 한 번에 이 화면으로 돌아오도록)
                const to = url.pathname + url.search + url.hash;
                if (entryRef.current) router.replace(to); else router.push(to);
            });
        };

        window.addEventListener('beforeunload', onBeforeUnload);
        window.addEventListener('click', onClick, true);
        return () => {
            offBack();
            window.removeEventListener('beforeunload', onBeforeUnload);
            window.removeEventListener('click', onClick, true);
        };
    }, [router]);

    /** 저장을 마치고 다른 화면으로 보낼 때 (경고 없이, 뒤로가기 기록도 깔끔하게) */
    const leaveTo = useCallback((url: string) => {
        leavingRef.current = true;
        if (entryRef.current) router.replace(url); else router.push(url);
    }, [router]);

    return { leaveTo };
}
