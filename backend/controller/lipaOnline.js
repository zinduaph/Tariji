import axios from 'axios'
import lipaNaMpesaModel from '../model/lipaNaMpesa.js'
import orderModel from '../model/order.js'
import productModel from '../model/product.js'
import { getNgrokUrl } from '../utils/ngrok-config.js';
import { sendEmail } from '../config/nodemailer.js';
import { addProductDownloadLink } from '../utils/digitalDownloads.js';
import crypto from 'crypto';


// Get M-Pesa Access Token
const getAccessToken = async () => {
    const consumerKey = process.env.SAFARICOM_CONSUMER_KEY;
    const consumerSecret = process.env.SAFARICOM_CONSUMER_SECRET;
    const auth = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
    
    try {
        const response = await axios.get(
            'https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials',
            {
                headers: {
                    'Authorization': `Basic ${auth}`
                }
            }
        );
        return response.data.access_token;
    } catch (error) {
        console.error('Access Token Error:', error.response?.data || error.message);
        throw new Error('Failed to get M-Pesa access token');
    }
};

// Format phone number to M-Pesa format (254XXXXXXXXX)
const formatPhoneNumber = (phone) => {
    let formatted = phone.replace(/[\s\-+]/g, '');
    if (formatted.startsWith('0')) {
        formatted = '254' + formatted.substring(1);
    }
    if (!formatted.startsWith('254')) {
        formatted = '254' + formatted;
    }
    return formatted;
};

// Generate M-Pesa password
const generatePassword = (shortCode, passkey, timestamp) => {
    return Buffer.from(shortCode + passkey + timestamp).toString('base64');
};

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
}[character]));

const fulfillCartPayment = async (paymentRecord, paymentProvider, transactionReference, receipt, providerTransactionId) => {
    if (paymentRecord.paymentStatus === 'completed') return;

    const claimedPayment = await lipaNaMpesaModel.findOneAndUpdate(
        {
            _id: paymentRecord._id,
            paymentStatus: { $ne: 'completed' },
            $or: [{ fulfillmentStatus: 'pending' }, { fulfillmentStatus: { $exists: false } }]
        },
        { $set: { fulfillmentStatus: 'processing' } },
        { new: true }
    );
    if (!claimedPayment) return;

    try {
        const cartItems = claimedPayment.cartItems || [];
        const products = await productModel.find({
            _id: { $in: cartItems.map(item => item.productId) }
        }).select('+meetLink');
        const productById = new Map(products.map(product => [product._id.toString(), product]));
        const sellerId = products.find(product => product._id.toString() === cartItems[0]?.productId)?.userId || null;
        let order = await orderModel.findOne({ paymentRecordId: claimedPayment._id.toString() });

        if (!order) {
            order = await orderModel.create({
                paymentRecordId: claimedPayment._id.toString(),
                items: cartItems.map(item => ({
                    productId: item.productId,
                    productName: item.productName,
                    quantity: item.quantity,
                    price: item.price
                })),
                amount: claimedPayment.amount,
                address: {
                    fullName: claimedPayment.fullName,
                    email: claimedPayment.email,
                    phone: claimedPayment.phone
                },
                status: 'order placed',
                paymentMethod: paymentProvider,
                payment: true,
                deliveryStatus: 'processing',
                buyerEmail: claimedPayment.email,
                sellerId
            });

            for (const item of cartItems) {
                const product = productById.get(item.productId);
                if (product) addProductDownloadLink(order, product);
            }
            await order.save();
        }

        const downloadLinksByProductId = new Map(
            order.downloadLinks.map(link => [link.productId, link])
        );
        const downloadLinksHtml = cartItems.map(item => {
            const product = productById.get(String(item.productId));
            const productName = escapeHtml(product?.name || item.productName);
            if (product?.productType === 'online_class') {
                return product.meetLink
                    ? `<div style="margin: 10px 0; padding: 15px; background: #f5f5f5; border-radius: 8px;"><strong>${productName}</strong><br/><span>Your online class is ready:</span> <a href="${escapeHtml(product.meetLink)}" style="color: #e67e22; font-weight: bold;">Join on Google Meet</a></div>`
                    : `<div style="margin: 10px 0; padding: 15px; background: #f5f5f5; border-radius: 8px;"><strong>${productName}</strong><br/><span>Contact support for your class link.</span></div>`;
            }

            const link = downloadLinksByProductId.get(item.productId);
            return link
                ? `<div style="margin: 10px 0; padding: 15px; background: #f5f5f5; border-radius: 8px;"><strong>${productName}</strong><br/><a href="${link.downloadUrl}" style="color: #e67e22; font-weight: bold;">Click here to download your product</a><br/>Link expires: ${link.expiresAt.toLocaleDateString('en-US')}</div>`
                : `<div style="margin: 10px 0; padding: 15px; background: #f5f5f5; border-radius: 8px;"><strong>${productName}</strong><br/><span style="color: #666;">Download link not available</span></div>`;
        }).join('');

        await sendEmail(
            claimedPayment.email,
            'Payment Confirmation - Your Purchase Details',
            `Dear ${claimedPayment.fullName},\n\nYour payment of KES ${claimedPayment.amount} has been received.\n\nThank you for shopping with Tariji!`,
            `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;"><h2 style="color: #e67e22;">Payment Confirmed!</h2><p>Dear ${claimedPayment.fullName},</p><p>Your ${paymentProvider} payment of <strong>KES ${claimedPayment.amount}</strong> has been received.</p><h3>Your Products:</h3>${downloadLinksHtml}<p>Order ID: ${order._id}</p><p>${paymentProvider} reference: ${transactionReference}</p>${receipt ? `<p>M-Pesa receipt: ${receipt}</p>` : ''}<p>Thank you for shopping with Tariji!</p></div>`
        );

        if (paymentProvider === 'paystack') {
            claimedPayment.transactionId = transactionReference;
            claimedPayment.paystackTransactionId = providerTransactionId;
        }
        if (paymentProvider === 'payhero') claimedPayment.mpesaReceipt = receipt;
        claimedPayment.paymentStatus = 'completed';
        claimedPayment.fulfillmentStatus = 'completed';
        await claimedPayment.save();
    } catch (error) {
        await lipaNaMpesaModel.updateOne(
            { _id: claimedPayment._id, fulfillmentStatus: 'processing' },
            { $set: { fulfillmentStatus: 'pending' } }
        );
        throw error;
    }
};

