'use client';

// 주문 관리: 입금확인 → 발송(송장입력) → 배송완료, 취소/환불
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import toast from 'react-hot-toast';
import { Search, Phone, Copy, ChevronDown, ChevronUp, Loader2, RefreshCw } from 'lucide-react';
import { api, Card, Loading, PageTitle, StatusBadge, btn, input, formatDate, tabGrid, useAutoRefresh } from '@/components/admin/ui';
import { ask } from '@/components/admin/Dialog';
import { COURIERS, PAYMENT_METHOD_LABEL, trackingUrl, getStatusInfo } from '@/lib/orderUtils';
import { variantLabel, won } from '@/lib/productUtils';
import type { Order } from '@/types/order';

const TABS: [string, string][] = [
    ['refund', '환불 필요'],
    ['payment_confirming', '입금 대기'],
    ['paid', '발송 대기'],
    ['shipped', '배송중'],
    ['delivered', '배송 완료'],
    ['cancelled', '취소'],
    ['all', '전체'],
];

export default function OrdersPage() {
    return <Suspense fallback={<Loading />}><Orders /></Suspense>;
}

function Orders() {
    const router = useRouter();
    const params = useSearchParams();
    const status = params.get('status') || 'paid';
    const [orders, setOrders] = useState<Order[] | null>(null);
    const [counts, setCounts] = useState<Record<string, number>>({});
    const [q, setQ] = useState('');
    const [search, setSearch] = useState('');
    const [open, setOpen] = useState<string | null>(null);

    const [reload, setReload] = useState(0);
    const load = () => setReload(n => n + 1);
    useAutoRefresh(load);

    useEffect(() => {
        let alive = true;
        api<{ orders: Order[]; counts: Record<string, number> }>(`/api/admin/orders?status=${status}&q=${encodeURIComponent(search)}`)
            .then(d => { if (alive) { setOrders(d.orders); setCounts(d.counts); } })
            .catch(e => { if (alive) { toast.error((e as Error).message); setOrders([]); } });
        return () => { alive = false; };
    }, [status, search, reload]);

    return (
        <div>
            <PageTitle title="주문 관리" desc={status === 'refund' ? '취소됐는데 아직 고객에게 돈을 돌려주지 않은 주문입니다.' : getStatusInfo(status).description || '전체 주문 목록'} right={
                <button onClick={load} className={btn.outline}><RefreshCw size={18} />새로고침</button>
            } />

            <div className={`${tabGrid} mb-4`}>
                {/* '환불 필요'는 해당 주문이 있을 때만 표시 */}
                {TABS.filter(([k]) => k !== 'refund' || counts.refund || status === 'refund').map(([k, l]) => (
                    <button key={k} onClick={() => { setOrders(null); router.push(`/admin/orders?status=${k}`); }}
                        className={`px-2 md:px-4 py-3 rounded-xl font-bold whitespace-nowrap border-2 flex items-center justify-center ${status === k ? 'bg-gray-900 text-white border-gray-900' : 'bg-white border-gray-200 text-gray-600'}`}>
                        {l}{k !== 'all' && counts[k] ? <span className={`ml-1.5 px-2 py-0.5 rounded-full text-sm ${status === k ? 'bg-white text-gray-900' : 'bg-red-500 text-white'}`}>{counts[k]}</span> : null}
                    </button>
                ))}
            </div>

            <form className="relative mb-5" onSubmit={e => { e.preventDefault(); setSearch(q); }}>
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                <input type="search" enterKeyHint="search" className={`${input} pl-12`} placeholder="이름·전화번호 검색" value={q} onChange={e => setQ(e.target.value)} />
            </form>

            {!orders ? <Loading /> : orders.length === 0 ? (
                <Card className="p-12 text-center text-gray-500 text-lg">해당하는 주문이 없습니다.</Card>
            ) : (
                <div className="space-y-3">
                    {orders.map(o => (
                        <OrderCard key={o.id} order={o} open={open === o.id} onToggle={() => setOpen(open === o.id ? null : o.id)} onChanged={load} />
                    ))}
                </div>
            )}
        </div>
    );
}

