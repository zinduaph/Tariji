

import { useContext, useState, useEffect } from "react";
import { shopContext } from "../context/shopContext";
import { X, Loader2, CheckCircle, AlertCircle } from "lucide-react";
import toast from "react-hot-toast";
import PaystackPop from '@paystack/inline-js';

const CheckoutModal = ({
    onOpen,
    onClose,
    paymentResult,
    formData,
    handleInputChange,
    currency,
    total,
    paymentMethod,
    setPaymentMethod,
    isProcessing,
    handlePlaceOrder
}) => {
    if (!onOpen) return null;
    return (
        <>
            <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50 p-4">
                <div className="bg-white rounded-lg p-6 w-full max-w-md shadow-lg">
                    <div className="flex justify-between mb-4">
                        <h2 className="text-xl font-semibold">Complete Purchase</h2>
                        <button onClick={onClose} className="text-gray-500 hover:text-gray-700">
                            <X size={24} />
                        </button>
                    </div>

                    {paymentResult && (
                        <div className={`mb-4 p-3 rounded-md ${
                            paymentResult.status === 'success' ? 'bg-green-100' :
                            paymentResult.status === 'pending' ? 'bg-yellow-100' :
                            'bg-red-100'
                        }`}>
                            <div className="flex items-center gap-2">
                                {paymentResult.status === 'success' && <CheckCircle className="text-green-600" size={20} />}
                                {paymentResult.status === 'pending' && <Loader2 className="text-yellow-600 animate-spin" size={20} />}
                                {paymentResult.status === 'error' && <AlertCircle className="text-red-600" size={20} />}
                                <p className={`text-sm ${
                                    paymentResult.status === 'success' ? 'text-green-800' :
                                    paymentResult.status === 'pending' ? 'text-yellow-800' :
                                    'text-red-800'
                                }`}>
                                    {paymentResult.message}
                                </p>
                            </div>
                            {paymentResult.status === 'success' && paymentResult.mpesaReceipt && (
                                <p className="text-xs text-green-600 mt-1">Receipt: {paymentResult.mpesaReceipt}</p>
                            )}
                        </div>
                    )}

                    <div className="space-y-4 mb-6">
                        <input
                            type="text"
                            name="name"
                            placeholder="Full Name *"
                            value={formData.name}
                            onChange={handleInputChange}
                            className="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-500"
                        />
                        <input
                            type="email"
                            name="email"
                            placeholder="Email Address *"
                            value={formData.email}
                            onChange={handleInputChange}
                            className="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-500"
                        />
                        <input
                            type="tel"
                            name="phone"
                            placeholder={`Phone Number${paymentMethod === 'payhero' ? ' (required for M-Pesa)' : ' (optional)'}`}
                            required={paymentMethod === 'payhero'}
                            value={formData.phone}
                            onChange={handleInputChange}
                            className="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-500"
                        />
                    </div>

                    <fieldset className="mb-5">
                        <legend className="mb-2 font-medium">Payment method</legend>
                        <div className="flex flex-col gap-2">
                            <label className="flex items-center gap-2">
                                <input type="radio" name="paymentMethod" value="paystack" checked={paymentMethod === 'paystack'} onChange={() => setPaymentMethod('paystack')} />
                                Paystack
                            </label>
                            <label className="flex items-center gap-2">
                                <input type="radio" name="paymentMethod" value="payhero" checked={paymentMethod === 'payhero'} onChange={() => setPaymentMethod('payhero')} />
                                PayHero (M-Pesa)
                            </label>
                        </div>
                    </fieldset>

                    <div className="mb-4 p-3 bg-orange-50 rounded-md">
                        <p className="text-lg font-semibold">Total: <span className="text-orange-600">{currency}{total.toFixed(2)}</span></p>
                        <p className="text-sm text-gray-600">Digital products - delivered instantly via email</p>
                    </div>

                    <div className="flex gap-3">
                        <button
                            onClick={onClose}
                            className="flex-1 px-4 py-2 bg-gray-300 text-gray-700 rounded-md hover:bg-gray-400"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={handlePlaceOrder}
                            disabled={isProcessing || paymentResult?.status === 'success'}
                            className={`flex-1 px-4 py-2 text-white rounded-md flex items-center justify-center gap-2 ${
                                isProcessing || paymentResult?.status === 'success'
                                    ? 'bg-gray-400 cursor-not-allowed'
                                    : 'bg-orange-500 hover:bg-orange-600'
                            }`}
                        >
                            {isProcessing ? (
                                <>
                                    <Loader2 className="animate-spin" size={18} />
                                    Processing...
                                </>
                            ) : (
                                paymentMethod === 'payhero' ? 'Pay with PayHero' : 'Pay with Paystack'
                            )}
                        </button>
                    </div>
                </div>
            </div>
        </>
    );
};

