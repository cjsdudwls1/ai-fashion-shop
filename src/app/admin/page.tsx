'use client';

// 관리자 홈 (대시보드): 오늘 할 일 + 매출 + 재고 부족
import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Wallet, Package, Truck, AlertTriangle, Plus, ChevronRight } from 'lucide-react';
import { api, Card, Loading, PageTitle, btn, useAutoRefresh } from '@/components/admin/ui';
import { won, variantLabel } from '@/lib/productUtils';

interface Dashboard {
    todaySales: number; todayOrders: number; monthSales: number;
    waitingDeposit: number; toShip: number; shipping: number; refundCount: number;
    productCount: number; activeCount: number; soldOutCount: number;
    lowStock: { productId: string; name: string; imageUrl: string; color: string; size: string; stock: number }[];
    daily: { date: string; amount: number; count: number }[];
}

export default function AdminHome() {
    const [d, setD] = useState<Dashboard | null>(null);
    const [error, setError] = useState('');

    const load = () => api<Dashboard>('/api/admin/dashboard').then(d => { setD(d); setError(''); }).catch(e => setError(e.message));
    useEffect(() => { load(); }, []);
    useAutoRefresh(load);

    if (error) return <Card className="p-6 text-red-600 text-lg">{error}</Card>;
    if (!d) return <Loading />;

    const max = Math.max(1, ...d.daily.map(x => x.amount));

    return (
        <div className="space-y-6">
            <PageTitle title="오늘의 현황" desc="처리할 일부터 확인하세요." right={
                <Link href="/admin/products/new" className={btn.primary}><Plus size={20} /> 상품 등록</Link>
            } />

            {/* 환불 필요 (있을 때만) */}
            {d.refundCount > 0 && (
                <Link href="/admin/orders?status=refund" className="flex items-center gap-4 rounded-2xl border-2 border-red-300 bg-red-50 p-5 active:scale-[0.99]">
                    <AlertTriangle size={30} className="text-red-600 shrink-0" />
                    <div className="flex-1">
                        <p className="text-xl font-extrabold text-red-700">환불할 주문 {d.refundCount}건</p>
                        <p className="text-red-700/80">취소된 주문입니다. 눌러서 고객에게 돈을 돌려주세요.</p>
                    </div>
                    <ChevronRight className="text-red-600" />
                </Link>
            )}

            {/* 할 일 */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <TodoCard href="/admin/orders?status=payment_confirming" icon={<Wallet size={30} />} color="orange"
                    title="입금 확인 필요" count={d.waitingDeposit} hint="통장 입금 확인 후 처리" />
                <TodoCard href="/admin/orders?status=paid" icon={<Package size={30} />} color="blue"
                    title="발송 대기" count={d.toShip} hint="포장 후 송장번호 입력" />
                <TodoCard href="/admin/orders?status=shipped" icon={<Truck size={30} />} color="indigo"
                    title="배송중" count={d.shipping} hint="도착하면 배송완료 처리" />
            </div>

            {/* 매출 */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <Stat title="오늘 매출" value={won(d.todaySales)} sub={`${d.todayOrders}건`} />
                <Stat title="이번 달 매출" value={won(d.monthSales)} />
                <Stat title="판매중 상품" value={`${d.activeCount}개`} sub={`전체 ${d.productCount}개`} />
                <Stat title="품절 상품" value={`${d.soldOutCount}개`} warn={d.soldOutCount > 0} />
            </div>

            <Card className="p-5 md:p-6">
                <h2 className="text-xl font-extrabold mb-5">최근 7일 매출</h2>
                <div className="flex items-end gap-2 md:gap-4 h-48">
                    {d.daily.map(x => {
                        const day = new Date(x.date).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric' });
                        return (
                            <div key={x.date} className="flex-1 flex flex-col items-center justify-end h-full gap-1">
                                <span className="text-xs md:text-sm text-gray-600 font-semibold">{x.amount > 0 ? `${Math.round(x.amount / 1000).toLocaleString()}천` : ''}</span>
                                <div className="w-full max-w-14 bg-blue-500 rounded-t-lg" style={{ height: `${Math.max(2, (x.amount / max) * 100)}%`, opacity: x.amount ? 1 : 0.2 }} />
                                <span className="text-sm text-gray-500">{day}</span>
                            </div>
                        );
                    })}
                </div>
            </Card>

            <Card className="p-5 md:p-6">
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-xl font-extrabold flex items-center gap-2"><AlertTriangle className="text-amber-500" /> 재고 부족 (3개 이하)</h2>
                    <Link href="/admin/inventory?low=1" className="text-blue-600 font-bold flex items-center">재고 관리 <ChevronRight size={20} /></Link>
                </div>
                {d.lowStock.length === 0 ? (
                    <p className="text-gray-500 py-6 text-center">재고가 부족한 상품이 없습니다 👍</p>
                ) : (
                    <ul className="divide-y divide-gray-100">
                        {d.lowStock.map(v => (
                            <li key={`${v.productId}${v.color}${v.size}`} className="flex items-center gap-3 py-3">
                                {v.imageUrl && <Image src={v.imageUrl} alt="" width={48} height={48} className="w-12 h-12 rounded-lg object-cover" />}
                                <div className="flex-1 min-w-0">
                                    <p className="font-bold truncate">{v.name}</p>
                                    <p className="text-gray-500 text-sm">{variantLabel(v.color, v.size)}</p>
                                </div>
                                <span className={`text-lg font-extrabold ${v.stock === 0 ? 'text-red-600' : 'text-amber-600'}`}>
                                    {v.stock === 0 ? '품절' : `${v.stock}개`}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </Card>
        </div>
    );
}

const COLORS: Record<string, string> = {
    orange: 'bg-orange-50 text-orange-600 border-orange-200',
    blue: 'bg-blue-50 text-blue-600 border-blue-200',
    indigo: 'bg-indigo-50 text-indigo-600 border-indigo-200',
};

function TodoCard({ href, icon, title, count, hint, color }: { href: string; icon: React.ReactNode; title: string; count: number; hint: string; color: string }) {
    return (
        <Link href={href} className={`block rounded-2xl border-2 p-5 transition-transform active:scale-[0.98] ${count > 0 ? COLORS[color] : 'bg-white border-gray-200 text-gray-400'}`}>
            <div className="flex items-center justify-between">
                {icon}
                <span className="text-4xl font-black">{count}<span className="text-xl ml-1">건</span></span>
            </div>
            <p className="text-xl font-extrabold mt-3 text-gray-900">{title}</p>
            <p className="text-sm text-gray-500 mt-1">{hint}</p>
        </Link>
    );
}

function Stat({ title, value, sub, warn }: { title: string; value: string; sub?: string; warn?: boolean }) {
    return (
        <Card className="p-5">
            <p className="text-gray-500 font-semibold">{title}</p>
            <p className={`text-2xl md:text-3xl font-black mt-1 ${warn ? 'text-red-600' : ''}`}>{value}</p>
            {sub && <p className="text-sm text-gray-400 mt-1">{sub}</p>}
        </Card>
    );
}
