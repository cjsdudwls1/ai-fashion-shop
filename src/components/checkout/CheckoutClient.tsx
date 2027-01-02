"use client";

import { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, X } from 'lucide-react';
import dynamic from 'next/dynamic';

const DaumPostcode = dynamic(() => import('react-daum-postcode'), {
    loading: () => <div style={{ height: '450px', background: 'var(--bg-elevated)' }} className="animate-shimmer" />,
    ssr: false,
});
import { useCartStore } from '@/store/cartStore';
import ShippingForm from '@/components/checkout/ShippingForm';
import OrderSummary from '@/components/checkout/OrderSummary';
import DepositInfo from '@/components/checkout/DepositInfo';
import toast from 'react-hot-toast';
import { syncCart, invalidMessage } from '@/lib/cartSync';
import { calcShippingFee } from '@/lib/shipping';
import { useShopSettings } from '@/hooks/useShopSettings';
import { useCheckoutAuth } from '@/hooks/useCheckoutAuth';
import { useCheckoutForm } from '@/hooks/useCheckoutForm';
import * as PortOne from '@portone/browser-sdk/v2';
import PaymentMethodSelector, { PaymentMethodType } from '@/components/checkout/PaymentMethodSelector';
import { PORTONE_STORE_ID, PORTONE_CHANNEL_KEY, isCardPaymentAvailable } from '@/lib/portone';

