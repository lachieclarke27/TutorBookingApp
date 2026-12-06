// Mongoose is in here so I can check that an id looks like a real MongoDB id.
const mongoose = require('mongoose');
// The Message model (from models/Message.js) is how we save messages.
const Message = require('../models/Message');
// The User model (already in the project) is how we look up the person getting the message.
const User = require('../models/User');
// The Observer pattern "subject". It gives this service subscribe(), unsubscribe() and notifySubscribers().
const MessagePublisher = require('../observers/MessagePublisher');

// A small custom error type. It's a normal Error that also carries an HTTP status code,
// like 400 (bad request) or 404 (not found), so the controller knows what to reply with.
class MessageError extends Error {
    // 'message' is the error text, and 'statusCode' defaults to 400 if we don't give one.
    constructor(message, statusCode = 400) {
        // Call the normal Error constructor so the message text gets stored properly.
        super(message);
        // Give this kind of error a name that's easy to spot when debugging.
        this.name = 'MessageError';
        // Remember the status code so the controller can send it back.
        this.statusCode = statusCode;
    }
}

// The "service" holds the business rules for messaging.
// The controller (the bit that talks to the internet) calls this class, so all the rules live in one place.
// 'extends MessagePublisher' makes this service the SUBJECT of the Observer pattern:
// it can keep a list of observers and tell them whenever a message has been sent.
class MessageService extends MessagePublisher {
    // The constructor runs when we write 'new MessageService()'.
    // It takes the two models it needs, and uses the real ones if none are given.
    // (The tests pass in fake models, so they can run without a real database.)
    constructor(messageModel = Message, userModel = User) {
        // A child class has to call super() first, which sets up the parent (the observer list).
        super();
        // Keep the message model so the other methods in this class can use it.
        this.messages = messageModel;
        // Keep the user model for the same reason.
        this.users = userModel;
    }

    // Sends a message. Students and tutors both use this same method, so a tutor
    // can message a student (TBA-13) in exactly the same way a student messages a tutor.
    // sender      = the logged-in user (the controller gets this from the login token)
    // recipientId = the id of the person we're sending to
    // content     = the text of the message
    async sendMessage(sender, recipientId, content) {
        // RULE 1: the message can't be empty.
        // Check it's actually text (a string) and that there's still something left after trimming spaces.
        if (typeof content !== 'string' || content.trim().length === 0) {
            // Stop here and send back a 400 (bad request) error with a clear message.
            throw new MessageError('Message content cannot be empty', 400);
        }

        // RULE 2: we need a recipient id, and it has to look like a real MongoDB id.
        if (!recipientId || !mongoose.isValidObjectId(recipientId)) {
            // Stop here and send back a 400 error.
            throw new MessageError('Please provide a valid user', 400);
        }

        // RULE 3: the recipient has to actually exist in the database.
        // 'await' pauses until the database answers.
        const recipient = await this.users.findById(recipientId);

        // If the database found nobody with that id, 'recipient' is empty (null).
        if (!recipient) {
            // Stop here and send back a 404 (not found) error.
            throw new MessageError('User not found', 404);
        }

        // RULE 4 (TBA-13): you can't send a message to yourself, so a tutor can't message themselves.
        // The ids are objects, so I turn both into strings before comparing them.
        if (String(sender._id) === String(recipient._id)) {
            // Stop here and send back a 400 error.
            throw new MessageError('You cannot send a message to yourself', 400);
        }

        // RULE 5 (TBA-13): the two people have to have different roles.
        // So a tutor can message a student and a student can message a tutor,
        // but a tutor can't message another tutor (the TBA-13 rule) and a student can't message another student.
        if (sender.role === recipient.role) {
            // Stop here and send back a 403 (forbidden) error, because it's not allowed.
            throw new MessageError('You can only message a user with a different role', 403);
        }

        // All the rules passed, so save the message in the database.
        // The sender always comes from the logged-in user, never from what the browser sends,
        // so nobody can pretend to be someone else.
        const savedMessage = await this.messages.create({
            // Who sent it.
            sender: sender._id,
            // Who it's for.
            recipient: recipient._id,
            // The text, with any extra spaces cut off the start and end.
            content: content.trim()
        });

        // OBSERVER PATTERN: the message is saved, so tell every subscribed observer about it.
        // This only runs when ALL the rules above passed, so rejected messages never reach the observers.
        this.notifySubscribers(savedMessage);

        // Hand the saved message back to whoever called this method.
        return savedMessage;
    }
}

// Export both classes so the controller and the tests can use them.
module.exports = { MessageService, MessageError };
