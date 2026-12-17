// POST: 카드결제 완료 후 서버 검증 (결제완료 페이지에서 호출)
import { NextRequest, NextResponse } from 'next/server';
import { syncPayment } from '@/services/orderService';
import { safeApi } from '@/lib/server/api';

export async function POST(req: NextRequest) {
    return safeApi(async () => {
        const { paymentId } = await req.json();
        if (!paymentId) return NextResponse.json({ error: 'paymentId가 필요합니다.' }, { status: 400 });
        const result = await syncPayment(String(paymentId));
        if (result.status !== 'paid' && result.status !== 'shipped' && result.status !== 'delivered') {
            return NextResponse.json({ error: result.message || '결제가 완료되지 않았습니다.', ...result }, { status: 400 });
        }
        return NextResponse.json({ success: true, ...result });
    });
}
