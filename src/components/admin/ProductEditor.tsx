'use client';

// 상품 등록/수정 화면
// 1) 사진  2) 기본정보  3) 옵션(색상×사이즈)과 재고  4) 판매상태
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import imageCompression from 'browser-image-compression';
import toast from 'react-hot-toast';
import { ArrowLeft, ImagePlus, Loader2, Star, ChevronLeft, ChevronRight, X, Plus } from 'lucide-react';
import { api, Card, Loading, btn, input, label, bottomBar } from '@/components/admin/ui';
import { useUnsavedGuard } from '@/components/admin/useUnsavedGuard';
import { CATEGORY_GROUPS, CATEGORIES, COMMON_COLORS, COMMON_SIZES } from '@/lib/constants';
import { variantKey, won } from '@/lib/productUtils';
import type { Product, ProductImage, Variant } from '@/lib/types';

interface Form {
    name: string;
    description: string;
    price: string;
    originalPrice: string;
    category: string;
    gender: string;
    fabric: string;
    isActive: boolean;
}

const EMPTY: Form = { name: '', description: '', price: '', originalPrice: '', category: 'short-sleeve', gender: 'unisex', fabric: '', isActive: true };

export default function ProductEditor({ productId }: { productId?: string }) {
    const router = useRouter();
    const isEdit = !!productId;
    const [loading, setLoading] = useState(isEdit);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState<Form>(EMPTY);
    const [images, setImages] = useState<ProductImage[]>([]);
    const [uploading, setUploading] = useState(0);
    const [colors, setColors] = useState<string[]>([]);
    const [sizes, setSizes] = useState<string[]>([]);
    const [stock, setStock] = useState<Record<string, string>>({});
    const [customColor, setCustomColor] = useState('');
    const [customSize, setCustomSize] = useState('');
    const [bulk, setBulk] = useState('');
    const fileRef = useRef<HTMLInputElement>(null);
    // 수정 화면을 열었을 때의 재고 (저장 시 그 사이 들어온 주문 재고를 덮어쓰지 않도록 서버에 같이 보냄)
    const [baseVariants, setBaseVariants] = useState<Variant[]>([]);
    // 처음 상태 (저장 안 하고 나갈 때 경고용)
    const [initialSnap, setInitialSnap] = useState<string | null>(isEdit ? null : '');

    // 수정 모드: 기존 상품 불러오기
    useEffect(() => {
        if (!productId) return;
        api<{ product: Product }>(`/api/admin/products/${productId}`)
            .then(({ product: p }) => {
                setForm({
                    name: p.name, description: p.description, price: String(p.price),
                    originalPrice: p.originalPrice ? String(p.originalPrice) : '',
                    category: p.category, gender: p.gender, fabric: p.fabric, isActive: p.isActive,
                });
                setImages(p.images);
                setColors([...new Set(p.variants.map(v => v.color).filter(Boolean))]);
                setSizes([...new Set(p.variants.map(v => v.size).filter(Boolean))]);
                setStock(Object.fromEntries(p.variants.map(v => [variantKey(v.color, v.size), String(v.stock)])));
                setBaseVariants(p.variants);
                setInitialSnap(null); // 아래 effect 에서 불러온 값으로 기록
            })
            .catch(e => toast.error(e.message))
            .finally(() => setLoading(false));
    }, [productId]);

    const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm(f => ({ ...f, [k]: v }));

    // 저장 안 하고 나갈 때 경고
    const snap = JSON.stringify({ form, images, colors, sizes, stock });
    const emptySnap = useMemo(() => JSON.stringify({ form: EMPTY, images: [], colors: [], sizes: [], stock: {} }), []);
    useEffect(() => {
        if (!loading && initialSnap === null) setInitialSnap(snap);
    }, [loading, initialSnap, snap]);
    const [saved, setSaved] = useState(false);
    const dirty = !saved && !loading && (initialSnap === '' ? snap !== emptySnap : initialSnap !== null && snap !== initialSnap);
    const { leaveTo } = useUnsavedGuard(dirty || uploading > 0);

    // 색상×사이즈 조합 목록
    const rows = useMemo(() => {
        const cs = colors.length ? colors : [''];
        const ss = sizes.length ? sizes : [''];
        return cs.flatMap(c => ss.map(s => ({ color: c, size: s, key: variantKey(c, s) })));
    }, [colors, sizes]);

    const totalQty = rows.reduce((sum, r) => sum + (parseInt(stock[r.key] || '0', 10) || 0), 0);

    // ---------- 사진 ----------
    const onFiles = async (files: FileList | null) => {
        if (!files || files.length === 0) return;
        const list = Array.from(files).filter(f => f.type.startsWith('image/'));
        setUploading(n => n + list.length);
        for (const file of list) {
            try {
                const compressed = await imageCompression(file, { maxSizeMB: 1, maxWidthOrHeight: 1600, useWebWorker: true, fileType: 'image/webp' });
                const fd = new FormData();
                fd.append('file', new File([compressed], 'photo.webp', { type: 'image/webp' }));
                const { url } = await api<{ url: string }>('/api/admin/upload', { method: 'POST', body: fd });
                setImages(prev => [...prev, { url, color: '' }]);
            } catch (e) {
                toast.error(`${file.name}: ${(e as Error).message}`);
            } finally {
                setUploading(n => n - 1);
            }
        }
        if (fileRef.current) fileRef.current.value = '';
    };

    const moveImage = (i: number, dir: -1 | 1) => setImages(prev => {
        const next = [...prev];
        const j = i + dir;
        if (j < 0 || j >= next.length) return prev;
        [next[i], next[j]] = [next[j], next[i]];
        return next;
    });
    const makeMain = (i: number) => setImages(prev => [prev[i], ...prev.filter((_, k) => k !== i)]);
    const removeImage = (i: number) => setImages(prev => prev.filter((_, k) => k !== i));
    const setImageColor = (i: number, color: string) => setImages(prev => prev.map((img, k) => (k === i ? { ...img, color } : img)));

    // ---------- 옵션 ----------
    const toggle = (list: string[], setList: (v: string[]) => void, v: string) => {
        const value = v.trim();
        if (!value) return;
        setList(list.includes(value) ? list.filter(x => x !== value) : [...list, value]);
    };
    const fillAll = () => {
        const n = parseInt(bulk, 10);
        if (!Number.isFinite(n) || n < 0) return toast.error('숫자를 입력해주세요');
        setStock(prev => ({ ...prev, ...Object.fromEntries(rows.map(r => [r.key, String(n)])) }));
    };

    // ---------- 저장 ----------
    const save = async () => {
        if (uploading > 0) return toast.error('사진 업로드가 끝날 때까지 기다려주세요.');
        if (!form.name.trim()) return toast.error('상품명을 입력해주세요.');
        if (!form.price) return toast.error('판매가격을 입력해주세요.');
        if (images.length === 0) return toast.error('상품 사진을 1장 이상 올려주세요.');

        const variants: Variant[] = rows.map(r => ({ color: r.color, size: r.size, stock: parseInt(stock[r.key] || '0', 10) || 0 }));
        const body = {
            ...form,
            price: Number(form.price),
            originalPrice: form.originalPrice ? Number(form.originalPrice) : null,
            images,
            variants,
            baseVariants,
        };
        setSaving(true);
        try {
            if (isEdit) {
                await api(`/api/admin/products/${productId}`, { method: 'PUT', body: JSON.stringify(body) });
                toast.success('저장했습니다');
            } else {
                await api('/api/admin/products', { method: 'POST', body: JSON.stringify(body) });
                toast.success('상품을 등록했습니다');
            }
            setSaved(true);
            leaveTo('/admin/products');
            router.refresh();
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <Loading />;

    const priceNum = Number(form.price) || 0;
    const origNum = Number(form.originalPrice) || 0;

    return (
        <div className="pb-24">
            <div className="flex items-center gap-3 mb-6">
                <Link href="/admin/products" className="p-2 rounded-xl border-2 border-gray-200 bg-white"><ArrowLeft /></Link>
                <h1 className="text-2xl md:text-3xl font-extrabold">{isEdit ? '상품 수정' : '새 상품 등록'}</h1>
            </div>

            <div className="space-y-5">
                {/* 1. 사진 */}
                <Card className="p-5 md:p-6">
                    <h2 className="text-xl font-extrabold mb-1">① 상품 사진</h2>
                    <p className="text-gray-500 mb-4">첫 번째 사진이 대표 사진입니다. 휴대폰 사진 그대로 올려도 자동으로 줄여집니다.</p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                        {images.map((img, i) => (
                            <div key={img.url} className={`relative rounded-xl overflow-hidden border-2 ${i === 0 ? 'border-blue-500' : 'border-gray-200'} bg-gray-50`}>
                                <div className="relative aspect-[3/4]">
                                    <Image src={img.url} alt="" fill sizes="200px" className="object-cover" />
                                    {i === 0 && <span className="absolute top-2 left-2 bg-blue-600 text-white text-sm font-bold px-2 py-1 rounded-lg">대표</span>}
                                    <button type="button" onClick={() => removeImage(i)} className="absolute top-2 right-2 bg-black/70 text-white rounded-full p-2.5" aria-label="사진 삭제"><X size={22} /></button>
                                </div>
                                <div className="p-2 space-y-2">
                                    <div className="flex gap-1">
                                        <button type="button" onClick={() => moveImage(i, -1)} disabled={i === 0} className="flex-1 py-3 rounded-lg border-2 border-gray-200 bg-white disabled:opacity-30" aria-label="앞으로"><ChevronLeft size={22} className="mx-auto" /></button>
                                        {i !== 0 && <button type="button" onClick={() => makeMain(i)} className="flex-[2] py-3 rounded-lg border-2 border-gray-200 bg-white text-base font-bold flex items-center justify-center gap-1"><Star size={14} />대표로</button>}
                                        <button type="button" onClick={() => moveImage(i, 1)} disabled={i === images.length - 1} className="flex-1 py-3 rounded-lg border-2 border-gray-200 bg-white disabled:opacity-30" aria-label="뒤로"><ChevronRight size={22} className="mx-auto" /></button>
                                    </div>
                                    {colors.length > 0 && (
                                        <select value={img.color || ''} onChange={e => setImageColor(i, e.target.value)} className="w-full text-base py-3 px-2 rounded-lg border-2 border-gray-200 bg-white">
                                            <option value="">색상 지정 안 함</option>
                                            {colors.map(c => <option key={c} value={c}>{c} 사진</option>)}
                                        </select>
                                    )}
                                </div>
                            </div>
                        ))}
                        {Array.from({ length: uploading }).map((_, i) => (
                            <div key={`up${i}`} className="aspect-[3/4] rounded-xl border-2 border-dashed border-gray-300 flex flex-col items-center justify-center text-gray-500 gap-2">
                                <Loader2 className="animate-spin" /> 올리는 중
                            </div>
                        ))}
                        <button type="button" onClick={() => fileRef.current?.click()}
                            className="aspect-[3/4] rounded-xl border-2 border-dashed border-blue-300 bg-blue-50 text-blue-600 flex flex-col items-center justify-center gap-2 font-bold hover:bg-blue-100">
                            <ImagePlus size={36} /> 사진 추가
                        </button>
                    </div>
                    <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={e => onFiles(e.target.files)} />
                </Card>

                {/* 2. 기본 정보 */}
                <Card className="p-5 md:p-6 space-y-5">
                    <h2 className="text-xl font-extrabold">② 기본 정보</h2>
                    <div>
                        <label className={label}>상품명 *</label>
                        <input className={input} value={form.name} onChange={e => set('name', e.target.value)} placeholder="예) 오버핏 코튼 반팔 티셔츠" />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className={label}>판매가격 (원) *</label>
                            <input className={input} inputMode="numeric" value={form.price} onChange={e => set('price', e.target.value.replace(/\D/g, ''))} placeholder="29000" />
                            {priceNum > 0 && <p className="text-blue-600 font-bold mt-1">{won(priceNum)}</p>}
                        </div>
                        <div>
                            <label className={label}>할인 전 가격 (선택)</label>
                            <input className={input} inputMode="numeric" value={form.originalPrice} onChange={e => set('originalPrice', e.target.value.replace(/\D/g, ''))} placeholder="할인 표시할 때만 입력" />
                            {origNum > priceNum && priceNum > 0 && <p className="text-red-500 font-bold mt-1">{Math.round((1 - priceNum / origNum) * 100)}% 할인으로 표시됩니다</p>}
                        </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className={label}>분류</label>
                            <select className={input} value={form.category} onChange={e => set('category', e.target.value)}>
                                {CATEGORY_GROUPS.map(g => (
                                    <optgroup key={g.key} label={g.label}>
                                        {g.keys.map(k => <option key={k} value={k}>{CATEGORIES[k]}</option>)}
                                    </optgroup>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className={label}>대상</label>
                            <div className="grid grid-cols-3 gap-2">
                                {[['female', '여성'], ['male', '남성'], ['unisex', '공용']].map(([v, l]) => (
                                    <button key={v} type="button" onClick={() => set('gender', v)}
                                        className={`py-3 rounded-xl border-2 text-lg font-bold ${form.gender === v ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-gray-200 bg-white text-gray-600'}`}>{l}</button>
                                ))}
                            </div>
                        </div>
                    </div>
                    <div>
                        <label className={label}>소재 (선택)</label>
                        <input className={input} value={form.fabric} onChange={e => set('fabric', e.target.value)} placeholder="예) 면 100%" />
                    </div>
                    <div>
                        <label className={label}>상품 설명 (선택)</label>
                        <textarea className={`${input} min-h-36`} value={form.description} onChange={e => set('description', e.target.value)}
                            placeholder={'예)\n- 여유있는 오버핏\n- 모델 착용: M 사이즈 (키 178cm)\n- 세탁: 찬물 단독 손세탁'} />
                    </div>
                </Card>

                {/* 3. 옵션 & 재고 */}
                <Card className="p-5 md:p-6 space-y-5">
                    <div>
                        <h2 className="text-xl font-extrabold">③ 옵션과 재고</h2>
                        <p className="text-gray-500">색상·사이즈를 고르면 아래에 표가 만들어집니다. 옵션이 없는 상품은 비워두세요.</p>
                    </div>

                    <div>
                        <label className={label}>색상</label>
                        <div className="flex flex-wrap gap-2">
                            {COMMON_COLORS.map(c => (
                                <button key={c.name} type="button" onClick={() => toggle(colors, setColors, c.name)}
                                    className={`flex items-center gap-2 px-3 py-2 rounded-xl border-2 font-bold ${colors.includes(c.name) ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-gray-200 bg-white text-gray-600'}`}>
                                    <span className="w-4 h-4 rounded-full border border-gray-300" style={{ background: c.hex }} />{c.name}
                                </button>
                            ))}
                            {colors.filter(c => !COMMON_COLORS.some(x => x.name === c)).map(c => (
                                <button key={c} type="button" onClick={() => toggle(colors, setColors, c)} className="px-3 py-2 rounded-xl border-2 border-blue-600 bg-blue-50 text-blue-700 font-bold flex items-center gap-1">{c} <X size={16} /></button>
                            ))}
                        </div>
                        <div className="flex gap-2 mt-2 max-w-md">
                            <input className={input} value={customColor} onChange={e => setCustomColor(e.target.value)} placeholder="다른 색상 직접 입력" onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); toggle(colors, setColors, customColor); setCustomColor(''); } }} />
                            <button type="button" className={btn.outline} onClick={() => { toggle(colors, setColors, customColor); setCustomColor(''); }}><Plus size={18} />추가</button>
                        </div>
                    </div>

                    <div>
                        <label className={label}>사이즈</label>
                        <div className="flex flex-wrap gap-2">
                            {COMMON_SIZES.map(s => (
                                <button key={s} type="button" onClick={() => toggle(sizes, setSizes, s)}
                                    className={`min-w-14 px-3 py-2 rounded-xl border-2 font-bold ${sizes.includes(s) ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-gray-200 bg-white text-gray-600'}`}>{s}</button>
                            ))}
                            {sizes.filter(s => !(COMMON_SIZES as readonly string[]).includes(s)).map(s => (
                                <button key={s} type="button" onClick={() => toggle(sizes, setSizes, s)} className="px-3 py-2 rounded-xl border-2 border-blue-600 bg-blue-50 text-blue-700 font-bold flex items-center gap-1">{s} <X size={16} /></button>
                            ))}
                        </div>
                        <div className="flex gap-2 mt-2 max-w-md">
                            <input className={input} value={customSize} onChange={e => setCustomSize(e.target.value)} placeholder="다른 사이즈 직접 입력" onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); toggle(sizes, setSizes, customSize); setCustomSize(''); } }} />
                            <button type="button" className={btn.outline} onClick={() => { toggle(sizes, setSizes, customSize); setCustomSize(''); }}><Plus size={18} />추가</button>
                        </div>
                    </div>

                    <div className="rounded-xl border-2 border-gray-200 overflow-hidden">
                        <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-50 px-4 py-3">
                            <span className="font-extrabold text-lg">재고 수량 <span className="text-blue-600">(총 {totalQty}개)</span></span>
                            {rows.length > 1 && (
                                <div className="flex gap-2 items-center">
                                    <input className="w-24 px-3 py-2 rounded-lg border-2 border-gray-200 text-lg" inputMode="numeric" value={bulk} onChange={e => setBulk(e.target.value.replace(/\D/g, ''))} placeholder="수량" />
                                    <button type="button" onClick={fillAll} className="px-3 py-2 rounded-lg bg-gray-800 text-white font-bold">모두 입력</button>
                                </div>
                            )}
                        </div>
                        <ul className="divide-y divide-gray-100">
                            {rows.map(r => (
                                <li key={r.key} className="flex items-center justify-between px-4 py-3 gap-3">
                                    <span className="text-lg font-bold">{[r.color, r.size].filter(Boolean).join(' / ') || '재고 (옵션 없음)'}</span>
                                    <div className="flex items-center gap-2">
                                        <button type="button" className="w-11 h-11 rounded-lg border-2 border-gray-200 text-xl font-bold" onClick={() => setStock(s => ({ ...s, [r.key]: String(Math.max(0, (parseInt(s[r.key] || '0', 10) || 0) - 1)) }))}>−</button>
                                        <input className="w-20 text-center px-2 py-2 rounded-lg border-2 border-gray-200 text-xl font-bold" inputMode="numeric"
                                            value={stock[r.key] ?? ''} placeholder="0" onChange={e => setStock(s => ({ ...s, [r.key]: e.target.value.replace(/\D/g, '') }))} />
                                        <button type="button" className="w-11 h-11 rounded-lg border-2 border-gray-200 text-xl font-bold" onClick={() => setStock(s => ({ ...s, [r.key]: String((parseInt(s[r.key] || '0', 10) || 0) + 1) }))}>+</button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </div>
                </Card>

                {/* 4. 판매 상태 */}
                <Card className="p-5 md:p-6">
                    <h2 className="text-xl font-extrabold mb-3">④ 판매 상태</h2>
                    <div className="grid grid-cols-2 gap-3">
                        <button type="button" onClick={() => set('isActive', true)} className={`py-4 rounded-xl border-2 text-lg font-bold ${form.isActive ? 'border-green-600 bg-green-50 text-green-700' : 'border-gray-200 bg-white text-gray-500'}`}>판매중 (쇼핑몰에 보임)</button>
                        <button type="button" onClick={() => set('isActive', false)} className={`py-4 rounded-xl border-2 text-lg font-bold ${!form.isActive ? 'border-gray-700 bg-gray-100 text-gray-800' : 'border-gray-200 bg-white text-gray-500'}`}>숨김 (임시 저장)</button>
                    </div>
                </Card>
            </div>

            {/* 저장 버튼 (하단 고정) */}
            <div className={`${bottomBar} bg-white/95 backdrop-blur border-t border-gray-200 p-3`}>
                <div className="max-w-6xl mx-auto flex gap-3 justify-end">
                    <Link href="/admin/products" className={btn.outline}>취소</Link>
                    <button type="button" onClick={save} disabled={saving || uploading > 0} className={`${btn.primary} flex-1 md:flex-none min-w-40 text-lg`}>
                        {saving ? <><Loader2 className="animate-spin" /> 저장 중...</> : isEdit ? '저장하기' : '상품 등록하기'}
                    </button>
                </div>
            </div>
        </div>
    );
}
