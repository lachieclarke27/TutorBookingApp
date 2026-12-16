// The User model lets this service look up the recipient's email address.
const User = require('../models/User');

// The "service" holds the business rules for sending notifications.
// It doesn't care whether a channel saves to the database, sends an email, or something else -
// it only ever calls send() on whatever channels it was given. (STRATEGY PATTERN: this is the "context".)
class NotificationService {
    // The constructor runs when we write 'new NotificationService()'.
    // 'channels' is the list of channel objects (the strategies) this service will use.
    // 'userModel' and 'logger' are injectable too, same idea as Jose's 'output' parameter in MessageLogger,
    // so the tests can pass in fakes instead of touching the real database or the real console.
    constructor(channels = [], userModel = User, logger = console.error) {
        // Keep the list of channels so notify() can loop through them.
        this.channels = channels;
        // Keep the user model so we can look up the recipient's email.
        this.users = userModel;
        // Keep the logger so we can report failures without throwing.
        this.logger = logger;
    }

    // Sends a notification about one booking event, through every channel this service was given.
    // recipientId = who the notification is for
    // bookingId   = which booking it's about
    // type        = one of the 4 enum values (e.g. 'booking_confirmed')
    // message     = the text to show/send
    //
    // NFR-R1: this method must NEVER throw. A booking action (create/confirm/decline/cancel)
    // has to succeed even if every notification channel is broken, so every failure in here
    // is caught and logged instead of bubbling back up to the caller.
    async notify(recipientId, bookingId, type, message) {
        try {
            // STEP 1: look up the recipient so we have their email for EmailChannel.
            const recipient = await this.users.findById(recipientId);

            // If nobody was found, there's nobody to notify. Log it and stop - don't throw.
            if (!recipient) {
                this.logger(`[NotificationService] Recipient ${recipientId} not found, skipping notify`);
                return;
            }

            // STEP 2: build the one plain object every channel receives.
            const data = {
                recipient: recipient._id,
                // Only EmailChannel uses this; the other channels just ignore it.
                recipientEmail: recipient.email,
                booking: bookingId,
                type,
                message
            };

            // STEP 3: tell every channel, one at a time. Each channel gets its own try/catch
            // so one broken channel (e.g. email server down) can't stop the others from running.
            for (const channel of this.channels) {
                try {
                    await channel.send(data);
                } catch (error) {
                    // PRIVACY RULE: never log the email address or the message text - only
                    // which channel failed, what type of notification it was, and the error.
                    this.logger(
                        `[NotificationService] ${channel.constructor.name} failed for type '${type}': ${error.message}`
                    );
                }
            }
        } catch (error) {
            // Something outside the per-channel loop went wrong (e.g. the recipient lookup itself failed).
            // Same privacy rule applies: no email, no message text.
            this.logger(`[NotificationService] notify() failed for type '${type}': ${error.message}`);
        }
    }
}

// Export the class so whatever creates bookings can use it.
module.exports = { NotificationService };