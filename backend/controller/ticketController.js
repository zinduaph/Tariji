import axios from 'axios';
import crypto from 'crypto';
import mongoose from 'mongoose';
import EventModel from '../model/eventModel.js';
import TicketModel from '../model/ticketModel.js';
import TicketPaymentModel from '../model/ticketPaymentModel.js';
import TicketTypeModel from '../model/TickettypeModel.js';
import UserModel from '../model/user.js';


export const createEvent = async (req,res) => {
    const {userId} = req.params
    const {title,description,date,startTime,location,capacity,endTime} = req.body

    try {
        if(!title || !description || !date || !startTime || !location || !capacity || !endTime) {
            return res.json({success:false, message:'please fill all input fileds'})
        }

        const user = await UserModel.findById(userId)

        if(!user) {
            return res.json({success:false, message:'user not found please login again'})
        }

        const newEvent = new EventModel({
            userId: user._id,
            title,
            description,
            date,
            startTime,
            endTime,
            location,
            capacity
        })

        await newEvent.save()
        res.json({success:true, message:'event created successfully'})
    } catch (error) {
        res.json({success:false, message:'an error occurred while creating the event'})
    }
}

export const ticketType = async (req,res) => {
    const {eventId} = req.params;
    const {name,price,quantity} = req.body;

    try {
        if(!name || !price || !quantity  ) {
            return res.json({success:false, message:'please fill in the input fileds'})
        }
        const event = await EventModel.findById(eventId)

        if(!event) {
            return res.json({success:false, message:'event not found or created'})
        }

        const newTicketType =  new TicketTypeModel({
            eventId:eventId,
            name:name,
            price:price,
            quantity:quantity
        })
        await newTicketType.save()
        return res.json({success:true, message:'ticket type created successfully'})

    } catch (error) {

         res.json({success:false, message:'an error occurred while creating the ticket type'})
    }

}

export const initializeTicketPayment = async (req, res) => {
    const { ticketTypeId, buyerName, buyerEmail, buyerPhone, quantity } = req.body;
    const ticketQuantity = Number(quantity);

    if (
        !mongoose.isValidObjectId(ticketTypeId) ||
        typeof buyerName !== 'string' ||
        !buyerName.trim() ||
        typeof buyerEmail !== 'string' ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail.trim()) ||
        typeof buyerPhone !== 'string' ||
        !buyerPhone.trim() ||
        !Number.isInteger(ticketQuantity) ||
        ticketQuantity < 1
    ) {
        return res.status(400).json({ success: false, message: 'Please provide valid buyer and ticket details' });
    }
    if (!process.env.PAYSTACK_SECRET_KEY) {
        return res.status(500).json({ success: false, message: 'Paystack is not configured on the server' });
    }

    try {
        const ticketType = await TicketTypeModel.findById(ticketTypeId);
        if (!ticketType) {
            return res.status(404).json({ success: false, message: 'Ticket type not found' });
        }
        if (!Number.isFinite(ticketType.price) || ticketType.price <= 0) {
            return res.status(400).json({ success: false, message: 'This ticket type cannot be purchased' });
        }
        if (ticketType.quantity - ticketType.sold < ticketQuantity) {
            return res.status(409).json({ success: false, message: 'Not enough tickets are available' });
        }

        const event = await EventModel.findById(ticketType.eventId).select('title');
        if (!event) {
            return res.status(404).json({ success: false, message: 'Event not found' });
        }

        const amount = Number((ticketType.price * ticketQuantity).toFixed(2));
        const reference = `TICKET-${crypto.randomUUID()}`;
        const payment = await TicketPaymentModel.create({
            eventId: event._id,
            ticketTypeId: ticketType._id,
            buyerName: buyerName.trim(),
            buyerEmail: buyerEmail.trim().toLowerCase(),
            buyerPhone: buyerPhone.trim(),
            quantity: ticketQuantity,
            amount,
            paystackReference: reference
        });

        const checkout = await axios.post('https://api.paystack.co/transaction/initialize', {
            email: payment.buyerEmail,
            amount: Math.round(amount * 100),
            currency: 'KES',
            reference,
            callback_url: `${process.env.CLIENT_URL || 'http://localhost:5173'}/ticket-payment?reference=${encodeURIComponent(reference)}`,
            metadata: {
                paymentId: payment._id.toString(),
                eventId: event._id.toString(),
                ticketTypeId: ticketType._id.toString(),
                quantity: ticketQuantity
            }
        }, {
            headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` }
        });

        return res.status(201).json({
            success: true,
            paymentId: payment._id,
            reference,
            amount,
            authorizationUrl: checkout.data.data.authorization_url
        });
    } catch (error) {
        console.error('Ticket checkout initialization error:', error.response?.data || error.message);
        return res.status(500).json({ success: false, message: 'Unable to initialize ticket payment' });
    }
};

const confirmTicketPayment = async (reference) => {
    const payment = await TicketPaymentModel.findOne({ paystackReference: reference });
    if (!payment) {
        const error = new Error('Ticket payment not found');
        error.statusCode = 404;
        throw error;
    }
    if (payment.paymentStatus === 'completed') {
        const tickets = await TicketModel.find({ paymentId: payment._id }).sort({ ticketIndex: 1 });
        return { payment, tickets };
    }
    if (!process.env.PAYSTACK_SECRET_KEY) {
        throw new Error('Paystack is not configured on the server');
    }

    const response = await axios.get(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
        { headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` } }
    );
    const transaction = response.data.data;
    if (
        transaction.status !== 'success' ||
        transaction.currency !== 'KES' ||
        transaction.amount !== Math.round(payment.amount * 100)
    ) {
        return { payment, tickets: [] };
    }

    const staleProcessingTime = new Date(Date.now() - 2 * 60 * 1000);
    const claimedPayment = await TicketPaymentModel.findOneAndUpdate(
        {
            _id: payment._id,
            $or: [
                { paymentStatus: 'pending' },
                { paymentStatus: 'processing', processingAt: { $lt: staleProcessingTime } }
            ]
        },
        { $set: { paymentStatus: 'processing', processingAt: new Date() } },
        { new: true }
    );
    if (!claimedPayment) {
        const currentPayment = await TicketPaymentModel.findById(payment._id);
        const tickets = currentPayment?.paymentStatus === 'completed'
            ? await TicketModel.find({ paymentId: payment._id }).sort({ ticketIndex: 1 })
            : [];
        return { payment: currentPayment || payment, tickets };
    }

    try {
        if (!claimedPayment.inventoryReservedAt) {
            const reservedType = await TicketTypeModel.findOneAndUpdate(
                {
                    _id: claimedPayment.ticketTypeId,
                    $expr: {
                        $gte: [
                            { $subtract: ['$quantity', '$sold'] },
                            claimedPayment.quantity
                        ]
                    }
                },
                { $inc: { sold: claimedPayment.quantity } },
                { new: true }
            );
            if (!reservedType) {
                claimedPayment.paymentStatus = 'paid_unfulfilled';
                claimedPayment.paystackTransactionId = String(transaction.id);
                await claimedPayment.save();
                return { payment: claimedPayment, tickets: [] };
            }
            claimedPayment.inventoryReservedAt = new Date();
            claimedPayment.paystackTransactionId = String(transaction.id);
            await claimedPayment.save();
        }

        const existingTickets = await TicketModel.find({ paymentId: claimedPayment._id });
        const existingIndexes = new Set(existingTickets.map(ticket => ticket.ticketIndex));
        const ticketsToCreate = Array.from({ length: claimedPayment.quantity }, (_, ticketIndex) => ticketIndex)
            .filter(ticketIndex => !existingIndexes.has(ticketIndex))
            .map(ticketIndex => ({
                eventId: claimedPayment.eventId,
                ticketTypeId: claimedPayment.ticketTypeId,
                buyerName: claimedPayment.buyerName,
                buyerEmail: claimedPayment.buyerEmail,
                buyerPhone: claimedPayment.buyerPhone,
                paymentId: claimedPayment._id,
                ticketIndex,
                ticketCode: crypto.randomBytes(16).toString('hex')
            }));
        if (ticketsToCreate.length) {
            await TicketModel.insertMany(ticketsToCreate);
        }

        claimedPayment.paymentStatus = 'completed';
        claimedPayment.paystackTransactionId = String(transaction.id);
        await claimedPayment.save();
        const tickets = await TicketModel.find({ paymentId: claimedPayment._id }).sort({ ticketIndex: 1 });
        return { payment: claimedPayment, tickets };
    } catch (error) {
        await TicketPaymentModel.updateOne(
            { _id: claimedPayment._id, paymentStatus: 'processing' },
            { $set: { paymentStatus: 'pending' } }
        );
        throw error;
    }
};

