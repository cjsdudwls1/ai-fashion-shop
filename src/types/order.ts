/** 주문 관련 공유 타입 */

export interface OrderItem {
    id: string;
    product_id: string;
    product_title: string;
    quantity: number;
    price_at_purchase: number;
    item_option: { color?: string | null; size?: string | null };
    product_image?: string | null;
}

export interface Order {
    id: string;
    user_id: string | null;
    status: string;
    total_amount: number;
    items_amount: number | null;
    shipping_fee: number | null;
    order_name: string | null;
    shipping_name: string;
    shipping_phone: string;
    shipping_address: string;
    shipping_memo: string | null;
    depositor_name: string | null;
    guest_order_code: string | null;
    payment_method: string | null;
    payment_id: string | null;
    paid_at: string | null;
    tracking_company: string | null;
    tracking_number: string | null;
    shipped_at: string | null;
    cancelled_at: string | null;
    cancel_reason: string | null;
    refunded: boolean | null;
    refund_account?: string | null;
    admin_memo: string | null;
    created_at: string;
    updated_at: string;
    order_items?: OrderItem[];
}

/** 배송지 정보 */
export interface ShippingInfo {
    name: string;
    phone: string;
    zonecode: string;
    roadAddress: string;
    detailAddress: string;
    memo: string;
}

/** 주문 요청 시 클라이언트가 보내는 상품 (가격은 서버에서 다시 계산) */
export interface OrderItemInput {
    id: string;
    selectedColor?: string;
    selectedSize?: string;
    quantity: number;
}

export interface CreateOrderInput {
    items: OrderItemInput[];
    shippingInfo: ShippingInfo;
    depositorName?: string;
    paymentMethod: 'card' | 'bank_transfer';
}
