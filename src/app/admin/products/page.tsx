'use client';

// 관리자 상품 목록: 검색, 판매중/숨김 전환, 수정, 삭제
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Plus, Search, Pencil, Trash2, Eye, EyeOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, Card, Loading, PageTitle, btn, input } from '@/components/admin/ui';
import { ask } from '@/components/admin/Dialog';
import type { Product } from '@/lib/types';
import { totalStock, won } from '@/lib/productUtils';
import { categoryLabel } from '@/lib/constants';

type Filter = 'all' | 'active' | 'hidden' | 'soldout';

const actionBtn = 'inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border-2 border-gray-200 bg-white text-base font-bold whitespace-nowrap hover:bg-gray-50';

export default function AdminProductsPage() {
    const [products, setProducts] = useState<Product[] | null>(null);
    const [q, setQ] = useState('');
    const [filter, setFilter] = useState<Filter>('all');

    const load = () => api<{ products: Product[] }>('/api/admin/products')
        .then(d => setProducts(d.products))
        .catch(e => toast.error(e.message));
    useEffect(() => { load(); }, []);

    const list = useMemo(() => (products || []).filter(p => {
        if (q && !p.name.toLowerCase().includes(q.toLowerCase())) return false;
        if (filter === 'active') return p.isActive;
        if (filter === 'hidden') return !p.isActive;
        if (filter === 'soldout') return totalStock(p.variants) === 0;
        return true;
    }), [products, q, filter]);

    const toggleActive = async (p: Product) => {
        try {
            await api(`/api/admin/products/${p.id}`, { method: 'PATCH', body: JSON.stringify({ isActive: !p.isActive }) });
            toast.success(p.isActive ? '숨김 처리했습니다 (쇼핑몰에 안 보임)' : '판매를 시작했습니다');
            load();
        } catch (e) { toast.error((e as Error).message); }
    };

    const remove = async (p: Product) => {
        const ok = await ask({
            title: '이 상품을 삭제할까요?',
            message: <><b>{p.name}</b><br />쇼핑몰에서 사라지고 되살릴 수 없습니다.<br />(이미 들어온 주문 기록은 그대로 남습니다)<br /><br />잠깐 안 팔 거라면 [숨기기]를 누르세요.</>,
            confirmText: '삭제하기', danger: true,
        });
        if (!ok) return;
        try {
            await api(`/api/admin/products/${p.id}`, { method: 'DELETE' });
            toast.success('삭제했습니다');
            load();
        } catch (e) { toast.error((e as Error).message); }
    };

    const counts = {
        all: products?.length || 0,
        active: products?.filter(p => p.isActive).length || 0,
        hidden: products?.filter(p => !p.isActive).length || 0,
        soldout: products?.filter(p => totalStock(p.variants) === 0).length || 0,
    };

    return (
        <div>
            <PageTitle title="상품 관리" desc="상품을 등록하고 수정합니다." right={
                <Link href="/admin/products/new" className={btn.primary}><Plus size={20} /> 새 상품 등록</Link>
            } />

            <div className="flex flex-col md:flex-row gap-3 mb-5">
                <div className="relative flex-1">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input type="search" enterKeyHint="search" className={`${input} pl-12`} placeholder="상품명 검색" value={q} onChange={e => setQ(e.target.value)} />
                </div>
                <div className="grid grid-cols-4 gap-2 md:flex">
                    {([['all', '전체'], ['active', '판매중'], ['hidden', '숨김'], ['soldout', '품절']] as [Filter, string][]).map(([k, l]) => (
                        <button key={k} onClick={() => setFilter(k)}
                            className={`px-1 md:px-4 py-3 rounded-xl font-bold whitespace-nowrap border-2 ${filter === k ? 'bg-gray-900 text-white border-gray-900' : 'bg-white border-gray-200 text-gray-600'}`}>
                            {l} {counts[k]}
                        </button>
                    ))}
                </div>
            </div>

            {!products ? <Loading /> : list.length === 0 ? (
                <Card className="p-12 text-center text-gray-500 text-lg">
                    {products.length === 0 ? <>아직 등록된 상품이 없습니다.<br /><Link href="/admin/products/new" className="text-blue-600 font-bold">첫 상품 등록하기 →</Link></> : '조건에 맞는 상품이 없습니다.'}
                </Card>
            ) : (
                <div className="space-y-3">
                    {list.map(p => {
                        const stock = totalStock(p.variants);
                        return (
                            <Card key={p.id} className={`p-3 md:p-4 flex gap-3 md:gap-4 items-center ${!p.isActive ? 'opacity-70' : ''}`}>
                                <Link href={`/admin/products/${p.id}`} className="shrink-0">
                                    {p.imageUrl
                                        ? <Image src={p.imageUrl} alt="" width={88} height={110} className="w-20 h-24 md:w-22 md:h-28 rounded-xl object-cover bg-gray-100" />
                                        : <div className="w-20 h-24 rounded-xl bg-gray-100" />}
                                </Link>
                                <div className="flex-1 min-w-0">
                                    <div className="flex flex-wrap items-center gap-2 mb-1">
                                        <span className={`text-xs font-bold px-2 py-0.5 rounded-md ${p.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-600'}`}>
                                            {p.isActive ? '판매중' : '숨김'}
                                        </span>
                                        {stock === 0 && <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-red-100 text-red-600">품절</span>}
                                        <span className="text-sm text-gray-500">{categoryLabel(p.category)}</span>
                                    </div>
                                    <Link href={`/admin/products/${p.id}`} className="block text-lg font-extrabold truncate">{p.name}</Link>
                                    <p className="text-base">
                                        <b>{won(p.price)}</b>
                                        {p.originalPrice && <span className="text-gray-400 line-through ml-2 text-sm">{won(p.originalPrice)}</span>}
                                        <span className="text-gray-500 ml-3">재고 {stock}개</span>
                                    </p>
                                </div>
                                {/* 아이콘만 있으면 헷갈리므로 글자를 함께 표시 */}
                                <div className="flex flex-col md:flex-row gap-2 shrink-0">
                                    <Link href={`/admin/products/${p.id}`} className={actionBtn}><Pencil size={18} />수정</Link>
                                    <button onClick={() => toggleActive(p)} className={`${actionBtn} ${p.isActive ? '' : 'text-green-700 border-green-300'}`}>
                                        {p.isActive ? <><EyeOff size={18} />숨기기</> : <><Eye size={18} />판매하기</>}
                                    </button>
                                    <button onClick={() => remove(p)} className={`${actionBtn} border-red-100 text-red-600 hover:bg-red-50`}><Trash2 size={18} />삭제</button>
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
