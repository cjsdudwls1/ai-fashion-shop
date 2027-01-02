'use client';

// 휴대폰 [뒤로가기] 가로채기 (관리자 화면 전용)
//
// 원리: 지금 주소와 똑같은 기록을 한 칸 더 쌓아둔다(pushState).
//       뒤로가기를 누르면 그 한 칸만 없어지고 화면은 그대로 남으므로,
//       그때 "확인창 닫기" 나 "저장 안 하고 나갈까요?" 를 처리할 수 있다.
//
// 확인창(Dialog)과 저장 경고(useUnsavedGuard)가 함께 쓰므로 여기서 순서를 관리한다.
// - 나중에 등록한 처리기가 먼저 불린다 (확인창이 열려 있으면 확인창이 먼저 닫힘)
// - 우리가 코드로 되돌린 기록(popSilently)은 처리기에 전달하지 않는다

type Handler = () => boolean; // true = 이 뒤로가기는 처리했음

const handlers: Handler[] = [];
const silentWaiters: (() => void)[] = [];
let installed = false;

function onPopState() {
    const w = silentWaiters.shift();
    if (w) { w(); return; }
    for (let i = handlers.length - 1; i >= 0; i--) {
        if (handlers[i]()) return;
    }
}

function install() {
    if (installed || typeof window === 'undefined') return;
    window.addEventListener('popstate', onPopState);
    installed = true;
}

/** 뒤로가기 처리기 등록. 해제 함수를 돌려준다 */
export function onBack(handler: Handler): () => void {
    install();
    handlers.push(handler);
    return () => {
        const i = handlers.lastIndexOf(handler);
        if (i >= 0) handlers.splice(i, 1);
    };
}

/** 같은 주소의 기록을 한 칸 쌓는다 (Next.js 라우터 정보도 그대로 복사) */
export function pushEntry() {
    install();
    window.history.pushState(window.history.state, '', window.location.href);
}

/** 쌓아둔 한 칸을 조용히 되돌린다 (처리기에 전달 안 됨). 되돌리기가 끝나면 resolve */
export function popSilently(): Promise<void> {
    install();
    return new Promise(resolve => {
        // 혹시 popstate 가 안 오면(이미 맨 앞 등) 멈추지 않도록 안전장치
        const timer = setTimeout(() => {
            const i = silentWaiters.indexOf(done);
            if (i >= 0) silentWaiters.splice(i, 1);
            resolve();
        }, 600);
        function done() { clearTimeout(timer); resolve(); }
        silentWaiters.push(done);
        window.history.back();
    });
}

/** n칸 뒤로 실제로 이동 (처리기에 전달 안 됨) */
export function goBackForReal(n: number) {
    install();
    silentWaiters.push(() => {}); // 이 이동은 가로채지 않음
    window.history.go(-n);
}
