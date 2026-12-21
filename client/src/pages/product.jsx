import { useParams } from 'react-router-dom';
import { useState, useEffect, useContext } from 'react';
import { PlusCircle, X, Loader2, CheckCircle, AlertCircle } from 'lucide-react';
import { shopContext } from '../context/shopContext';
import toast from 'react-hot-toast';
import PaystackPop from '@paystack/inline-js';

// Modal component moved outside to prevent re-creation on parent re-render
const Modal = ({ isOpen, onClose, title, children }) => {
    if (!isOpen) return null;

    return (
        <div 
            className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4"
            onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
            <div className="bg-white rounded-lg p-6 w-full max-w-md shadow-lg">
                <div className="flex justify-between items-center mb-4">
                    <h2 className="text-xl font-bold">{title}</h2>
                    <button onClick={onClose} className="text-gray-500 hover:text-gray-700">
                        <X size={24} />
                    </button>
                </div>
                {children}
            </div>
        </div>
    );
};

const Product = () => {
    const { productId } = useParams();
    const [product, setProduct] = useState(null);
    const [loading, setLoading] = useState(true);
    const [image, setImage] = useState('');
    
    const { addtocart, currency, backendUrl } = useContext(shopContext);
    // Modal states
    const [showBuyModal, setShowBuyModal] = useState(false);
    const [formData, setFormData] = useState({ 
        name: '', 
        email: '', 
        phone: '' 
    });
    const [isProcessing, setIsProcessing] = useState(false);
    const [paymentResult, setPaymentResult] = useState(null);
    const [paymentMethod, setPaymentMethod] = useState('paystack');

    useEffect(() => {
        if (!productId) {
            setLoading(false);
            return;
        }

        const controller = new AbortController();
        const fetchProduct = async () => {
            setLoading(true);
            try {
                const response = await fetch(`${backendUrl}/api/product/${productId}`, {
                    signal: controller.signal
                });
                const data = await response.json();

                if (!response.ok || !data.success) {
                    setProduct(null);
                    return;
                }

                setProduct(data.product);
                setImage(Array.isArray(data.product.image) ? data.product.image[0] : data.product.image);
            } catch (error) {
                if (error.name !== 'AbortError') {
                    console.error('Error fetching product:', error);
                    toast.error('Failed to load product');
                    setProduct(null);
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        };

        fetchProduct();

        return () => controller.abort();
    }, [productId, backendUrl]);

    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleBuyClick = () => {
        setFormData({ name: '', email: '', phone: '' });
        setPaymentResult(null);
        setPaymentMethod('paystack');
        setShowBuyModal(true);
    };

    // Start the selected payment method on the backend.
    const handlePayment = async () => {
        // Validate form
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
            // Format the single product as cartItems array
            // Handle image as array or string
            const imageValue = Array.isArray(product.image) ? product.image[0] : product.image;
            const cartItemsData = [{
                productId: product._id,
                productName: product.name,
                quantity: 1,
                price: product.price,
                image: imageValue
            }];
            
            const response = await fetch(
                `${backendUrl}/api/payment/${paymentMethod}`,
                { 
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        fullName: formData.name,
                        email: formData.email,
                        address: 'Digital Product - No Delivery',
                        phone: formData.phone,
                        amount: product.price,
                        productName: product.name,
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
                        `${backendUrl}/api/payment/payhero/status/${encodeURIComponent(data.paymentId)}`
                    );
                    const statusData = await statusResponse.json();
                    if (!statusResponse.ok || !statusData.success) {
                        throw new Error(statusData.message || 'Unable to check PayHero payment status');
                    }
                    if (statusData.paymentStatus === 'completed') {
                        setPaymentResult({
                            status: 'success',
                            message: 'Payment successful! Your product will be delivered to your email.',
                            mpesaReceipt: statusData.mpesaReceipt
                        });
                        toast.success('Payment received! Check your email for your product.');
                        return;
                    }
                    if (statusData.paymentStatus === 'failed') {
                        setPaymentResult({ status: 'error', message: 'Payment failed or was cancelled. You can try again.' });
                        return;
                    }
                }
                setPaymentResult({
                    status: 'pending',
                    message: 'Still waiting for PayHero to confirm your payment. Your product will be delivered after confirmation.'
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
                            const verification = await fetch(
                                `${backendUrl}/api/payment/paystack/verify/${encodeURIComponent(transaction.reference || data.reference)}`
                            );
                            const result = await verification.json();

                            if (result.success && result.paymentStatus === 'completed') {
                                setPaymentResult({
                                    status: 'success',
                                    message: 'Payment successful! Your product will be delivered to your email.'
                                });
                                toast.success('Payment received! Check your email for your product.');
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



    if (loading) return <div className="text-center mt-20">Loading...</div>;
    if (!product) return <div className="text-center mt-20">Product not found</div>;
    const isOnlineClass = product.productType === 'online_class';
    
    return (
        <>
            <div className='mt-20'>
                <div className='flex flex-col md:flex-row gap-4 w-70 md:w-220 mx-auto p-4'>
                    <div className="flex-1">
                        <img src={image} alt={product.name} loading='lazy' className="w-full max-w-md m-auto rounded-lg shadow-lg" />
                    </div>
                    <div className='flex flex-col mt-10 gap-3 flex-1'>
                        <div className='flex gap-6 items-center items-center'>
                            <h1 className='text-2xl md:text-3xl text-orange-500'>{product.name}</h1>
                            <button 
                                onClick={() => {
                                    const productInfo = {
                                        name: product.name,
                                        price: product.price,
                                        image: Array.isArray(product.image) ? product.image[0] : product.image,
                                        description: product.description
                                    };
                                    addtocart(product.id || product._id, productInfo);
                                }} 
                                className="bg-black text-white hover:bg-orange-600 p-2 inline-flex w-45 md:w-50  gap-2 rounded-md mt-4 transition-colors"
                            >
                                Add to cart <PlusCircle className="" />
                            </button>
                        </div>
                        <p className="price text-2xl font-semibold">{currency}{product.price}</p>
                        <p className="description font-medium text-gray-600">{product.description}</p>
                        {isOnlineClass && (
                            <p className="text-sm text-gray-600">
                                Online class. The Google Meet link will be emailed after your payment is confirmed.
                            </p>
                        )}
                        <div className="flex justify-center  mt-4">
                            <button 
                                onClick={handleBuyClick} 
                                className="bg-orange-500 text-white hover:bg-orange-600 px-6 py-3 rounded-md mt-4 transition-colors"
                            >
                                Buy Now
                            </button>
                        </div>
                        <p className="text-sm text-gray-500 mt-4">
                            Digital product. Pay with Paystack or PayHero M-Pesa and receive it by email.
                        </p>
                    </div>
                </div>
            </div>

            <Modal
                isOpen={showBuyModal}
                onClose={() => { setShowBuyModal(false); setPaymentResult(null); }}
                title={isOnlineClass ? "Purchase Online Class" : "Purchase Digital Product"}
            >
                <p className='mb-2 text-lg font-semibold text-orange-600'>{product?.name}</p>
                
                {/* Payment Result Display */}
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
                            <input type="radio" name="productPaymentMethod" value="paystack" checked={paymentMethod === 'paystack'} onChange={() => setPaymentMethod('paystack')} />
                            Paystack
                        </label>
                        <label className="flex items-center gap-2">
                            <input type="radio" name="productPaymentMethod" value="payhero" checked={paymentMethod === 'payhero'} onChange={() => setPaymentMethod('payhero')} />
                            PayHero (M-Pesa)
                        </label>
                    </div>
                </fieldset>

                <div className="mb-4 p-3 bg-orange-50 rounded-md">
                    <p className="text-lg font-semibold">Total: <span className="text-orange-600">{currency}{product?.price}</span></p>
                    <p className="text-sm text-gray-600">Digital product - delivered instantly via email</p>
                </div>

                <div className="flex gap-3">
                    <button
                        onClick={() => { setShowBuyModal(false); setPaymentResult(null); }}
                        className="flex-1 px-4 py-2 bg-gray-300 text-gray-700 rounded-md hover:bg-gray-400"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handlePayment}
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
            </Modal>
        </>
    );
};

export default Product;