export const initializePaystackCheckout = async (req, res) => {
    const { fullName, email, address, phone, cartItems } = req.body;
    try {
        if (!fullName || !email || !Array.isArray(cartItems) || cartItems.length === 0) {
            return res.status(400).json({ success: false, message: 'Please provide customer and cart details' });
        }
        if (!process.env.PAYSTACK_SECRET_KEY) {
            return res.status(500).json({ success: false, message: 'Paystack is not configured on the server' });
        }

        if (cartItems.some(item => !item || typeof item !== 'object')) {
            return res.status(400).json({ success: false, message: 'Invalid cart details' });
        }
        const requestedItems = cartItems.map(item => ({
            productId: String(item.productId || ''),
            quantity: Number(item.quantity)
        }));
        if (requestedItems.some(item => !/^[a-f\d]{24}$/i.test(item.productId) ||
            !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99)) {
            return res.status(400).json({ success: false, message: 'Invalid product or quantity' });
        }

        const products = await productModel.find({
            _id: { $in: requestedItems.map(item => item.productId) }
        });
        const productById = new Map(products.map(product => [product._id.toString(), product]));
        if (products.length !== new Set(requestedItems.map(item => item.productId)).size) {
            return res.status(400).json({ success: false, message: 'One or more products are unavailable' });
        }

        const trustedCartItems = requestedItems.map(item => {
            const product = productById.get(item.productId);
            return {
                productId: product._id.toString(),
                productName: product.name,
                quantity: item.quantity,
                price: product.price,
                image: product.image?.[0]
            };
        });
        const amount = trustedCartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
        if (!Number.isFinite(amount) || amount <= 0) {
            return res.status(400).json({ success: false, message: 'Invalid order total' });
        }
        const productName = trustedCartItems.map(item => item.productName).join(', ');

        const paymentRecord = await lipaNaMpesaModel.create({
            productName,
            fullName,
            email,
            phone: phone || 'N/A',
            amount: Number(amount),
            paymentProvider: 'paystack',
            paymentStatus: 'pending',
            cartItems: trustedCartItems
        });
        const reference = `ORDER-${paymentRecord._id}-${Date.now()}`;
        paymentRecord.paystackReference = reference;
        await paymentRecord.save();

        const response = await axios.post('https://api.paystack.co/transaction/initialize', {
            email,
            amount: Math.round(Number(amount) * 100),
            currency: 'KES',
            reference,
            callback_url: `${process.env.CLIENT_URL || 'http://localhost:5173'}/checkout?reference=${reference}`,
            metadata: { paymentId: paymentRecord._id.toString(), productName }
        }, {
            headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` }
        });

        return res.json({
            success: true,
            paymentId: paymentRecord._id,
            reference,
            authorizationUrl: response.data.data.authorization_url,
            accessCode: response.data.data.access_code
        });
    } catch (error) {
        console.error('Paystack cart initialization error:', error.response?.data || error.message);
        return res.status(500).json({ success: false, message: 'Unable to initialize Paystack checkout' });
    }
};

const confirmPaystackCartPayment = async (reference) => {
    const paymentRecord = await lipaNaMpesaModel.findOne({ paystackReference: reference });
    if (!paymentRecord) throw new Error('Payment record not found');

    const response = await axios.get(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
        headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` }
    });
    const transaction = response.data.data;
    if (transaction.status !== 'success' || transaction.currency !== 'KES' || transaction.amount !== Math.round(paymentRecord.amount * 100)) {
        return paymentRecord;
    }
    await fulfillCartPayment(paymentRecord, 'paystack', transaction.reference, '', String(transaction.id));
    return lipaNaMpesaModel.findById(paymentRecord._id);
};