export default function CheckoutClient() {
    const router = useRouter();
    // ?buy=now : [바로 구매]로 들어온 경우 그 상품만 결제 (장바구니는 건드리지 않음)
    const isBuyNow = useSearchParams().get('buy') === 'now';
    const cartItems = useCartStore(s => s.items);
    const buyNowItem = useCartStore(s => s.buyNowItem);
    const clearCart = useCartStore(s => s.clearCart);
    const setBuyNowItem = useCartStore(s => s.setBuyNowItem);
    const items = useMemo(() => (isBuyNow ? (buyNowItem ? [buyNowItem] : []) : cartItems), [isBuyNow, buyNowItem, cartItems]);
    const backUrl = isBuyNow && buyNowItem ? `/products/${buyNowItem.id}` : '/cart';
    const clearOrdered = () => (isBuyNow ? setBuyNowItem(null) : clearCart());

    const { authLoading, defaultShipping } = useCheckoutAuth();
    const {
        shippingInfo,
        setShippingInfo,
        depositorName,
        setDepositorName,
        fieldErrors,
        handleBlur,
        markAllTouched,
        isValid,
        openPostcode,
        setOpenPostcode,
        handleCompletePostcode,
    } = useCheckoutForm(defaultShipping);

    const [isProcessing, setIsProcessing] = useState(false);
    const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>('bank_transfer');
    const isOrderCompleted = useRef(false);

    const { settings } = useShopSettings();

    // 최신 가격/재고 동기화
    useEffect(() => {
        syncCart(isBuyNow).then(r => {
            const msg = invalidMessage(r);
            if (msg) {
                toast.error(`주문할 수 없는 상품이 있습니다.\n${msg}`, { duration: 6000 });
                router.replace(backUrl);
            }
        }).catch(() => {});
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [router, isBuyNow]);

    // 장바구니 비어있으면 리다이렉트
    useEffect(() => {
        if (!authLoading && items.length === 0 && !isOrderCompleted.current) {
            toast.error(isBuyNow ? '주문할 상품이 없습니다.' : '장바구니가 비어있습니다.');
            router.push(isBuyNow ? '/products' : '/cart');
        }
    }, [items, router, authLoading, isBuyNow]);

    // Handle Payment & Validation
    const handlePayment = async () => {
        markAllTouched();

        if (!isValid(paymentMethod)) {
            if (!shippingInfo.name.trim()) toast.error('받는 분 이름을 입력해주세요.');
            else if (!shippingInfo.phone.trim()) toast.error('연락처를 입력해주세요.');
            else if (!shippingInfo.roadAddress) toast.error('주소를 검색해주세요.');
            else if (!shippingInfo.detailAddress.trim()) toast.error('상세 주소를 입력해주세요.');
            else if (paymentMethod === 'bank_transfer' && !depositorName.trim()) toast.error('입금자명을 입력해주세요.');
            return;
        }

        setIsProcessing(true);
        try {
            // 가격·배송비는 서버에서 다시 계산한다 (클라이언트는 상품/옵션/수량만 전송)
            const itemsPayload = items.map(item => ({
                id: item.id,
                quantity: item.quantity,
                selectedColor: item.selectedColor,
                selectedSize: item.selectedSize,
            }));

            if (paymentMethod === 'card' && !isCardPaymentAvailable()) {
                throw new Error('현재 카드결제 준비 중입니다. 무통장입금을 이용해주세요.');
            }

            const response = await fetch('/api/orders', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ items: itemsPayload, shippingInfo, depositorName, paymentMethod }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || '주문 처리 중 오류가 발생했습니다.');

            // 비회원 주문조회용 연락처 임시 저장
            sessionStorage.setItem('lastOrderPhone', shippingInfo.phone);
            // 카드결제 완료 페이지에서 장바구니/바로구매 중 무엇을 비울지 알려주기
            sessionStorage.setItem('checkoutMode', isBuyNow ? 'buynow' : 'cart');

            if (paymentMethod === 'bank_transfer') {
                isOrderCompleted.current = true;
                clearOrdered();
                router.replace(`/checkout/complete?method=bank&code=${data.orderCode}&amount=${data.totalAmount}`);
                return;
            }

            // 카드결제: 포트원 결제창 호출
            // (모바일은 결제 후 redirectUrl 로 이동, PC는 아래 응답을 받음)
            const paymentResponse = await PortOne.requestPayment({
                storeId: PORTONE_STORE_ID,
                channelKey: PORTONE_CHANNEL_KEY,
                paymentId: data.paymentId,
                orderName: data.orderName,
                totalAmount: data.totalAmount,
                currency: 'CURRENCY_KRW',
                payMethod: 'CARD',
                customer: {
                    fullName: shippingInfo.name,
                    phoneNumber: shippingInfo.phone.replace(/\D/g, ''),
                },
                redirectUrl: `${window.location.origin}/checkout/complete`,
            });

            const qs = new URLSearchParams({ paymentId: data.paymentId });
            if (paymentResponse?.code != null) {
                qs.set('code', String(paymentResponse.code));
                qs.set('message', paymentResponse.message || '');
            }
            isOrderCompleted.current = true;
            router.replace(`/checkout/complete?${qs.toString()}`);
        } catch (error: unknown) {
            console.error(error);
            const errMsg = error instanceof Error ? error.message : '결제 처리 중 오류가 발생했습니다.';
            toast.error(errMsg, { duration: 6000 });
        } finally {
            setIsProcessing(false);
        }
    };

    if (authLoading) {
        return (
            <div className="min-h-screen bg-[var(--bg-dark)] pt-32 pb-24 px-4 sm:px-6 flex items-center justify-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[var(--primary-color)]"></div>
            </div>
        );
    }

    if (items.length === 0) return null;

    const totalPrice = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const shippingFee = calcShippingFee(totalPrice, settings);
    const finalPrice = totalPrice + shippingFee;

    return (
        <div className="min-h-screen bg-[var(--bg-dark)] pt-28 checkout-page-wrapper" style={{ paddingBottom: '160px' }}>
            <div className="checkout-container">
                <h1 className="text-[24px] font-bold text-[var(--text-primary)] mb-8">
                    주문/결제
                </h1>

                <div className="checkout-grid">
                    {/* Left Column: 배송/입금 정보 (70%) */}
                    <div className="checkout-left flex flex-col gap-6">
                        {/* 배송지 정보 */}
                        <ShippingForm
                            shippingInfo={shippingInfo}
                            setShippingInfo={setShippingInfo}
                            setOpenPostcode={setOpenPostcode}
                            fieldErrors={fieldErrors}
                            onBlur={handleBlur}
                        />

                        {/* 결제 수단 섹션 */}
                        <PaymentMethodSelector 
                            selectedMethod={paymentMethod}
                            onMethodSelect={setPaymentMethod}
                        />

                        {/* 입금 정보 섹션 (무통장 입금 시에만 렌더링) */}
                        {paymentMethod === 'bank_transfer' && (
                            <DepositInfo
                                depositorName={depositorName}
                                setDepositorName={setDepositorName}
                                error={fieldErrors.depositorName}
                                onBlur={() => handleBlur('depositorName')}
                            />
                        )}
                    </div>

                    {/* Right: Order Summary (30%) — desktop only */}
                    <div className="checkout-right hidden lg:block">
                        <OrderSummary
                            items={items}
                            totalPrice={totalPrice}
                            isProcessing={isProcessing}
                            onPayment={handlePayment}
                        />
                    </div>
                </div>

                {/* Mobile: 주문 요약 인라인 표시 */}
                <div className="lg:hidden mt-6">
                    <OrderSummary
                        items={items}
                        totalPrice={totalPrice}
                        isProcessing={isProcessing}
                        onPayment={() => { }} // 모바일은 sticky 버튼으로 결제
                        hideCta={true}
                    />
                </div>
            </div>

            {/* Mobile: 하단 sticky 결제 버튼 */}
            <div className="checkout-mobile-sticky-btn lg:hidden">
                <button
                    onClick={handlePayment}
                    disabled={isProcessing}
                    className="checkout-cta-btn"
                >
                    {isProcessing ? (
                        <>
                            <Loader2 className="animate-spin h-5 w-5 text-white inline-block mr-2" />
                            처리 중...
                        </>
                    ) : (
                        `${finalPrice.toLocaleString()}원 결제하기`
                    )}
                </button>
            </div>

            {/* Daum Postcode 모달 */}
            {openPostcode && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
                    <div className="bg-[var(--bg-elevated)] w-full max-w-lg rounded-[var(--radius-lg)] shadow-2xl relative overflow-hidden">
                        <div className="flex justify-between items-center p-5 border-b border-[var(--border-color)]">
                            <h3 className="text-lg font-bold text-[var(--text-primary)]">주소 검색</h3>
                            <button
                                onClick={() => setOpenPostcode(false)}
                                className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="h-[450px]">
                            <DaumPostcode onComplete={handleCompletePostcode} style={{ height: '100%' }} />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
