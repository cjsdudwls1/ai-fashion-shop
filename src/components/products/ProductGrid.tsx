'use client';

// 상품 목록 + 카테고리/정렬 필터
import { useRouter, useSearchParams } from 'next/navigation';
import type { Product } from '@/lib/types';
import { CATEGORY_GROUPS, categoryGroupOf } from '@/lib/constants';
import { isSoldOut } from '@/lib/productUtils';
import { ProductCard } from './ProductCard';

const SORTS: [string, string][] = [['new', '신상품순'], ['low', '낮은 가격순'], ['high', '높은 가격순']];

export function ProductGrid({ products }: { products: Product[] }) {
    const router = useRouter();
    const params = useSearchParams();
    const category = params.get('category') || 'all';
    const sort = params.get('sort') || 'new';
    const q = (params.get('q') || '').trim().toLowerCase();

    const setParam = (k: string, v: string) => {
        const next = new URLSearchParams(params.toString());
        if (v === 'all' || (k === 'sort' && v === 'new')) next.delete(k); else next.set(k, v);
        router.replace(`/products${next.toString() ? `?${next}` : ''}`, { scroll: false });
    };

    // 실제 상품이 있는 그룹만 탭으로 표시
    const groups = CATEGORY_GROUPS.filter(g => products.some(p => g.keys.includes(p.category)));

    const list = (() => {
        const filtered = products.filter(p => {
            if (category !== 'all' && categoryGroupOf(p.category) !== category && p.category !== category) return false;
            if (q && !p.name.toLowerCase().includes(q)) return false;
            return true;
        });
        const sorted = [...filtered];
        if (sort === 'low') sorted.sort((a, b) => a.price - b.price);
        if (sort === 'high') sorted.sort((a, b) => b.price - a.price);
        // 품절 상품은 뒤로
        return sorted.sort((a, b) => Number(isSoldOut(a)) - Number(isSoldOut(b)));
    })();

    return (
        <div>
            <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
                <div className="flex gap-2 overflow-x-auto hide-scroll -mx-1 px-1">
                    {[{ key: 'all', label: '전체' }, ...groups].map(g => (
                        <button key={g.key} onClick={() => setParam('category', g.key)}
                            className={`px-4 py-2 text-[13px] whitespace-nowrap border transition-colors ${category === g.key ? 'bg-[var(--text-primary)] text-[var(--bg-dark)] border-[var(--text-primary)]' : 'border-[var(--border-color)] text-[var(--text-secondary)] hover:border-[var(--text-primary)]'}`}>
                            {g.label}
                        </button>
                    ))}
                </div>
                <select value={sort} onChange={e => setParam('sort', e.target.value)}
                    className="text-[13px] bg-transparent border border-[var(--border-color)] px-3 py-2 text-[var(--text-primary)]">
                    {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
            </div>

            {q && <p className="mb-6 text-sm text-[var(--text-secondary)]">&lsquo;{q}&rsquo; 검색 결과 {list.length}개</p>}

            {list.length === 0 ? (
                <p className="py-32 text-center text-[var(--text-muted)]">상품이 없습니다.</p>
            ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-3 gap-y-8 md:gap-x-6 md:gap-y-12">
                    {list.map((p, i) => <ProductCard key={p.id} product={p} priority={i < 4} />)}
                </div>
            )}
        </div>
    );
}
