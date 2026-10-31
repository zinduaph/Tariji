import mongoose from "mongoose"
const ticketTypeSchema = new mongoose.Schema({
    eventId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Event',
        required: true
    },

    name: {
        type: String,
        required: true
    },

    price: {
        type: Number,
        required: true
    },

    quantity: {
        type: Number,
        required: true
    },

    sold: {
        type: Number,
        default: 0
    }
})
const TicketTypeModel = mongoose.model('TicketType', ticketTypeSchema, 'tickets')
export default TicketTypeModel;