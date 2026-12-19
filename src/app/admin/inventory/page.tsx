'use client';

// 재고 관리: 옵션별 재고 수량을 바로 고치고, 입출고 기록을 확인
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { Search, Loader2, History, Boxes } from 'lucide-react';
import { api, Card, Loading, PageTitle, btn, input, formatDate, bottomBar } from '@/components/admin/ui';
import { useUnsavedGuard } from '@/components/admin/useUnsavedGuard';
import type { Product } from '@/lib/types';
import { totalStock, variantKey, variantLabel } from '@/lib/productUtils';

const LOW = 3;

interface Log {
    id: number; product_name: string; color: string; size: string; change: number;
    stock_after: number; reason: string; memo: string | null; created_at: string;
}
const REASON: Record<string, string> = { order: '주문 출고', cancel: '취소 복구', adjust: '재고 수정', edit: '상품 등록/수정' };

export default function InventoryPage() {
    return <Suspense fallback={<Loading />}><Inventory /></Suspense>;
}

function Inventory() {
    const params = useSearchParams();
    const [tab, setTab] = useState<'stock' | 'log'>('stock');
    const [products, setProducts] = useState<Product[] | null>(null);
    const [edits, setEdits] = useState<Record<string, string>>({}); // key: productId|color|size
    const [q, setQ] = useState('');
    const [lowOnly, setLowOnly] = useState(params.get('low') === '1');
    const [memo, setMemo] = useState('');
    const [saving, setSaving] = useState(false);
    const [logs, setLogs] = useState<Log[] | null>(null);

    const load = () => api<{ products: Product[] }>('/api/admin/products').then(d => { setProducts(d.products); setEdits({}); }).catch(e => toast.error(e.message));
    useEffect(() => { load(); }, []);
    useEffect(() => {
        if (tab === 'log') api<{ logs: Log[] }>('/api/admin/inventory').then(d => setLogs(d.logs)).catch(e => toast.error(e.message));
    }, [tab]);

    const keyOf = (pid: string, c: string, s: string) => `${pid}|${variantKey(c, s)}`;

    const list = useMemo(() => (products || []).filter(p => {
        if (q && !p.name.toLowerCase().includes(q.toLowerCase())) return false;
        if (lowOnly) return p.variants.some(v => v.stock <= LOW);
        return true;
    }), [products, q, lowOnly]);

    const changes = useMemo(() => {
        // base: 화면을 열었을 때 보던 재고 (그 사이 주문이 들어오면 서버가 바꾼 만큼만 반영)
        const out: { productId: string; color: string; size: string; stock: number; base: number }[] = [];
        for (const p of products || []) {
            for (const v of p.variants) {
                const e = edits[keyOf(p.id, v.color, v.size)];
                if (e !== undefined && e !== '' && Number(e) !== v.stock) out.push({ productId: p.id, color: v.color, size: v.size, stock: Number(e), base: v.stock });
            }
        }
        return out;
    }, [edits, products]);

    useUnsavedGuard(changes.length > 0, `재고 ${changes.length}건을 고쳤는데 아직 [저장]을 안 누르셨습니다.\n이대로 나가면 고친 숫자가 사라집니다.`);

    const save = async () => {
        if (changes.length === 0) return;
        setSaving(true);
        try {
            await api('/api/admin/inventory', { method: 'POST', body: JSON.stringify({ changes, memo }) });
            toast.success(`${changes.length}건 재고를 저장했습니다`);
            setMemo('');
            await load();
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="pb-28">
            <PageTitle title="재고 관리" desc="숫자를 고치고 [저장]을 누르세요. 주문이 들어오면 재고는 자동으로 줄어듭니다." />

            <div className="flex gap-2 mb-5">
                <button onClick={() => setTab('stock')} className={`flex-1 md:flex-none px-5 py-3 rounded-xl font-bold border-2 flex items-center justify-center gap-2 ${tab === 'stock' ? 'bg-gray-900 text-white border-gray-900' : 'bg-white border-gray-200'}`}><Boxes size={20} />재고 수정</button>
                <button onClick={() => setTab('log')} className={`flex-1 md:flex-none px-5 py-3 rounded-xl font-bold border-2 flex items-center justify-center gap-2 ${tab === 'log' ? 'bg-gray-900 text-white border-gray-900' : 'bg-white border-gray-200'}`}><History size={20} />입출고 기록</button>
            </div>

            {tab === 'log' ? (
                !logs ? <Loading /> : (
                    <Card className="divide-y divide-gray-100">
                        {logs.length === 0 && <p className="p-10 text-center text-gray-500">기록이 없습니다.</p>}
                        {logs.map(l => (
                            <div key={l.id} className="flex items-center gap-3 px-4 py-3">
                                <div className="flex-1 min-w-0">
                                    <p className="font-bold truncate">{l.product_name} <span className="text-gray-500 font-normal">({variantLabel(l.color, l.size)})</span></p>
                                    <p className="text-sm text-gray-500">{formatDate(l.created_at)} · {REASON[l.reason] || l.reason}{l.memo ? ` · ${l.memo}` : ''}</p>
                                </div>
                                <div className="text-right">
                                    <p className={`text-lg font-extrabold ${l.change > 0 ? 'text-blue-600' : 'text-red-600'}`}>{l.change > 0 ? `+${l.change}` : l.change}</p>
                                    <p className="text-sm text-gray-500">남은 {l.stock_after}</p>
                                </div>
                            </div>
                        ))}
                    </Card>
                )
            ) : (
                <>
                    <div className="flex flex-col md:flex-row gap-3 mb-5">
                        <div className="relative flex-1">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                            <input type="search" enterKeyHint="search" className={`${input} pl-12`} placeholder="상품명 검색" value={q} onChange={e => setQ(e.target.value)} />
                        </div>
                        <button onClick={() => setLowOnly(v => !v)} className={`px-5 py-3 rounded-xl font-bold border-2 ${lowOnly ? 'bg-amber-500 text-white border-amber-500' : 'bg-white border-gray-200'}`}>
                            재고 부족만 보기 ({LOW}개 이하)
                        </button>
                    </div>

                    {!products ? <Loading /> : list.length === 0 ? (
                        <Card className="p-10 text-center text-gray-500">표시할 상품이 없습니다.</Card>
                    ) : (
                        <div className="space-y-4">
                            {list.map(p => (
                                <Card key={p.id} className="overflow-hidden">
                                    <div className="flex items-center gap-3 p-4 bg-gray-50 border-b border-gray-100">
                                        {p.imageUrl && <Image src={p.imageUrl} alt="" width={48} height={60} className="w-12 h-15 rounded-lg object-cover" />}
                                        <div className="flex-1 min-w-0">
                                            <Link href={`/admin/products/${p.id}`} className="font-extrabold text-lg truncate block">{p.name}</Link>
                                            <p className="text-sm text-gray-500">총 재고 {totalStock(p.variants)}개{!p.isActive && ' · 숨김 상품'}</p>
                                        </div>
                                    </div>
                                    <ul className="divide-y divide-gray-100">
                                        {p.variants.filter(v => !lowOnly || v.stock <= LOW).map(v => {
                                            const k = keyOf(p.id, v.color, v.size);
                                            const val = edits[k] ?? String(v.stock);
                                            const changed = edits[k] !== undefined && Number(edits[k]) !== v.stock;
                                            const n = parseInt(val || '0', 10) || 0;
                                            return (
                                                <li key={k} className={`flex items-center justify-between gap-3 px-4 py-3 ${changed ? 'bg-yellow-50' : ''}`}>
                                                    <div>
                                                        <span className="text-lg font-bold">{variantLabel(v.color, v.size)}</span>
                                                        {v.stock === 0 && <span className="ml-2 text-sm font-bold text-red-600">품절</span>}
                                                        {changed && <span className="ml-2 text-sm text-gray-500">{v.stock} → {n}</span>}
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <button className="w-11 h-11 rounded-lg border-2 border-gray-200 bg-white text-xl font-bold" onClick={() => setEdits(e => ({ ...e, [k]: String(Math.max(0, n - 1)) }))}>−</button>
                                                        <input className={`w-20 text-center px-2 py-2 rounded-lg border-2 text-xl font-bold ${changed ? 'border-yellow-400' : 'border-gray-200'}`}
                                                            inputMode="numeric" value={val} onChange={e => setEdits(x => ({ ...x, [k]: e.target.value.replace(/\D/g, '') }))} />
                                                        <button className="w-11 h-11 rounded-lg border-2 border-gray-200 bg-white text-xl font-bold" onClick={() => setEdits(e => ({ ...e, [k]: String(n + 1) }))}>+</button>
                                                    </div>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                </Card>
                            ))}
                        </div>
                    )}

                    {changes.length > 0 && (
                        <div className={`${bottomBar} bg-white border-t-2 border-yellow-300 p-3 shadow-lg`}>
                            <div className="max-w-6xl mx-auto flex flex-col md:flex-row gap-2 md:items-center">
                                <span className="font-extrabold text-lg">{changes.length}건 변경됨</span>
                                <input className={`${input} md:flex-1`} value={memo} onChange={e => setMemo(e.target.value)} placeholder="메모 (선택) 예: 12/17 입고" />
                                <div className="flex gap-2">
                                    <button className={btn.outline} onClick={() => setEdits({})}>되돌리기</button>
                                    <button className={`${btn.primary} flex-1`} onClick={save} disabled={saving}>
                                        {saving ? <Loader2 className="animate-spin" /> : null} 저장
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