const CheckoutPage = () => {
    const { currency, cartProducts, getTotalCartAmount, removeFromCart, cartItems: contextCartItems } = useContext(shopContext);
    const [cartItems, setCartItems] = useState([]);
    const [total, setTotal] = useState(0);
    const [isLoading, setIsLoading] = useState(true);

    // Build cart items directly instead of using getCartItems() to avoid stale closure
    const buildCartItems = () => {
        const items = [];
        for (const itemId in contextCartItems) {
            if (contextCartItems[itemId] > 0) {
                // First try to get from cartProducts, then from localStorage
                let itemInfo = cartProducts[itemId];
                if (!itemInfo) {
                    // Try to get from localStorage directly as fallback
                    const savedCartProducts = localStorage.getItem('cartProducts');
                    if (savedCartProducts) {
                        const parsed = JSON.parse(savedCartProducts);
                        itemInfo = parsed[itemId];
                    }
                }
                if (itemInfo) {
                    items.push({
                        ...itemInfo,
                        id: itemInfo._id || itemInfo.id || itemId,
                        _id: itemInfo._id || itemId,
                        quantity: contextCartItems[itemId]
                    });
                }
            }
        }
        return items;
    };

    // Update cart items when they change
    useEffect(() => {
        // Wait for cart data to be loaded
        if (Object.keys(contextCartItems).length > 0) {
            const items = buildCartItems();
            setCartItems(items);
            setTotal(getTotalCartAmount());
        } else {
            setCartItems([]);
            setTotal(0);
        }
        setIsLoading(false);
    }, [contextCartItems, cartProducts, getTotalCartAmount]);


    const [showPlaceOrderModal, setShowPlaceOrderModal] = useState(false);
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        phone: ''
    });
    const [isProcessing, setIsProcessing] = useState(false);
    const [paymentResult, setPaymentResult] = useState(null);
    const [paymentMethod, setPaymentMethod] = useState('paystack');
    const paystackReference = new URLSearchParams(window.location.search).get('reference');

    useEffect(() => {
        if (!paystackReference) return;

        const confirmPayment = async () => {
            try {
                const response = await fetch(
                    `${import.meta.env.VITE_BACKEND_URL || 'http://localhost:8000'}/api/payment/paystack/verify/${paystackReference}`
                );
                const data = await response.json();

                if (data.success && data.paymentStatus === 'completed') {
                    setPaymentResult({
                        status: 'success',
                        message: 'Payment successful! Your products will be delivered to your email.'
                    });
                    toast.success('Payment received! Check your email for your products.');
                    cartItems.forEach(item => removeFromCart(item.id || item._id));
                    window.history.replaceState({}, document.title, window.location.pathname);
                } else {
                    setPaymentResult({ status: 'error', message: 'Payment was not completed.' });
                }
            } catch (error) {
                console.error('Paystack confirmation error:', error);
                setPaymentResult({ status: 'error', message: 'Unable to confirm payment.' });
            }
        };

        confirmPayment();
    }, [paystackReference, cartItems, removeFromCart]);

    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handlePlaceOrderClick = () => {
        setShowPlaceOrderModal(true);
        setPaymentResult(null);
    };

    // Start the selected payment method on the backend.
    const handlePlaceOrder = async () => {
        if (!formData.name || !formData.email) {
            toast.error('Please fill in all required fields');
            return;
        }
        if (paymentMethod === 'payhero' && !formData.phone.trim()) {
            toast.error('Enter your phone number for the PayHero M-Pesa prompt');
            return;
        }

        setIsProcessing(true);
        setPaymentResult(null);

        try {
            const productNames = cartItems.map(item => item.name).join(', ');
            
            // Format cart items for order creation
            const cartItemsData = cartItems.map(item => ({
                productId: item.id || item._id,
                productName: item.name,
                quantity: item.quantity,
                price: item.price,
                image: item.image
            }));
            
            const response = await fetch(
                `${import.meta.env.VITE_BACKEND_URL || 'http://localhost:8000'}/api/payment/${paymentMethod}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        fullName: formData.name,
                        email: formData.email,
                        address: 'Digital Products - No Delivery',
                        phone: formData.phone,
                        amount: total,
                        productName: productNames,
                        cartItems: cartItemsData
                    })
                }
            );

            const data = await response.json();

            if (paymentMethod === 'payhero') {
                if (!data.success || !data.paymentId) {
                    throw new Error(data.message || 'Unable to initialize PayHero payment');
                }

                setPaymentResult({
                    status: 'pending',
                    message: 'Payment prompt sent. Complete it on your phone.',
                    paymentId: data.paymentId
                });
                for (let attempt = 0; attempt < 24; attempt += 1) {
                    await new Promise(resolve => setTimeout(resolve, 5000));
                    const statusResponse = await fetch(
                        `${import.meta.env.VITE_BACKEND_URL || 'http://localhost:8000'}/api/payment/payhero/status/${encodeURIComponent(data.paymentId)}`
                    );
                    const statusData = await statusResponse.json();
                    if (!statusResponse.ok || !statusData.success) {
                        throw new Error(statusData.message || 'Unable to check PayHero payment status');
                    }
                    if (statusData.paymentStatus === 'completed') {
                        setPaymentResult({
                            status: 'success',
                            message: 'Payment successful! Your products will be delivered to your email.',
                            mpesaReceipt: statusData.mpesaReceipt
                        });
                        toast.success('Payment received! Check your email for your products.');
                        cartItems.forEach(item => removeFromCart(item.id || item._id));
                        return;
                    }
                    if (statusData.paymentStatus === 'failed') {
                        setPaymentResult({ status: 'error', message: 'Payment failed or was cancelled. You can try again.' });
                        return;
                    }
                }
                setPaymentResult({
                    status: 'pending',
                    message: 'Still waiting for PayHero to confirm your payment. Your order will be delivered after confirmation.'
                });
                return;
            }

            if (data.success && data.accessCode) {
                setPaymentResult({
                    status: 'pending',
                    message: 'Complete your payment in the secure Paystack window.',
                    paymentId: data.paymentId,
                    reference: data.reference
                });
                new PaystackPop().resumeTransaction(data.accessCode, {
                    onSuccess: async (transaction) => {
                        try {
                            const reference = transaction.reference || data.reference;
                            const verification = await fetch(
                                `${import.meta.env.VITE_BACKEND_URL || 'http://localhost:8000'}/api/payment/paystack/verify/${encodeURIComponent(reference)}`
                            );
                            const result = await verification.json();

                            if (result.success && result.paymentStatus === 'completed') {
                                setPaymentResult({
                                    status: 'success',
                                    message: 'Payment successful! Your products will be delivered to your email.'
                                });
                                toast.success('Payment received! Check your email for your products.');
                                cartItems.forEach(item => removeFromCart(item.id || item._id));
                            } else {
                                setPaymentResult({
                                    status: 'error',
                                    message: 'Payment could not be confirmed. Please contact support if you were charged.'
                                });
                            }
                        } catch (error) {
                            console.error('Paystack confirmation error:', error);
                            setPaymentResult({
                                status: 'error',
                                message: 'Unable to confirm payment. Please contact support if you were charged.'
                            });
                        }
                    },
                    onCancel: () => {
                        setPaymentResult({
                            status: 'error',
                            message: 'Payment was cancelled. You can try again.'
                        });
                    },
                    onError: (error) => {
                        console.error('Paystack checkout error:', error);
                        setPaymentResult({
                            status: 'error',
                            message: 'Unable to open Paystack checkout. Please try again.'
                        });
                    }
                });
            } else {
                setPaymentResult({
                    status: 'error',
                    message: data.message || 'Unable to initialize Paystack checkout'
                });
                toast.error(data.message || 'Unable to initialize Paystack checkout');
            }
        } catch (error) {
            console.error('Payment error:', error);
            const message = paymentMethod === 'payhero' ? error.message : 'Failed to connect to payment server';
            setPaymentResult({
                status: 'error',
                message
            });
            toast.error(message);
        } finally {
            setIsProcessing(false);
        }
    };

    return (
        <div className="container mt-20 md:mt-19 mx-auto p-4 max-w-4xl">
            <h1 className="text-3xl font-bold mb-6">Checkout <span className="text-orange-500">page</span></h1>
            
            {isLoading ? (
                <div className="text-center py-20">
                    <p className="text-xl text-gray-500">Loading cart...</p>
                </div>
            ) : cartItems.length === 0 ? (
                <div className="text-center py-20">
                    <p className="text-xl text-gray-500">Your cart is empty.</p>
                    <p className="text-gray-400 mt-2">Add some digital products to your cart to get started.</p>
                </div>
            ) : (
                <>
                    <div className="mb-6">
                        <h2 className="text-2xl mb-4">Cart Items</h2>
                        {cartItems.map((item) => (
                            <div key={item.id || item._id} className="md:flex md:justify-between md:w-full flex flex-col gap-4 p-4 items-center border-b py-4">
                                <div className="flex gap-4 md:gap-10 items-center">
                                    <img src={item.image} alt={item.name} loading="lazy" className="w-20 h-20 object-cover rounded" />
                                    <div>
                                        <p className="font-semibold">{item.name}</p>
                                        <p className="text-gray-600">Price: {currency}{item.price.toFixed(2)}</p>
                                        <p className="text-gray-600">Quantity: {item.quantity}</p>
                                        <p className="font-semibold text-orange-500">
                                            Subtotal: {currency}{(item.price * item.quantity).toFixed(2)}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => removeFromCart(item.id || item._id)}
                                    className="bg-red-500 text-white px-4 py-2 rounded hover:bg-red-600 transition-colors"
                                >
                                    Remove
                                </button>
                            </div>
                        ))}
                    </div>

                    {/* Order Summary */}
                    <div className="bg-gray-50 rounded-lg p-6 mb-6">
                        <h3 className="text-xl font-semibold mb-4">Order Summary</h3>
                        <div className="space-y-2">
                            <div className="flex justify-between">
                                <span className="text-gray-600">Subtotal</span>
                                <span>{currency}{total.toFixed(2)}</span>
                            </div>
                            <div className="flex justify-between text-lg font-bold border-t pt-2">
                                <span>Total</span>
                                <span className="text-orange-500">{currency}{total.toFixed(2)}</span>
                            </div>
                        </div>
                        <p className="text-sm text-gray-500 mt-2">Digital products - no delivery fee</p>
                    </div>

                    <div className="flex justify-center mt-4">
                        <button 
                            onClick={handlePlaceOrderClick}
                            className="bg-orange-500 text-white px-8 py-3 rounded-lg hover:bg-orange-600 transition-colors text-lg font-semibold"
                        >
                            Continue to payment
                        </button>
                    </div>
                </>
            )}

            <CheckoutModal
                onOpen={showPlaceOrderModal}
                onClose={() => setShowPlaceOrderModal(false)}
                paymentResult={paymentResult}
                formData={formData}
                handleInputChange={handleInputChange}
                currency={currency}
                total={total}
                paymentMethod={paymentMethod}
                setPaymentMethod={setPaymentMethod}
                isProcessing={isProcessing}
                handlePlaceOrder={handlePlaceOrder}
            />
        </div>
    );
};

export default CheckoutPage;
