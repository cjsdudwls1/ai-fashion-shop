'use client';

// 고객 화면용 쇼핑몰 설정 (배송비/계좌/공지). 한 번 받아오면 페이지 이동 간 재사용.
import { useEffect, useState } from 'react';
import type { ShopSettings } from '@/lib/types';

const FALLBACK: ShopSettings = { shippingFee: 3000, freeShippingThreshold: 50000, bankName: '', bankAccount: '', bankHolder: '', notice: '' };
let cache: ShopSettings | null = null;
let pending: Promise<ShopSettings> | null = null;

function load(): Promise<ShopSettings> {
    if (!pending) {
        pending = fetch('/api/shop-settings', { cache: 'no-store' })
            .then(r => (r.ok ? r.json() : FALLBACK))
            .then((s: ShopSettings) => (cache = s))
            .catch(() => FALLBACK);
    }
    return pending;
}

export function useShopSettings(): { settings: ShopSettings; loaded: boolean } {
    const [s, setS] = useState<ShopSettings | null>(cache);
    useEffect(() => {
        if (!cache) load().then(setS);
    }, []);
    return { settings: s || FALLBACK, loaded: !!s };
}
