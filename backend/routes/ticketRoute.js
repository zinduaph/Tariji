import express from 'express';
import {
    initializeTicketPayment,
    ticketPaystackWebhook,
    verifyTicketPayment
} from '../controller/ticketController.js';

const ticketRouter = express.Router();

ticketRouter.post('/paystack', initializeTicketPayment);
ticketRouter.get('/paystack/verify/:reference', verifyTicketPayment);
ticketRouter.post('/paystack/webhook', ticketPaystackWebhook);

export default ticketRouter;
