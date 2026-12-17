// 주문 상태 관련 유틸리티 (클라이언트·서버 공용)
// DB에는 영어 키를 저장하고, 화면에는 한글 라벨로 보여준다.

export type OrderStatus =
    | 'pending_payment'
    | 'payment_confirming'
    | 'paid'
    | 'shipped'
    | 'delivered'
    | 'cancelled';

export const ORDER_STATUSES: OrderStatus[] = [
    'pending_payment', 'payment_confirming', 'paid', 'shipped', 'delivered', 'cancelled',
];

export interface StatusInfo {
    label: string;
    color: string;
    description: string;
}

export const ORDER_STATUS_MAP: Record<OrderStatus, StatusInfo> = {
    pending_payment: {
        label: '결제 진행중',
        color: 'bg-gray-100 text-gray-600 dark:bg-gray-500/20 dark:text-gray-300',
        description: '카드 결제창이 열린 상태 (30분 내 미결제 시 자동 취소)',
    },
    payment_confirming: {
        label: '입금 대기',
        color: 'bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-400',
        description: '무통장입금 주문. 통장에 입금되었는지 확인 후 [입금 확인]을 눌러주세요.',
    },
    paid: {
        label: '결제 완료 · 발송 대기',
        color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
        description: '결제 완료. 상품을 포장해 발송하고 송장번호를 입력해주세요.',
    },
    shipped: {
        label: '배송중',
        color: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400',
        description: '택배 발송 완료',
    },
    delivered: {
        label: '배송 완료',
        color: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
        description: '고객에게 배송 완료',
    },
    cancelled: {
        label: '취소됨',
        color: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
        description: '주문 취소 (재고 자동 복구됨)',
    },
};

export function getStatusInfo(status: string): StatusInfo {
    return (
        ORDER_STATUS_MAP[status as OrderStatus] || {
            label: status,
            color: 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]',
            description: '',
        }
    );
}

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
    card: '카드결제',
    bank_transfer: '무통장입금',
};

// 택배사 목록 (배송조회 링크용)
export const COURIERS: { name: string; trackUrl: (no: string) => string }[] = [
    { name: 'CJ대한통운', trackUrl: no => `https://trace.cjlogistics.com/next/tracking.html?wblNo=${no}` },
    { name: '우체국택배', trackUrl: no => `https://service.epost.go.kr/trace.RetrieveDomRigiTraceList.comm?sid1=${no}` },
    { name: '한진택배', trackUrl: no => `https://www.hanjin.com/kor/CMS/DeliveryMgr/WaybillResult.do?mCode=MN038&schLang=KR&wblnumText2=${no}` },
    { name: '롯데택배', trackUrl: no => `https://www.lotteglogis.com/home/reservation/tracking/linkView?InvNo=${no}` },
    { name: '로젠택배', trackUrl: no => `https://www.ilogen.com/web/personal/trace/${no}` },
    { name: '경동택배', trackUrl: no => `https://kdexp.com/service/delivery/etc/delivery.do?barcode=${no}` },
    { name: '편의점택배(GS)', trackUrl: no => `https://www.cvsnet.co.kr/invoice/tracking.do?invoice_no=${no}` },
];

export function trackingUrl(company?: string | null, no?: string | null): string | null {
    if (!company || !no) return null;
    const c = COURIERS.find(c => c.name === company);
    return c ? c.trackUrl(encodeURIComponent(no.replace(/[^0-9A-Za-z]/g, ''))) : null;
}

// 주문번호 생성 (8자리 영숫자, 혼동되는 0/O/1/I 제외) - Web Crypto 사용
export function generateOrderCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const array = new Uint32Array(8);
    crypto.getRandomValues(array);
    let result = '';
    for (let i = 0; i < 8; i++) {
        result += chars[array[i] % chars.length];
    }
    return result;
}

/** 전화번호에서 숫자만 */
export const digitsOnly = (s: string) => (s || '').replace(/\D/g, '');