const normalizePayHeroPhone = (phone) => {
    let normalized = String(phone || '').replace(/\D/g, '');
    if (normalized.startsWith('254')) normalized = `0${normalized.slice(3)}`;
    if (/^[17]\d{8}$/.test(normalized)) normalized = `0${normalized}`;
    if (!/^0[17]\d{8}$/.test(normalized)) {
        throw new Error('Enter a valid Kenyan mobile number for M-Pesa');
    }
    return normalized;
};

const getPayHeroAuthHeader = () => {
    const basicAuthToken = process.env.PAYHERO_BASIC_AUTH_TOKEN?.trim();
    if (basicAuthToken) {
        return basicAuthToken.startsWith('Basic ') ? basicAuthToken : `Basic ${basicAuthToken}`;
    }

    const { PAYHERO_API_USERNAME, PAYHERO_API_PASSWORD } = process.env;
    if (!PAYHERO_API_USERNAME || !PAYHERO_API_PASSWORD) {
        throw new Error('Configure PAYHERO_BASIC_AUTH_TOKEN or PayHero API username and password on the server');
    }
    return `Basic ${Buffer.from(`${PAYHERO_API_USERNAME}:${PAYHERO_API_PASSWORD}`).toString('base64')}`;
};

const getPayHeroStatus = async (reference) => {
    const response = await axios.get(
        `https://backend.payhero.co.ke/api/v2/transaction-status?reference=${encodeURIComponent(reference)}`,
        { headers: { Authorization: getPayHeroAuthHeader() }, timeout: 15000 }
    );
    return response.data;
};

const confirmPayHeroPayment = async (paymentRecord) => {
    if (paymentRecord.paymentStatus === 'completed' || !paymentRecord.payheroReference) return paymentRecord;

    const transaction = await getPayHeroStatus(paymentRecord.payheroReference);
    const status = String(transaction.status || '').toUpperCase();
    if (['FAILED', 'CANCELLED', 'CANCELED'].includes(status)) {
        paymentRecord.paymentStatus = 'failed';
        await paymentRecord.save();
        return paymentRecord;
    }
    if (!['SUCCESS', 'COMPLETED', 'PAID'].includes(status)) return paymentRecord;

    const amount = transaction.amount ?? transaction.Amount;
    if (amount !== undefined && Number(amount) !== paymentRecord.amount) {
        throw new Error('PayHero payment amount does not match the order');
    }

    const receipt = String(transaction.provider_reference || transaction.third_party_reference || '');
    await fulfillCartPayment(paymentRecord, 'payhero', paymentRecord.payheroReference, receipt);
    return lipaNaMpesaModel.findById(paymentRecord._id);
};

