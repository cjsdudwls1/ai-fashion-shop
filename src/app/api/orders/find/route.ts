// POST: 주문번호 찾기 (이름 + 전화번호로 비회원 주문 목록)
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { digitsOnly } from '@/lib/orderUtils';
import { safeApi } from '@/lib/server/api';

export async function POST(req: NextRequest) {
    return safeApi(async () => {
        const { name, phone } = await req.json();
        if (!name || !phone) return NextResponse.json({ error: '이름과 전화번호를 입력해주세요.' }, { status: 400 });

        const { data } = await supabaseAdmin
            .from('orders')
            .select('guest_order_code, created_at, total_amount, status, shipping_phone, order_name')
            .eq('shipping_name', String(name).trim())
            .is('user_id', null)
            .order('created_at', { ascending: false })
            .limit(20);

        const orders = (data || [])
            .filter(o => digitsOnly(o.shipping_phone) === digitsOnly(String(phone)))
            .map(o => ({ guest_order_code: o.guest_order_code, created_at: o.created_at, total_amount: o.total_amount, status: o.status, order_name: o.order_name }));
        return NextResponse.json({ orders });
    });
}
