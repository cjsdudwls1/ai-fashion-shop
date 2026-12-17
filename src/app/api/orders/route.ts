// POST: 주문 생성 (무통장입금 / 카드결제 사전등록 공용)
import { NextRequest, NextResponse } from 'next/server';
import { createOrder } from '@/services/orderService';
import { getCurrentUser } from '@/lib/authUtils';
import { safeApi } from '@/lib/server/api';
import type { CreateOrderInput } from '@/types/order';

export async function POST(req: NextRequest) {
    return safeApi(async () => {
        const input = (await req.json()) as CreateOrderInput;
        const user = await getCurrentUser().catch(() => null);
        const result = await createOrder(input, user?.id ?? null);
        return NextResponse.json({ success: true, ...result });
    });
}