export const initializePayHeroCheckout = async (req, res) => {
    let paymentRecord;
    try {
        const { fullName, email, phone, cartItems } = req.body;
        if (!fullName || !email || !Array.isArray(cartItems) || cartItems.length === 0) {
            return res.status(400).json({ success: false, message: 'Please provide customer and product details' });
        }

        const channelId = Number(process.env.PAYHERO_CHANNEL_ID);
        if (!Number.isInteger(channelId) || channelId <= 0) {
            return res.status(500).json({ success: false, message: 'PayHero channel is not configured on the server' });
        }
        let normalizedPhone;
        try {
            normalizedPhone = normalizePayHeroPhone(phone);
        } catch (error) {
            return res.status(400).json({ success: false, message: error.message });
        }
        const authorization = getPayHeroAuthHeader();
        const callbackBaseUrl = process.env.BACKEND_URL;
        if (!callbackBaseUrl) {
            return res.status(500).json({ success: false, message: 'BACKEND_URL must be configured for PayHero callbacks' });
        }

        if (cartItems.some(item => !item || typeof item !== 'object')) {
            return res.status(400).json({ success: false, message: 'Invalid cart details' });
        }
        const requestedItems = cartItems.map(item => ({
            productId: String(item.productId || ''),
            quantity: Number(item.quantity)
        }));
        if (requestedItems.some(item => !/^[a-f\d]{24}$/i.test(item.productId) ||
            !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99)) {
            return res.status(400).json({ success: false, message: 'Invalid product or quantity' });
        }

        const products = await productModel.find({
            _id: { $in: requestedItems.map(item => item.productId) }
        });
        const productById = new Map(products.map(product => [product._id.toString(), product]));
        if (products.length !== new Set(requestedItems.map(item => item.productId)).size) {
            return res.status(400).json({ success: false, message: 'One or more products are unavailable' });
        }

        const trustedCartItems = requestedItems.map(item => {
            const product = productById.get(item.productId);
            return {
                productId: product._id.toString(),
                productName: product.name,
                quantity: item.quantity,
                price: product.price,
                image: product.image?.[0]
            };
        });
        const amount = trustedCartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
        if (!Number.isFinite(amount) || amount <= 0) {
            return res.status(400).json({ success: false, message: 'Invalid order total' });
        }

        paymentRecord = await lipaNaMpesaModel.create({
            productName: trustedCartItems.map(item => item.productName).join(', '),
            fullName,
            email,
            phone: normalizedPhone,
            amount,
            paymentProvider: 'payhero',
            paymentStatus: 'pending',
            cartItems: trustedCartItems
        });
        const externalReference = `TARIJI-${paymentRecord._id}`;
        paymentRecord.payheroExternalReference = externalReference;
        await paymentRecord.save();

        const response = await axios.post('https://backend.payhero.co.ke/api/v2/payments', {
            amount,
            phone_number: normalizedPhone,
            channel_id: channelId,
            provider: 'm-pesa',
            external_reference: externalReference,
            customer_name: fullName,
            callback_url: `${callbackBaseUrl.replace(/\/+$/, '')}/api/payment/payhero/callback`
        }, {
            headers: {
                Authorization: authorization,
                'Content-Type': 'application/json'
            },
            timeout: 20000
        });

        if (response.data?.success === false || !response.data?.reference) {
            throw new Error(response.data?.message || 'PayHero did not return a payment reference');
        }
        paymentRecord.payheroReference = String(response.data.reference);
        paymentRecord.transactionId = String(response.data.CheckoutRequestID ?? response.data.checkout_request_id ?? '');
        await paymentRecord.save();

        return res.json({
            success: true,
            paymentId: paymentRecord._id,
            message: 'Payment prompt sent. Complete it on your phone.'
        });
    } catch (error) {
        if (paymentRecord?._id && paymentRecord.paymentStatus === 'pending') {
            paymentRecord.paymentStatus = 'failed';
            await paymentRecord.save();
        }
        console.error('PayHero initialization error:', error.response?.data || error.message);
        return res.status(500).json({ success: false, message: 'Unable to initialize PayHero payment' });
    }
};

