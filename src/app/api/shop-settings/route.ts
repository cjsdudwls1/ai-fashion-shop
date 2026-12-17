// GET: 고객 화면용 쇼핑몰 설정 (배송비, 무통장 계좌, 공지)
import { NextResponse } from 'next/server';
import { getShopSettings } from '@/lib/server/settings';

export const dynamic = 'force-dynamic';

export async function GET() {
    const s = await getShopSettings();
    return NextResponse.json(s);
}
