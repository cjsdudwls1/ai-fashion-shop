'use client';

// 주문 완료 페이지
// - 무통장입금: ?method=bank&code=주문번호&amount=금액
// - 카드결제:  ?paymentId=...(&code=실패코드&message=...)  ← 포트원이 모바일 결제 후 여기로 보냄
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, XCircle, Loader2, Copy } from 'lucide-react';
import toast from 'react-hot-toast';
import { useCartStore } from '@/store/cartStore';
import { useShopSettings } from '@/hooks/useShopSettings';
import { SHOP } from '@/lib/shop';

type State =
    | { kind: 'loading' }
    | { kind: 'bank'; code: string; amount: number }
    | { kind: 'paid'; code: string }
    | { kind: 'failed'; message: string };

export default function CompletePage() {
    return (
        <Suspense fallback={<Center><Loader2 className="animate-spin w-10 h-10" /></Center>}>
            <Complete />
        </Suspense>
    );
}

function Complete() {
    const params = useSearchParams();
    const clearCart = useCartStore(s => s.clearCart);
    const setBuyNowItem = useCartStore(s => s.setBuyNowItem);
    // URL 만으로 결정되는 결과 (무통장 / 결제실패 / 잘못된 접근)
    const immediate = useMemo<State | null>(() => {
        if (params.get('method') === 'bank') {
            return { kind: 'bank', code: params.get('code') || '', amount: Number(params.get('amount')) || 0 };
        }
        if (!params.get('paymentId')) return { kind: 'failed', message: '잘못된 접근입니다.' };
        if (params.get('code')) return { kind: 'failed', message: params.get('message') || '결제가 취소되었습니다.' };
        return null;
    }, [params]);
    const [verified, setVerified] = useState<State>({ kind: 'loading' });
    const ran = useRef(false);

    useEffect(() => {
        if (ran.current) return;
        ran.current = true;
        const paymentId = params.get('paymentId');
        if (!paymentId || params.get('method') === 'bank') return;

        // 결제 실패/취소 → 주문 취소 + 재고 복구
        if (params.get('code')) {
            fetch('/api/payments/cancel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ paymentId }) }).catch(() => {});
            return;
        }

        // 결제 성공 → 서버에서 포트원에 다시 확인(금액 검증)
        fetch('/api/payments/complete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ paymentId }) })
            .then(async r => {
                const d = await r.json();
                if (!r.ok) throw new Error(d.error || '결제 확인에 실패했습니다.');
                // 바로구매였으면 그 상품만 비우고 장바구니는 그대로
                if (sessionStorage.getItem('checkoutMode') === 'buynow') setBuyNowItem(null); else clearCart();
                sessionStorage.removeItem('checkoutMode');
                setVerified({ kind: 'paid', code: d.orderCode });
            })
            .catch(e => setVerified({ kind: 'failed', message: `${e.message}\n문제가 계속되면 ${SHOP.phone}로 연락주세요.` }));
    }, [params, clearCart, setBuyNowItem]);

    const state = immediate || verified;

    if (state.kind === 'loading') {
        return <Center><Loader2 className="animate-spin w-10 h-10" /><p className="mt-4 text-lg">결제를 확인하고 있습니다...</p></Center>;
    }
    if (state.kind === 'failed') {
        return (
            <Center>
                <XCircle className="w-16 h-16 text-red-500" />
                <h1 className="text-2xl font-bold mt-4">결제가 완료되지 않았습니다</h1>
                <p className="text-[var(--text-secondary)] mt-2 whitespace-pre-line">{state.message}</p>
                <Link href="/cart" className="checkout-cta-btn mt-8 !w-auto px-10 inline-flex items-center justify-center">장바구니로 돌아가기</Link>
            </Center>
        );
    }
    return <Success state={state} />;
}

function Success({ state }: { state: Extract<State, { kind: 'bank' | 'paid' }> }) {
    const { settings } = useShopSettings();
    const [phone] = useState(() => (typeof window !== 'undefined' ? sessionStorage.getItem('lastOrderPhone') || '' : ''));
    const copy = (t: string) => navigator.clipboard.writeText(t).then(() => toast.success('복사했습니다'));
    const lookup = `/order-lookup?code=${state.code}${phone ? `&phone=${encodeURIComponent(phone)}` : ''}`;

    return (
        <Center>
            <CheckCircle2 className="w-16 h-16 text-green-600" />
            <h1 className="text-2xl md:text-3xl font-bold mt-4">{state.kind === 'bank' ? '주문이 접수되었습니다' : '결제가 완료되었습니다'}</h1>

            <div className="w-full max-w-md mt-8 border border-[var(--border-color)] rounded-2xl p-6 text-left space-y-4 bg-[var(--bg-card)]">
                <div>
                    <p className="text-sm text-[var(--text-secondary)]">주문번호 (비회원 주문조회 시 필요)</p>
                    <button onClick={() => copy(state.code)} className="text-2xl font-bold tracking-[0.15em] flex items-center gap-2">{state.code} <Copy size={18} /></button>
                </div>
                {state.kind === 'bank' && (
                    <div className="rounded-xl bg-[var(--bg-elevated)] p-4">
                        <p className="text-sm text-[var(--text-secondary)] mb-1">아래 계좌로 입금해주세요</p>
                        <p className="text-2xl font-bold text-[var(--text-primary)]">{state.amount.toLocaleString()}원</p>
                        <button onClick={() => copy(`${settings.bankName} ${settings.bankAccount}`)} className="text-lg font-semibold mt-2 flex items-center gap-2 text-left">
                            {settings.bankName} {settings.bankAccount} <Copy size={16} />
                        </button>
                        <p className="text-sm">예금주: {settings.bankHolder}</p>
                        <p className="text-xs text-[var(--text-muted)] mt-3">입금이 확인되면 바로 발송해드립니다. 주문자명과 입금자명이 다르면 연락이 갈 수 있습니다.</p>
                    </div>
                )}
            </div>

            <div className="flex flex-col sm:flex-row gap-3 mt-8 w-full max-w-md">
                <Link href={lookup} className="flex-1 py-4 border border-[var(--text-primary)] font-semibold">주문 내역 보기</Link>
                <Link href="/products" className="flex-1 py-4 bg-[var(--text-primary)] text-[var(--bg-dark)] font-semibold">쇼핑 계속하기</Link>
            </div>
        </Center>
    );
}

function Center({ children }: { children: React.ReactNode }) {
    return <div className="min-h-[70vh] flex flex-col items-center justify-center text-center px-6 py-24">{children}</div>;
}