export const verifyPayHeroCheckout = async (req, res) => {
    try {
        if (!/^[a-f\d]{24}$/i.test(req.params.paymentId)) {
            return res.status(400).json({ success: false, message: 'Invalid payment ID' });
        }
        const paymentRecord = await lipaNaMpesaModel.findOne({
            _id: req.params.paymentId,
            paymentProvider: 'payhero'
        });
        if (!paymentRecord) return res.status(404).json({ success: false, message: 'Payment not found' });

        const payment = await confirmPayHeroPayment(paymentRecord);
        return res.json({
            success: true,
            paymentStatus: payment.paymentStatus,
            mpesaReceipt: payment.mpesaReceipt
        });
    } catch (error) {
        console.error('PayHero verification error:', error.response?.data || error.message);
        return res.status(502).json({ success: false, message: 'Unable to verify PayHero payment' });
    }
};

export const payHeroCallback = async (req, res) => {
    try {
        const callbackResponse = req.body?.response || req.body;
        const externalReference = callbackResponse?.ExternalReference || callbackResponse?.external_reference;
        if (!externalReference) return res.status(400).json({ success: false, message: 'Missing payment reference' });

        const paymentRecord = await lipaNaMpesaModel.findOne({
            payheroExternalReference: String(externalReference),
            paymentProvider: 'payhero'
        });
        if (!paymentRecord) return res.status(404).json({ success: false, message: 'Payment not found' });

        await confirmPayHeroPayment(paymentRecord);
        return res.sendStatus(200);
    } catch (error) {
        console.error('PayHero callback error:', error.response?.data || error.message);
        return res.sendStatus(500);
    }
};

export const verifyPaystackCheckout = async (req, res) => {
    try {
        const payment = await confirmPaystackCartPayment(req.params.reference);
        return res.json({ success: true, paymentStatus: payment.paymentStatus });
    } catch (error) {
        console.error('Paystack cart verification error:', error.response?.data || error.message);
        return res.status(502).json({ success: false, message: 'Unable to verify Paystack payment' });
    }
};

export const paystackCartWebhook = async (req, res) => {
    const signature = req.headers['x-paystack-signature'];
    const expectedSignature = crypto.createHmac('sha512', process.env.PAYSTACK_SECRET_KEY)
        .update(req.rawBody || JSON.stringify(req.body)).digest('hex');
    if (!signature || signature !== expectedSignature) return res.sendStatus(401);

    try {
        if (req.body.event === 'charge.success') {
            await confirmPaystackCartPayment(req.body.data.reference);
        }
        return res.sendStatus(200);
    } catch (error) {
        console.error('Paystack cart webhook error:', error);
        return res.sendStatus(500);
    }
};

