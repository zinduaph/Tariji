import nodemailer from 'nodemailer';



// Explicit MailerSend SMTP configuration
// Explicit MailerSend SMTP configuration
const transporter = nodemailer.createTransport({
    host: 'smtp-relay.brevo.com',
    port: 2525,
    secure: false, // use TLS via STARTTLS
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASSWORD
    },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 30000
});


// Helper function to send emails easily
// Verify SMTP connection
transporter.verify()
    .then(() => {
        console.log('Brevo SMTP connection successful!');
    })
    .catch((error) => {
        console.error('Brevo SMTP connection failed:', error);
    });

// Helper function to send emails
export const sendEmail = async (to, subject, text, html = null) => {
    try {
        const mail = typeof to === 'object' && to !== null
            ? to
            : {
                from: process.env.SENDER_EMAIL,
                to,
                subject,
                text,
                ...(html && { html })
            };

        const info = await transporter.sendMail(mail);

        console.log('Email sent successfully:', info.messageId);

        return info;

    } catch (error) {
        console.error('Error sending email:', error);
        throw error;
    }
};

export default transporter;
