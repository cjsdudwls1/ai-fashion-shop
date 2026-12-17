// 포트원(PortOne) V2 서버 API 호출 (서버 전용)
// 문서: https://developers.portone.io/api/rest-v2/payment
const API = 'https://api.portone.io';

function authHeader() {
  const secret = process.env.PORTONE_API_SECRET;
  if (!secret) throw new Error('PORTONE_API_SECRET 환경변수가 설정되지 않았습니다.');
  return { Authorization: `PortOne ${secret}`, 'Content-Type': 'application/json' };
}

export interface PortOnePayment {
  id: string;
  status: string; // READY | PAID | FAILED | CANCELLED | PARTIAL_CANCELLED | VIRTUAL_ACCOUNT_ISSUED | PAY_PENDING
  amount: { total: number };
  transactionId?: string;
  channel?: { pgProvider?: string };
  method?: { type?: string };
}

/** 결제 단건 조회 */
export async function getPayment(paymentId: string): Promise<PortOnePayment> {
  const res = await fetch(`${API}/payments/${encodeURIComponent(paymentId)}`, {
    headers: authHeader(),
    cache: 'no-store',
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`포트원 결제 조회 실패 (${res.status}): ${text.slice(0, 200)}`);
  }
  return res.json();
}

/** 결제 전액 취소(환불) */
export async function cancelPayment(paymentId: string, reason: string): Promise<void> {
  const res = await fetch(`${API}/payments/${encodeURIComponent(paymentId)}/cancel`, {
    method: 'POST',
    headers: authHeader(),
    body: JSON.stringify({ reason: reason || '주문 취소' }),
  });
  if (!res.ok) {
    const text = await res.text();
    // 이미 취소된 결제는 성공으로 간주
    if (text.includes('ALREADY_CANCELLED')) return;
    throw new Error(`포트원 결제 취소 실패 (${res.status}): ${text.slice(0, 200)}`);
  }
}