// Main payment endpoint - no auth required
export const lipaOnline = async (req, res) => {
    return res.status(410).json({
        success: false,
        message: 'M-Pesa checkout is disabled. Use the Paystack checkout endpoint.'
    });

    const { fullName, email, address, phone, amount, productName, cartItems } = req.body
    
    try {
        // Validate required fields
        if (!fullName || !email || !address  || !amount || !productName) {
            return res.status(400).json({ 
                success: false, 
                message: 'Please fill in all required fields' 
            });
        }

        // Validate amount
        if (isNaN(amount) || amount <= 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'Invalid amount' 
            });
        }

        // Format phone number
        const formattedPhone = formatPhoneNumber(phone);

        // Create payment record with cart items
        console.log('Received cartItems:', JSON.stringify(cartItems, null, 2));
        const paymentRecord = await lipaNaMpesaModel.create({
            productName,
            fullName,
            email,
            phone: formattedPhone,
            amount: Number(amount),
            paymentStatus: 'pending',
            cartItems: cartItems || []
        });
        console.log('Payment record created with cartItems:', paymentRecord.cartItems);

        // Get M-Pesa access token
        const accessToken = await getAccessToken();

        // Prepare STK Push
        const timestamp = new Date().toISOString().replace(/[^0-9]/g, '').slice(0, -3);
        const shortCode = process.env.BUSINESS_SHORT_CODE;
        const passkey = process.env.PASS_KEY;
        const password = generatePassword(shortCode, passkey, timestamp);

        // building the callback URL using ngrok for local testing
       /*  const ngorkUrl = getNgrokUrl();
         if (ngorkUrl) {
            console.log('Using ngrok URL for callback:', ngorkUrl);
         }*/
         const callbackPath = '/api/payment/lipa-online/callback';
         const callbackURL = `${'https://anya-nonstable-jared.ngrok-free.dev'}${callbackPath}`;

        const stkPushRequest = {
            BusinessShortCode: shortCode,
            Password: password,
            Timestamp: timestamp,
            TransactionType: "CustomerPayBillOnline",
            Amount: Math.round(amount), // Round to nearest integer
            PartyA: formattedPhone,
            PartyB: shortCode,
            PhoneNumber: formattedPhone,
            CallBackURL: callbackURL,
            AccountReference: `TARIJI-${paymentRecord._id}`,
            TransactionDesc: `Payment for ${productName}`
        };

        console.log('STK Push Request:', JSON.stringify(stkPushRequest, null, 2));

        // Send STK Push to M-Pesa
        const response = await axios.post(
            'https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest',
            stkPushRequest,
            {
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                }
            }
        );

        console.log('STK Push Response:', JSON.stringify(response.data, null, 2));

        if (response.data.ResponseCode === "0") {
            // Update payment record with transaction ID
            paymentRecord.transactionId = response.data.CheckoutRequestID;
            await paymentRecord.save();

            return res.json({
                success: true,
                message: 'Please check your phone and enter your M-Pesa PIN',
                paymentId: paymentRecord._id,
                checkoutRequestId: response.data.CheckoutRequestID
            });
        } else {
            // Payment initiation failed
            paymentRecord.paymentStatus = 'failed';
            await paymentRecord.save();

            return res.status(400).json({
                success: false,
                message: 'Failed to initiate payment. Please try again.'
            });
        }

    } catch (error) {
        console.error('Payment Error:', error.response?.data || error.message);
        res.status(500).json({ 
            success: false, 
            message: 'Payment processing failed. Please try again.' 
        });
    }
};

