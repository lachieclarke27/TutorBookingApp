// Grab the service (the rules) and the custom error type from the service file.
const { MessageService, MessageError } = require('../services/MessageService');
// Grab the two observers that will react whenever a message is sent.
const { MessageLogger, RecipientNotifier } = require('../observers/MessageObservers');

// Make one service object that every request shares.
const messageService = new MessageService();

// OBSERVER PATTERN: subscribe the observers to the service (the subject).
// From now on, every message that sends successfully gets passed to both of their update() methods.
messageService.subscribe(new MessageLogger());
messageService.subscribe(new RecipientNotifier());

// This function runs when someone calls POST /api/messages.
// 'req' is the request coming in and 'res' is the reply we send back.
const sendMessage = async (req, res) => {
    // 'try' = have a go at this code, and if anything goes wrong jump down to 'catch'.
    try {
        // Pull the recipient's id and the message text out of the request body (the JSON the browser sends).
        const { recipientId, content } = req.body;

        // Ask the service to do the actual work.
        // 'req.user' is the logged-in user, put there by the 'protect' middleware.
        const sentMessage = await messageService.sendMessage(req.user, recipientId, content);

        // Everything worked, so reply with 201 (created) and the saved message.
        res.status(201).json({
            // A friendly success message.
            message: 'Message sent successfully',
            // The message exactly as it got saved.
            sentMessage
        });
    } catch (error) {
        // If the service rejected the message on purpose (empty text, unknown user...)
        // it threw a MessageError, which already has the right status code on it.
        if (error instanceof MessageError) {
            // Reply with that status code and the error text.
            return res.status(error.statusCode).json({ message: error.message });
        }

        // Anything else is an unexpected problem, so reply with 500 (server error).
        res.status(500).json({ message: error.message });
    }
};

// Export the function so the routes file can use it.
module.exports = { sendMessage };
