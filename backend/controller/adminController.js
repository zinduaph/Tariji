

// this File is for admin to get the list of all users and their products and also to delete any user

import lipaNaMpesaModel from "../model/lipaNaMpesa.js";
import userModel from "../model/user.js";
import AccountModel from "../model/accountModel.js";
import transporter from "../config/nodemailer.js";
import validator from "validator";

export const getAllUsers = async (req,res) => {
    // restict the users to 15 per page and also allow the admin to search for users by name or email

    // offset based pagination and limit based pagination
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = 15;
    const skip = (page - 1) * limit;
    
    // 
    const search = req.query.search;
    let query = {};
    if (search) {
        query.$or = [
            { name: { $regex: search, $options: 'i' } },
            { email: { $regex: search, $options: 'i' } }
        ];
    }

    try {
        console.log('Fetching all users...');

        const [users, totalUsers] = await Promise.all([
            userModel.find(query).select('name email isVendor plan createdAt').skip(skip).limit(limit),
            userModel.countDocuments(query)
        ]);

        const accounts = await AccountModel.find({
            userId: { $in: users.map((user) => user._id) }
        }).select('userId phoneNumber').lean();
        const accountsByUserId = new Map(
            accounts.map((account) => [account.userId.toString(), account])
        );
        const usersWithAccounts = users.map((user) => ({
            ...user.toObject(),
            account: accountsByUserId.get(user._id.toString()) || null
        }));

        console.log(`Found ${users.length} users`);
        return res.json({
            success: true,
            users: usersWithAccounts,
            totalUsers,
            page,
            totalPages: Math.max(1, Math.ceil(totalUsers / limit))
        });
    } catch (error) {
        console.error('Error fetching users:', error);
              return res.json({success:false, message: 'error fetching users'})
        
    }
}


export const deleteUser = async (req,res) => {
    const {userId } = req.params
    try {
        const user = await userModel.findByIdAndDelete(userId);
        if(!user){
            return res.json({success: false, message: 'User not found'})
        }
        return res.json({success: true, message: 'User deleted successfully'})
    } catch (error) {
        return res.json({success:false, message:'Error deleting user'})
    }
}

export const sendUserEmail = async (req, res) => {
    const { recipient, subject, message } = req.body;

    if (!recipient || !subject?.trim() || !message?.trim()) {
        return res.status(400).json({
            success: false,
            message: 'Recipient, subject, and message are required'
        });
    }

    try {
        let recipients;
        if (recipient === 'all') {
            const users = await userModel.find({}).select('email -_id').lean();
            recipients = users.map((user) => user.email).filter(Boolean);
        } else if (validator.isEmail(recipient)) {
            recipients = [recipient];
        } else {
            return res.status(400).json({ success: false, message: 'Invalid recipient email' });
        }

        if (recipients.length === 0) {
            return res.status(404).json({ success: false, message: 'No recipient users found' });
        }

        await transporter.sendMail({
            from: process.env.SENDER_EMAIL,
            to: recipients,
            subject: subject.trim(),
            text: message.trim(),
            html: `<div style="white-space: pre-wrap; font-family: Arial, sans-serif;">${message.trim()}</div>`
        });

        return res.json({ success: true, message: `Email sent to ${recipients.length} recipient(s)` });
    } catch (error) {
        console.error('Error sending admin email:', error);
        return res.status(500).json({ success: false, message: 'Failed to send email' });
    }
};



