// Grab the service (the rules) and the custom error type from the service file.
const { MessageService, MessageError } = require('../services/MessageService');
// Grab the two observers that will react whenever a message is sent.
const { MessageLogger, RecipientNotifier } = require('../observers/MessageObservers');

// Make one service object that every request shares.
// Sending (TBA-5, TBA-13) and viewing conversations (TBA-18, TBA-25) all use this same object.
const messageService = new MessageService();

// OBSERVER PATTERN: subscribe the observers to the service (the subject).
// From now on, every message that sends successfully gets passed to both of their update() methods.
messageService.subscribe(new MessageLogger()); // Observer 1: writes a line to the server log.
messageService.subscribe(new RecipientNotifier()); // Observer 2: says who should be notified.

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
    } catch (error) { // This part runs if something went wrong above.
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

// This function runs when someone calls GET /api/messages/conversations (TBA-18 for students, TBA-25 for tutors).
// 'req' is the request coming in and 'res' is the reply we send back.
const getConversations = async (req, res) => {
    // 'try' = have a go at this code, and if anything goes wrong jump down to 'catch'.
    try {
        // Ask the service for the logged-in user's conversations.
        // 'req.user' is the logged-in user, put there by the 'protect' middleware,
        // so people can only ever see their own conversations.
        const conversations = await messageService.getConversations(req.user);

        // Reply with 200 (OK) and the list.
        // If the user has no messages yet this is just an empty list, which isn't an error.
        res.status(200).json({ conversations });
    } catch (error) { // This part runs if something went wrong above.
        // Reading can't break any of our own rules, so anything that goes wrong here is unexpected.
        // Reply with 500 (server error).
        res.status(500).json({ message: error.message });
    }
};

// This function runs when someone calls GET /api/messages/:userId (TBA-41).
// 'req' is the request coming in and 'res' is the reply we send back.
const getConversationHistory = async (req, res) => {
    // 'try' = have a go at this code, and if anything goes wrong jump down to 'catch'.
    try {
        // The ':userId' part of the address is the other person's id. Express puts it in 'req.params'.
        // 'req.user' is the logged-in user, so people can only ever see conversations they're part of.
        const history = await messageService.getConversationHistory(req.user, req.params.userId);

        // Reply with 200 (OK), the other person and the whole list of messages.
        res.status(200).json(history);
    } catch (error) { // This part runs if something went wrong above.
        // If the service rejected the request on purpose (bad id, unknown user)
        // it threw a MessageError, which already has the right status code on it.
        if (error instanceof MessageError) {
            // Reply with that status code and the error text.
            return res.status(error.statusCode).json({ message: error.message });
        }

        // Anything else is an unexpected problem, so reply with 500 (server error).
        res.status(500).json({ message: error.message });
    }
};

// Export all three functions so the routes file can use them.
module.exports = { sendMessage, getConversations, getConversationHistory };
