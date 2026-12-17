// POST: 결제창을 닫거나 실패했을 때 → 주문 취소 + 재고 복구
import { NextRequest, NextResponse } from 'next/server';
import { cancelPendingOrder } from '@/services/orderService';
import { safeApi } from '@/lib/server/api';

export async function POST(req: NextRequest) {
    return safeApi(async () => {
        const { paymentId } = await req.json();
        if (!paymentId) return NextResponse.json({ error: 'paymentId가 필요합니다.' }, { status: 400 });
        await cancelPendingOrder(String(paymentId));
        return NextResponse.json({ success: true });
    });
}
