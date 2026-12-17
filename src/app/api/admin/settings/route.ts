// 관리자 쇼핑몰 설정 조회/저장
import { NextRequest, NextResponse } from 'next/server';
import { adminApi } from '@/lib/server/api';
import { getShopSettings, saveShopSettings } from '@/lib/server/settings';
import { revalidatePath } from 'next/cache';

export async function GET() {
    return adminApi(async () => NextResponse.json(await getShopSettings()));
}

export async function PUT(req: NextRequest) {
    return adminApi(async () => {
        const b = await req.json();
        await saveShopSettings({
            shippingFee: Number(b.shippingFee) || 0,
            freeShippingThreshold: Number(b.freeShippingThreshold) || 0,
            bankName: String(b.bankName || ''),
            bankAccount: String(b.bankAccount || ''),
            bankHolder: String(b.bankHolder || ''),
            notice: String(b.notice || ''),
        });
        revalidatePath('/', 'layout');
        return NextResponse.json({ success: true });
    });
}
