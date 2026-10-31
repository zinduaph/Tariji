import mongoose from "mongoose";

const ticketSchema = new mongoose.Schema({
    eventId: {    type: mongoose.Schema.Types.ObjectId,ref: 'Event',    required: true},
ticketTypeId: {    type: mongoose.Schema.Types.ObjectId,ref: 'TicketType',    required: true },
 buyerName: {    type: String,required: true},
buyerEmail: {    type: String,required: true },
 buyerPhone: {    type: String,required: true    },
ticketCode: {    type: String, required: true,unique: true },
 paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'TicketPayment' },
 ticketIndex: { type: Number },
 qrCode: {  type: String},
status: { type: String, enum: ['valid', 'used', 'cancelled'],default: 'valid'},
checkedIn: {type: Boolean,default: false},
 checkedInAt: {type: Date,default: null }
},{timestamps: true})

ticketSchema.index({ paymentId: 1, ticketIndex: 1 }, { unique: true, sparse: true });
const TicketModel = mongoose.model('Ticket',ticketSchema,'issuedtickets');
export default TicketModel