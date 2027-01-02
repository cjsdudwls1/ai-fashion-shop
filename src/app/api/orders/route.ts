// POST: 주문 생성 (무통장입금 / 카드결제 사전등록 공용)
import { NextRequest, NextResponse } from 'next/server';
import { createOrder, expireStalePendingOrders } from '@/services/orderService';
import { getCurrentUser } from '@/lib/authUtils';
import { safeApi } from '@/lib/server/api';
import type { CreateOrderInput } from '@/types/order';

export async function POST(req: NextRequest) {
    return safeApi(async () => {
        const input = (await req.json()) as CreateOrderInput;
        // 결제창만 띄우고 떠난 '결제 진행중' 주문이 재고를 계속 잡고 있지 않도록 먼저 정리
        // (예전엔 관리자 화면을 열어야만 정리돼서, 그 사이 다른 손님에게 품절로 보였음)
        await expireStalePendingOrders().catch(e => console.error('[expireStalePendingOrders]', e));
        const user = await getCurrentUser().catch(() => null);
        const result = await createOrder(input, user?.id ?? null);
        return NextResponse.json({ success: true, ...result });
    });
}
