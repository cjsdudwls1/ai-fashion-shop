// POST: 비회원 주문 조회 (주문번호 + 전화번호)
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { digitsOnly } from '@/lib/orderUtils';
import { safeApi } from '@/lib/server/api';

export async function POST(req: NextRequest) {
    return safeApi(async () => {
        const { code, phone } = await req.json();
        if (!code || !phone) return NextResponse.json({ error: '주문번호와 전화번호를 입력해주세요.' }, { status: 400 });

        const { data } = await supabaseAdmin
            .from('orders')
            .select(`id, status, total_amount, items_amount, shipping_fee, shipping_name, shipping_phone, shipping_address,
                     shipping_memo, guest_order_code, payment_method, depositor_name, tracking_company, tracking_number,
                     created_at, paid_at, cancel_reason, refunded, refund_account, order_items ( id, product_id, product_title, product_image, quantity, price_at_purchase, item_option )`)
            .eq('guest_order_code', String(code).trim().toUpperCase())
            .maybeSingle();

        // 전화번호는 숫자만 비교 (010-1234-5678 / 01012345678 모두 허용)
        if (!data || digitsOnly(data.shipping_phone) !== digitsOnly(String(phone))) {
            return NextResponse.json({ error: '일치하는 주문이 없습니다.' }, { status: 404 });
        }
        return NextResponse.json({ order: data });
    });
}
