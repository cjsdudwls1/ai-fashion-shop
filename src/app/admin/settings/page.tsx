'use client';

// 쇼핑몰 설정: 배송비, 무료배송 기준, 무통장입금 계좌, 공지
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Loader2 } from 'lucide-react';
import { api, Card, Loading, PageTitle, btn, input, label } from '@/components/admin/ui';
import { useUnsavedGuard } from '@/components/admin/useUnsavedGuard';
import type { ShopSettings } from '@/lib/types';
import { won } from '@/lib/productUtils';

export default function SettingsPage() {
    const [s, setS] = useState<ShopSettings | null>(null);
    const [saving, setSaving] = useState(false);
    const [savedSnap, setSavedSnap] = useState('');

    useEffect(() => {
        api<ShopSettings>('/api/admin/settings').then(d => { setS(d); setSavedSnap(JSON.stringify(d)); }).catch(e => toast.error(e.message));
    }, []);
    useUnsavedGuard(!!s && JSON.stringify(s) !== savedSnap, '설정을 고쳤는데 아직 [설정 저장]을 안 누르셨습니다.\n이대로 나가면 고친 내용이 사라집니다.');
    if (!s) return <Loading />;

    const set = <K extends keyof ShopSettings>(k: K, v: ShopSettings[K]) => setS({ ...s, [k]: v });
    const num = (v: string) => Number(v.replace(/\D/g, '')) || 0;

    const save = async () => {
        setSaving(true);
        try {
            await api('/api/admin/settings', { method: 'PUT', body: JSON.stringify(s) });
            setSavedSnap(JSON.stringify(s));
            toast.success('설정을 저장했습니다');
        } catch (e) {
            toast.error((e as Error).message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="space-y-5 max-w-2xl">
            <PageTitle title="쇼핑몰 설정" />

            <Card className="p-5 md:p-6 space-y-4">
                <h2 className="text-xl font-extrabold">배송비</h2>
                <div>
                    <label className={label}>기본 배송비 (원)</label>
                    <input className={input} inputMode="numeric" value={s.shippingFee} onChange={e => set('shippingFee', num(e.target.value))} />
                </div>
                <div>
                    <label className={label}>무료배송 기준 금액 (원) — 0 이면 무료배송 없음</label>
                    <input className={input} inputMode="numeric" value={s.freeShippingThreshold} onChange={e => set('freeShippingThreshold', num(e.target.value))} />
                </div>
                <p className="text-gray-600 bg-gray-50 rounded-xl p-3">
                    👉 {s.freeShippingThreshold > 0 ? `${won(s.freeShippingThreshold)} 이상 구매 시 무료배송, 그 외 ` : '항상 '}배송비 {won(s.shippingFee)}
                </p>
            </Card>

            <Card className="p-5 md:p-6 space-y-4">
                <h2 className="text-xl font-extrabold">무통장입금 계좌</h2>
                <p className="text-gray-500 -mt-2">고객이 무통장입금을 선택하면 이 계좌가 안내됩니다.</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label className={label}>은행</label>
                        <input className={input} value={s.bankName} onChange={e => set('bankName', e.target.value)} placeholder="예) 농협" />
                    </div>
                    <div>
                        <label className={label}>예금주</label>
                        <input className={input} value={s.bankHolder} onChange={e => set('bankHolder', e.target.value)} placeholder="예) 천영진" />
                    </div>
                </div>
                <div>
                    <label className={label}>계좌번호</label>
                    <input className={input} value={s.bankAccount} onChange={e => set('bankAccount', e.target.value)} placeholder="예) 351-1234-5678-90" />
                </div>
            </Card>

            <Card className="p-5 md:p-6 space-y-4">
                <h2 className="text-xl font-extrabold">쇼핑몰 공지 (선택)</h2>
                <p className="text-gray-500 -mt-2">쇼핑몰 맨 위에 띠로 보입니다. 예) 12/24~12/26 택배 휴무</p>
                <input className={input} value={s.notice} onChange={e => set('notice', e.target.value)} placeholder="비워두면 표시 안 함" />
            </Card>

            <button onClick={save} disabled={saving} className={`${btn.primary} w-full text-lg py-4`}>
                {saving && <Loader2 className="animate-spin" />} 설정 저장
            </button>
        </div>
    );
}