// M-Pesa Callback Handler
export const lipaOnlineCallback = async (req, res) => {
    try {
        const callbackData = req.body;
        
        console.log('Payment Callback:', JSON.stringify(callbackData, null, 2));

        const resultCode = callbackData.Body?.stkCallback?.ResultCode;
        const checkoutRequestId = callbackData.Body?.stkCallback?.CheckoutRequestID;

        // Find the payment record
        const paymentRecord = await lipaNaMpesaModel.findOne({ 
            transactionId: checkoutRequestId 
        });

        if (!paymentRecord) {
            console.error('Payment record not found for:', checkoutRequestId);
            return res.status(200).json({ success: true });
        }

        if (resultCode === 0) {
            // Payment successful
            const callbackMetadata = callbackData.Body?.stkCallback?.CallbackMetadata?.Item || [];
            
            const mpesaReceipt = callbackMetadata.find(
                item => item.Name === 'MpesaReceiptNumber'
            )?.Value;

            const transactionDate = callbackMetadata.find(
                item => item.Name === 'TransactionDate'
            )?.Value;

            const amountPaid = callbackMetadata.find(
                item => item.Name === 'Amount'
            )?.Value;

            // Update payment record
            paymentRecord.mpesaReceipt = mpesaReceipt;
            paymentRecord.paymentStatus = 'completed';
            await paymentRecord.save();

            // Get cart items from payment record
            const cartItems = paymentRecord.cartItems || [];
            console.log('Retrieved cartItems from DB:', JSON.stringify(cartItems, null, 2));
            
            // Get sellerId from the first product (all items should have the same seller)
            let sellerId = null;
            if (cartItems.length > 0 && cartItems[0].productId) {
                try {
                    const product = await productModel.findById(cartItems[0].productId);
                    if (product) {
                        sellerId = product.userId;
                        console.log('Found sellerId:', sellerId);
                    }
                } catch (error) {
                    console.error('Error fetching product for sellerId:', error);
                }
            }
            
            // Create order for the purchased products
            const order = await orderModel.create({
                items: cartItems.map(item => ({
                    productId: item.productId,
                    productName: item.productName,
                    quantity: item.quantity,
                    price: item.price
                })),
                amount: Number(amountPaid) || paymentRecord.amount,
                address: {
                    fullName: paymentRecord.fullName,
                    email: paymentRecord.email,
                    phone: paymentRecord.phone
                },
                status: 'order placed',
                paymentMethod: 'mpesa',
                payment: true,
                deliveryStatus: 'processing',
                buyerEmail: paymentRecord.email,
                sellerId: sellerId
            });

            console.log(`✅ Order created: ${order._id} for payment: ${mpesaReceipt}`);
            console.log(`✅ Payment completed for ${paymentRecord.fullName} - KES ${amountPaid}`);
            console.log(`📦 Order contains ${cartItems.length} item(s): ${cartItems.map(i => i.productName).join(', ')}`);

            // Fetch download URLs for all purchased products
            let downloadLinksHtml = '';
            for (const item of cartItems) {
                try {
                    const product = await productModel.findById(item.productId);
                    const downloadLink = product ? addProductDownloadLink(order, product) : null;
                    if (downloadLink) {
                        downloadLinksHtml += `
                        <div style="margin: 10px 0; padding: 15px; background: #f5f5f5; border-radius: 8px;">
                            <strong>${item.productName}</strong><br/>
                            <a href="${downloadLink.downloadUrl}" style="color: #e67e22; font-weight: bold;">
                                Click here to download your product
                            </a><br/>
                            Link expires: ${downloadLink.expiresAt.toLocaleDateString('en-US')}
                        </div>`;
                    } else {
                        downloadLinksHtml += `
                        <div style="margin: 10px 0; padding: 15px; background: #f5f5f5; border-radius: 8px;">
                            <strong>${item.productName}</strong><br/>
                            <span style="color: #666;">Download link not available</span>
                        </div>`;
                    }
                } catch (error) {
                    console.error('Error fetching product for download URL:', error);
                }
            }
            await order.save();
            
            const emailHtml = `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                <h2 style="color: #e67e22;">Payment Confirmed!</h2>
                <p>Dear ${paymentRecord.fullName},</p>
                <p>Thank you for your purchase! Your payment of <strong>KES ${amountPaid}</strong> has been received.</p>
                
                <h3>Your Products:</h3>
                ${downloadLinksHtml}
                
                <p style="margin-top: 20px;">Order ID: ${order._id}</p>
                <p>M-Pesa Receipt: ${mpesaReceipt}</p>
                
                <p>Thank you for shopping with Tariji!</p>
            </div>
            `;
            
            await sendEmail(
                paymentRecord.email,
                'Payment Confirmation - Your Download Links',
                `Dear ${paymentRecord.fullName},

Your payment of KES ${amountPaid} has been received.

Your download links:
${cartItems.map(item => `- ${item.productName}: Check your email for the download link`).join('\n')}

Thank you for shopping with Tariji!`,
                emailHtml
            );
            
            console.log('Confirmation email sent to:', paymentRecord.email);
              
        } else {
            // Payment failed or cancelled
            paymentRecord.paymentStatus = 'failed';
            await paymentRecord.save();

            console.log(`❌ Payment failed/cancelled for ${paymentRecord._id}: ${callbackData.Body?.stkCallback?.ResultDesc}`);
        }

        // Always return 200 to M-Pesa
        res.status(200).json({ success: true });

    } catch (error) {
        console.error('Callback Error:', error);
        res.status(200).json({ success: true });
    }
};

// Check payment status
export const checkPaymentStatus = async (req, res) => {
    const { paymentId } = req.params;
    
    try {
        const payment = await lipaNaMpesaModel.findById(paymentId);
        
        if (!payment) {
            return res.status(404).json({ 
                success: false, 
                message: 'Payment not found' 
            });
        }

        return res.json({
            success: true,
            paymentStatus: payment.paymentStatus,
            mpesaReceipt: payment.mpesaReceipt,
            amount: payment.amount,
            productName: payment.productName
        });

    } catch (error) {
        console.error('Status Check Error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Error checking payment status' 
        });
    }
};
