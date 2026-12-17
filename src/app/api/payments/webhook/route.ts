// POST: 포트원 웹훅 (고객이 결제 후 창을 닫아도 서버에서 결제 확인)
// 포트원 콘솔 > 결제연동 > 웹훅 URL 에 https://내도메인/api/payments/webhook 등록
// 본문 내용은 믿지 않고 paymentId 로 포트원 API 를 다시 조회해 검증한다.
import { NextRequest, NextResponse } from 'next/server';
import { syncPayment } from '@/services/orderService';

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const paymentId: string | undefined = body?.data?.paymentId || body?.payment_id;
        if (paymentId) {
            await syncPayment(paymentId);
        }
    } catch (e) {
        // 우리 주문이 아닌 결제 등은 무시 (포트원 재시도 방지를 위해 200 응답)
        console.error('[portone webhook]', e);
    }
    return NextResponse.json({ ok: true });
}
