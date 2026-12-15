// STRATEGY PATTERN - each class below is a "strategy" for delivering a notification.
// NotificationService (or whatever calls these) doesn't need to know HOW a channel
// delivers the message, only that every channel has a send() method it can call.

// Import the Notification model so InAppChannel can save notifications to the database.
const Notification = require('../models/Notification');

// The parent (base) class that all the channels are built from.
// It sets the rule (every channel needs a send()) and each child class does its own version.
class NotificationChannel {
    // Every channel has to replace this method with its own version.
    async send(data) {
        // If a child class forgets to, fail loudly so the mistake is easy to spot.
        throw new Error('Each channel must implement its own send() method.');
    }
}

// CHANNEL 1: saves the notification in the database so it shows up in-app.
// 'extends' means InAppChannel is a child of NotificationChannel. (Inheritance)
class InAppChannel extends NotificationChannel {
    // 'notificationModel' defaults to the real Notification model.
    // The tests can pass in a fake model so they don't need a real database.
    constructor(notificationModel = Notification) {
        // A child class has to call super() first, which runs the parent's constructor.
        super();
        // Hang onto the model for later.
        this.notificationModel = notificationModel;
    }

    // Saves the notification. We deliberately only keep the fields the Notification
    // model actually needs (recipient, booking, type, message) - no email here.
    async send(data) {
        // create() both builds the document and saves it in one step.
        const saved = await this.notificationModel.create({
            recipient: data.recipient,
            booking: data.booking,
            type: data.type,
            message: data.message
        });

        // Hand back the saved record in case the caller wants it (e.g. to return in a response).
        return saved;
    }
}

// CHANNEL 2: emails the notification to the recipient.
class EmailChannel extends NotificationChannel {
    // 'transporter' is whatever sends the email (e.g. a nodemailer transporter).
    // 'from' is the address the email should appear to come from.
    constructor(transporter, from) {
        // Run the parent's constructor first.
        super();
        // Hang onto both for later.
        this.transporter = transporter;
        this.from = from;
    }

    // Sends the email. Only EmailChannel uses 'recipientEmail' - the other channels ignore it.
    async send(data) {
        // Keep the subject short; the useful detail lives in the message body.
        const subject = `Booking ${data.type.replace('booking_', '')}`;

        // Let the transporter do the actual sending.
        return this.transporter.sendMail({
            from: this.from,
            to: data.recipientEmail,
            subject,
            text: data.message
        });
    }
}

// Export all three classes so the notification service and the tests can use them.
module.exports = { NotificationChannel, InAppChannel, EmailChannel };