export const verifyTicketPayment = async (req, res) => {
    try {
        const { payment, tickets } = await confirmTicketPayment(req.params.reference);
        return res.json({
            success: true,
            paymentStatus: payment.paymentStatus,
            tickets: payment.paymentStatus === 'completed' ? tickets : undefined,
            message: payment.paymentStatus === 'paid_unfulfilled'
                ? 'Payment was received, but tickets could not be issued. Please contact support.'
                : undefined
        });
    } catch (error) {
        console.error('Ticket payment verification error:', error.response?.data || error.message);
        return res.status(error.statusCode || 502).json({
            success: false,
            message: error.statusCode === 404 ? error.message : 'Unable to verify ticket payment'
        });
    }
};

export const ticketPaystackWebhook = async (req, res) => {
    const signature = req.headers['x-paystack-signature'];
    if (!process.env.PAYSTACK_SECRET_KEY || !signature || !req.rawBody) {
        return res.sendStatus(401);
    }

    const expectedSignature = crypto.createHmac('sha512', process.env.PAYSTACK_SECRET_KEY)
        .update(req.rawBody)
        .digest();
    let receivedSignature;
    try {
        receivedSignature = Buffer.from(signature, 'hex');
    } catch {
        return res.sendStatus(401);
    }
    if (
        receivedSignature.length !== expectedSignature.length ||
        !crypto.timingSafeEqual(receivedSignature, expectedSignature)
    ) {
        return res.sendStatus(401);
    }

    try {
        if (req.body.event === 'charge.success' && req.body.data?.reference) {
            const paymentExists = await TicketPaymentModel.exists({
                paystackReference: req.body.data.reference
            });
            if (paymentExists) {
                await confirmTicketPayment(req.body.data.reference);
            }
        }
        return res.sendStatus(200);
    } catch (error) {
        console.error('Ticket Paystack webhook error:', error.response?.data || error.message);
        return res.sendStatus(500);
    }
};