function OrderCard({ order: o, open, onToggle, onChanged }: { order: Order; open: boolean; onToggle: () => void; onChanged: () => void }) {
    const [busy, setBusy] = useState(false);
    const [company, setCompany] = useState(o.tracking_company || COURIERS[0].name);
    const [trackNo, setTrackNo] = useState(o.tracking_number || '');
    const [memo, setMemo] = useState(o.admin_memo || '');
    const [refundAccount, setRefundAccount] = useState(o.refund_account || '');
    const isCard = o.payment_method === 'card';
    // 입금/결제 확인 뒤 취소됐는데 아직 돈을 안 돌려준 주문
    const needsRefund = o.status === 'cancelled' && !!o.paid_at && !o.refunded;
    const items = o.order_items || [];
    const firstImg = items[0]?.product_image;

    const act = async (action: string, extra: Record<string, unknown> = {}, ok = '처리했습니다') => {
        setBusy(true);
        try {
            const r = await api<{ refunded?: boolean }>(`/api/admin/orders/${o.id}`, { method: 'PATCH', body: JSON.stringify({ action, ...extra }) });
            toast.success(r.refunded ? '취소 및 카드 환불 완료' : ok);
            onChanged();
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setBusy(false);
        }
    };

    const cancel = async () => {
        const isCardPaid = isCard && ['paid', 'shipped', 'delivered'].includes(o.status);
        const isBankPaid = !isCard && ['paid', 'shipped', 'delivered'].includes(o.status);
        const values = await ask({
            title: '이 주문을 취소할까요?',
            message: isCardPaid
                ? `${o.shipping_name}님 주문 ${won(o.total_amount)}\n카드결제가 자동으로 환불되고, 재고는 다시 늘어납니다.`
                : isBankPaid
                    ? `${o.shipping_name}님 주문 ${won(o.total_amount)}\n재고는 다시 늘어납니다.\n⚠️ 이미 입금된 주문이라 고객 계좌로 직접 돈을 보내주셔야 합니다.`
                    : `${o.shipping_name}님 주문 ${won(o.total_amount)}\n아직 입금 전이라 환불할 돈은 없습니다. 재고는 다시 늘어납니다.`,
            fields: [
                { name: 'reason', label: '취소 이유 (선택)', choices: ['고객 요청', '품절', '입금 안 됨', '주소 오류'] },
                ...(isBankPaid ? [{
                    name: 'refundAccount', label: '환불할 고객 계좌 (모르면 나중에 입력)',
                    placeholder: '예) 국민 123-45-6789 홍길동', defaultValue: o.refund_account || '',
                }] : []),
            ],
            confirmText: isCardPaid ? '취소하고 환불하기' : '주문 취소하기',
            cancelText: '그만두기',
            danger: true,
        });
        if (!values) return;
        act('cancel', { reason: values.reason?.trim() || '판매자 취소', refundAccount: values.refundAccount || '' }, '주문을 취소했습니다');
    };

    const backToPaid = async () => {
        const ok = await ask({
            title: '발송 대기로 되돌릴까요?',
            message: '송장을 잘못 입력했거나 아직 안 보냈을 때 사용하세요.',
            confirmText: '되돌리기',
        });
        if (ok) act('back_to_paid', {}, '발송 대기로 되돌렸습니다');
    };

    const refundDone = async () => {
        const ok = await ask({
            title: '환불 송금을 마치셨나요?',
            message: `${refundAccount || '고객 계좌'}\n${won(o.total_amount)}\n\n은행 앱에서 보낸 뒤에 눌러주세요.`,
            confirmText: '네, 보냈어요',
            cancelText: '아직이요',
        });
        if (ok) act('refund_done', {}, '환불 완료로 표시했습니다');
    };

    const refundCard = async () => {
        const ok = await ask({ title: '카드 환불을 다시 시도할까요?', message: `${won(o.total_amount)}이 고객 카드로 환불됩니다.`, confirmText: '카드 환불하기' });
        if (ok) act('refund_card', {}, '카드 환불을 완료했습니다');
    };

    const copy = (text: string) => navigator.clipboard.writeText(text).then(() => toast.success('복사했습니다'));
    const shippingText = `${o.shipping_name} / ${o.shipping_phone} / ${o.shipping_address}${o.shipping_memo ? ` / 요청사항: ${o.shipping_memo}` : ''}`;
    const tUrl = trackingUrl(o.tracking_company, o.tracking_number);

    return (
        <Card className={`overflow-hidden ${o.status === 'cancelled' ? 'opacity-70' : ''}`}>
            <button onClick={onToggle} className="w-full text-left p-4 flex gap-3 items-center">
                {firstImg ? <Image src={firstImg} alt="" width={56} height={70} className="w-14 h-18 rounded-lg object-cover shrink-0" /> : <div className="w-14 h-18 rounded-lg bg-gray-100 shrink-0" />}
                <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                        <StatusBadge status={o.status} />
                        <span className="text-sm text-gray-500">{formatDate(o.created_at)}</span>
                    </div>
                    {/* 이름과 금액을 나눠서 금액이 잘리지 않게 */}
                    <p className="font-extrabold text-lg truncate">{o.shipping_name}</p>
                    <p className="font-extrabold text-lg text-blue-700">{won(o.total_amount)}</p>
                    <p className="text-gray-500 truncate">{o.order_name || items.map(i => i.product_title).join(', ')}</p>
                </div>
                {open ? <ChevronUp className="shrink-0" /> : <ChevronDown className="shrink-0" />}
            </button>

            {open && (
                <div className="border-t border-gray-100 p-4 space-y-4 bg-gray-50/50">
                    {/* 주문 상품 */}
                    <div className="space-y-2">
                        {items.map(it => (
                            <div key={it.id} className="flex items-center gap-3 bg-white rounded-xl p-3 border border-gray-100">
                                {it.product_image && <Image src={it.product_image} alt="" width={48} height={60} className="w-12 h-15 rounded-lg object-cover" />}
                                <div className="flex-1 min-w-0">
                                    <p className="font-bold break-keep">{it.product_title}</p>
                                    <p className="text-blue-700 font-bold text-lg">{variantLabel(it.item_option?.color, it.item_option?.size)} · {it.quantity}개</p>
                                    <p className="text-gray-600">{won(it.price_at_purchase * it.quantity)}</p>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* 정보 */}
                    <div className="grid md:grid-cols-2 gap-3 text-base">
                        <div className="bg-white rounded-xl p-4 border border-gray-100 space-y-1">
                            <p className="font-extrabold mb-1">배송지</p>
                            <p>{o.shipping_name} · <a href={`tel:${o.shipping_phone}`} className="text-blue-600 font-bold">{o.shipping_phone}</a></p>
                            <p>{o.shipping_address}</p>
                            {o.shipping_memo && <p className="text-amber-700">요청: {o.shipping_memo}</p>}
                            <div className="flex gap-2 pt-2">
                                <a href={`tel:${o.shipping_phone}`} className="flex-1 inline-flex items-center justify-center gap-1 py-2 rounded-lg border-2 border-gray-200 font-bold"><Phone size={16} />전화</a>
                                <button onClick={() => copy(shippingText)} className="flex-1 inline-flex items-center justify-center gap-1 py-2 rounded-lg border-2 border-gray-200 font-bold"><Copy size={16} />주소 복사</button>
                            </div>
                        </div>
                        <div className="bg-white rounded-xl p-4 border border-gray-100 space-y-1">
                            <p className="font-extrabold mb-1">결제</p>
                            <p>주문번호: <b className="tracking-wider">{o.guest_order_code}</b>{!o.user_id && <span className="text-gray-500"> (비회원)</span>}</p>
                            <p>결제방법: <b>{PAYMENT_METHOD_LABEL[o.payment_method || ''] || o.payment_method}</b></p>
                            {o.depositor_name && <p>입금자명: <b className="text-orange-600">{o.depositor_name}</b></p>}
                            <p>상품 {won(o.items_amount ?? o.total_amount)} + 배송비 {won(o.shipping_fee ?? 0)} = <b>{won(o.total_amount)}</b></p>
                            {o.paid_at && <p className="text-gray-500 text-sm">결제확인: {formatDate(o.paid_at)}</p>}
                            {o.tracking_number && (
                                <p>송장: {o.tracking_company} {tUrl ? <a href={tUrl} target="_blank" rel="noreferrer" className="text-blue-600 font-bold underline">{o.tracking_number}</a> : o.tracking_number}</p>
                            )}
                            {o.status === 'cancelled' && <p className="text-red-600">취소: {o.cancel_reason} {o.refunded && '(환불 완료)'}</p>}
                            {o.refund_account && <p>환불 계좌: <b>{o.refund_account}</b></p>}
                        </div>
                    </div>

                    {/* 환불 필요 */}
                    {needsRefund && (
                        <div className="bg-red-50 border-2 border-red-200 rounded-xl p-4 space-y-3">
                            <p className="text-red-800 text-lg">
                                취소된 주문입니다. 고객에게 <b>{won(o.total_amount)}</b>을 돌려줘야 합니다.
                            </p>
                            {isCard ? (
                                <>
                                    <p className="text-red-700">카드 자동 환불이 실패했습니다. 아래 버튼을 눌러 다시 시도하세요.</p>
                                    <button disabled={busy} onClick={refundCard} className={`${btn.primary} w-full text-lg`}>
                                        {busy && <Loader2 className="animate-spin" />} 카드 환불 다시 하기
                                    </button>
                                </>
                            ) : (
                                <>
                                    <div className="flex flex-col md:flex-row gap-2">
                                        <input className={input} placeholder="환불 계좌 예) 국민 123-45-6789 홍길동" value={refundAccount} onChange={e => setRefundAccount(e.target.value)} />
                                        <button disabled={busy} onClick={() => act('refund_account', { refundAccount }, '계좌를 저장했습니다')} className={btn.outline}>계좌 저장</button>
                                    </div>
                                    {refundAccount && (
                                        <button onClick={() => copy(`${refundAccount} ${o.total_amount}원`)} className={`${btn.outline} w-full`}><Copy size={16} />계좌·금액 복사</button>
                                    )}
                                    <button disabled={busy} onClick={refundDone} className={`${btn.green} w-full text-lg`}>
                                        {busy && <Loader2 className="animate-spin" />} 고객 계좌로 환불 보냈어요
                                    </button>
                                </>
                            )}
                        </div>
                    )}

                    {/* 처리 버튼 */}
                    {o.status === 'payment_confirming' && (
                        <div className="bg-orange-50 border-2 border-orange-200 rounded-xl p-4">
                            <p className="mb-3 text-orange-800">통장에 <b>{o.depositor_name}</b> 이름으로 <b>{won(o.total_amount)}</b>이 들어왔는지 확인하세요.</p>
                            <button disabled={busy} onClick={() => act('confirm_deposit', {}, '입금 확인 완료! 이제 발송 대기로 이동했습니다')} className={`${btn.green} w-full text-lg`}>
                                {busy && <Loader2 className="animate-spin" />} 입금 확인했어요
                            </button>
                        </div>
                    )}

                    {(o.status === 'paid' || o.status === 'shipped') && (
                        <div className="bg-blue-50 border-2 border-blue-200 rounded-xl p-4 space-y-3">
                            <p className="font-bold text-blue-900">{o.status === 'paid' ? '택배 발송 후 송장번호를 입력하세요' : '송장번호 수정'}</p>
                            <div className="flex flex-col md:flex-row gap-2">
                                <select className={`${input} md:w-48`} value={company} onChange={e => setCompany(e.target.value)}>
                                    {COURIERS.map(c => <option key={c.name}>{c.name}</option>)}
                                </select>
                                <input className={input} inputMode="numeric" placeholder="송장번호" value={trackNo} onChange={e => setTrackNo(e.target.value)} />
                            </div>
                            <button disabled={busy || !trackNo.trim()} onClick={() => act('ship', { trackingCompany: company, trackingNumber: trackNo }, '발송 처리했습니다')} className={`${btn.primary} w-full text-lg`}>
                                {busy && <Loader2 className="animate-spin" />} {o.status === 'paid' ? '발송 완료 처리' : '송장번호 저장'}
                            </button>
                        </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                        {o.status === 'shipped' && (
                            <button disabled={busy} onClick={() => act('deliver', {}, '배송 완료 처리했습니다')} className={btn.green}>배송 완료 처리</button>
                        )}
                        {(o.status === 'shipped' || o.status === 'delivered') && (
                            <button disabled={busy} onClick={backToPaid} className={btn.outline}>발송 대기로 되돌리기</button>
                        )}
                        {o.status !== 'cancelled' && (
                            <button disabled={busy} onClick={cancel} className={btn.danger}>주문 취소{isCard && o.status !== 'pending_payment' ? ' / 환불' : ''}</button>
                        )}
                    </div>

                    <div className="flex gap-2">
                        <input className={input} placeholder="관리자 메모 (고객에게 안 보임)" value={memo} onChange={e => setMemo(e.target.value)} />
                        <button disabled={busy} onClick={() => act('memo', { memo }, '메모 저장')} className={btn.outline}>저장</button>
                    </div>
                </div>
            )}
        </Card>
    );
}
