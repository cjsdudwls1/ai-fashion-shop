'use client';

// 고객 직접 주문 취소 (발송 전까지만)
// - 입금 전: 바로 취소
// - 카드결제: 취소 + 카드 자동 환불
// - 무통장 입금 완료: 환불받을 계좌를 받아서 취소 → 판매자가 송금
import { useState } from 'react';
import toast from 'react-hot-toast';
import { Loader2 } from 'lucide-react';
import type { Order } from '@/types/order';

const REASONS = ['단순 변심', '옵션(색상/사이즈)을 잘못 선택', '다른 상품으로 다시 주문', '배송지를 잘못 입력'];

type Auth = { code: string; phone: string } | { orderId: string };

export function canCustomerCancel(o: Pick<Order, 'status'>) {
    return o.status === 'payment_confirming' || o.status === 'paid';
}

export function CustomerCancel({ order, auth, onDone }: { order: Order; auth: Auth; onDone: () => void }) {
    const [open, setOpen] = useState(false);
    const [reason, setReason] = useState('');
    const [bank, setBank] = useState('');
    const [account, setAccount] = useState('');
    const [holder, setHolder] = useState(order.depositor_name || order.shipping_name || '');
    const [busy, setBusy] = useState(false);

    if (!canCustomerCancel(order)) return null;

    const isCard = order.payment_method === 'card';
    const needAccount = order.status === 'paid' && !isCard;

    const submit = async () => {
        if (needAccount && (!bank.trim() || !account.trim() || !holder.trim())) {
            toast.error('환불받으실 은행, 계좌번호, 예금주를 입력해주세요.');
            return;
        }
        if (!confirm('주문을 취소하시겠습니까?')) return;
        setBusy(true);
        try {
            const res = await fetch('/api/orders/cancel', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ...auth,
                    reason,
                    refundAccount: needAccount ? `${bank.trim()} ${account.trim()} ${holder.trim()}` : '',
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || '취소하지 못했습니다.');
            toast.success(
                data.refunded ? '주문이 취소되었고 카드 결제가 환불되었습니다.'
                    : data.needsManualRefund ? '주문이 취소되었습니다. 입력하신 계좌로 환불해드리겠습니다.'
                        : '주문이 취소되었습니다.',
                { duration: 6000 },
            );
            setOpen(false);
            onDone();
        } catch (e) {
            toast.error((e as Error).message, { duration: 6000 });
        } finally {
            setBusy(false);
        }
    };

    const inputCls = 'w-full px-4 py-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-primary)] text-[15px] outline-none focus:border-[var(--text-primary)]';

    if (!open) {
        return (
            <button type="button" onClick={() => setOpen(true)}
                className="w-full py-3 rounded-xl border border-[var(--border-color)] text-[14px] font-semibold text-[var(--text-secondary)] hover:text-red-600 hover:border-red-300 transition-colors">
                주문 취소하기
            </button>
        );
    }

    return (
        <div className="rounded-2xl border border-red-200 bg-red-50/60 dark:bg-red-950/20 dark:border-red-900/50 p-5 space-y-4 text-left">
            <div>
                <p className="font-bold text-[16px] text-[var(--text-primary)]">주문 취소</p>
                <p className="text-[13px] text-[var(--text-secondary)] mt-1">
                    {order.status === 'payment_confirming'
                        ? '아직 입금 전이라 바로 취소됩니다.'
                        : isCard
                            ? `카드결제 ${order.total_amount.toLocaleString()}원이 자동으로 환불됩니다. (카드사에 따라 3~5일 소요)`
                            : `입금하신 ${order.total_amount.toLocaleString()}원을 아래 계좌로 돌려드립니다.`}
                </p>
            </div>

            <div>
                <p className="text-[13px] font-semibold text-[var(--text-secondary)] mb-2">취소 사유</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {REASONS.map(r => (
                        <button key={r} type="button" onClick={() => setReason(r)}
                            className={`py-2.5 px-3 rounded-lg border text-[13px] font-medium text-left ${reason === r ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-dark)]' : 'border-[var(--border-color)] text-[var(--text-primary)]'}`}>
                            {r}
                        </button>
                    ))}
                </div>
            </div>

            {needAccount && (
                <div className="space-y-2">
                    <p className="text-[13px] font-semibold text-[var(--text-secondary)]">환불받을 계좌</p>
                    <div className="grid grid-cols-2 gap-2">
                        <input className={inputCls} placeholder="은행 (예: 국민)" value={bank} onChange={e => setBank(e.target.value)} />
                        <input className={inputCls} placeholder="예금주" value={holder} onChange={e => setHolder(e.target.value)} />
                    </div>
                    <input className={inputCls} inputMode="numeric" placeholder="계좌번호" value={account} onChange={e => setAccount(e.target.value)} />
                </div>
            )}

            <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setOpen(false)} disabled={busy}
                    className="py-3 rounded-xl border border-[var(--border-color)] text-[14px] font-semibold text-[var(--text-primary)]">
                    닫기
                </button>
                <button type="button" onClick={submit} disabled={busy}
                    className="py-3 rounded-xl bg-red-600 text-white text-[14px] font-bold flex items-center justify-center gap-2 disabled:opacity-60">
                    {busy && <Loader2 className="w-4 h-4 animate-spin" />} 취소 요청
                </button>
            </div>
        </div>
    );
}

/** 취소된 주문의 환불 진행 상황 안내 */
export function RefundNotice({ order }: { order: Order }) {
    if (order.status !== 'cancelled') return null;
    const paid = !!order.paid_at;
    return (
        <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-elevated)] p-4 text-[14px] text-left space-y-1">
            <p className="font-bold text-[var(--text-primary)]">취소된 주문입니다</p>
            {order.cancel_reason && <p className="text-[var(--text-secondary)]">사유: {order.cancel_reason}</p>}
            {paid && (order.refunded
                ? <p className="text-green-700 dark:text-green-400 font-semibold">환불이 완료되었습니다.</p>
                : <p className="text-amber-700 dark:text-amber-400 font-semibold">
                    환불 진행 중입니다{order.refund_account ? ` (${order.refund_account})` : ''}. 영업일 기준 1~2일 안에 보내드립니다.
                </p>)}
        </div>
    );
}
