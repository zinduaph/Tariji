import mongoose from 'mongoose';

const ticketPaymentSchema = new mongoose.Schema({
    eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
    ticketTypeId: { type: mongoose.Schema.Types.ObjectId, ref: 'TicketType', required: true },
    buyerName: { type: String, required: true },
    buyerEmail: { type: String, required: true },
    buyerPhone: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    amount: { type: Number, required: true, min: 0.01 },
    paystackReference: { type: String, required: true, unique: true },
    paystackTransactionId: { type: String },
    paymentStatus: {
        type: String,
        enum: ['pending', 'processing', 'completed', 'paid_unfulfilled'],
        default: 'pending'
    },
    processingAt: { type: Date },
    inventoryReservedAt: { type: Date }
}, { timestamps: true });

const TicketPaymentModel = mongoose.model('TicketPayment', ticketPaymentSchema);
export default TicketPaymentModel;
