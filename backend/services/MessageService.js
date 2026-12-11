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

    // Gets the list of conversations for one user. Students use this (TBA-18: View my conversations as a student)
    // and tutors use it too (TBA-25: View my conversations as a tutor), because the code never cares which role you are.
    // A "conversation" is everything between me and one other person boiled down to a single row:
    // who the other person is, plus the last message and when it was sent.
    // user = the logged-in user (the controller gets this from the login token)
    async getConversations(user) {
        // Find every message this user sent OR received.
        // The OBSERVER PATTERN isn't involved when reading, because nothing changes and there's nothing to announce.
        // It's still the same service (the subject) that sendMessage uses, so the observers keep working like before.
        const messages = await this.messages
            // '$or' means "match if either of these is true": I'm the sender, or I'm the recipient.
            // That's what makes sure people only ever see conversations they're part of (TBA-25).
            .find({ $or: [{ sender: user._id }, { recipient: user._id }] })
            // 'populate' swaps the sender's id for their details, so we can show a name.
            // I only ask for 'name' and 'role', so emails and passwords never get sent to the browser.
            .populate('sender', 'name role')
            // Do the same for the recipient.
            .populate('recipient', 'name role');

        // Sort the messages so the newest one is first.
        // I copy the list with [...messages] first so I don't change the original list.
        const newestFirst = [...messages].sort(
            // 'b - a' puts the bigger (newer) time first. new Date() turns the saved time into something we can subtract.
            (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
        );

        // A Map is like a row of labelled boxes. Each person gets one box, labelled with their id,
        // so a person can only ever show up once in the list.
        const conversations = new Map();

        // Go through the messages one at a time, newest first.
        for (const message of newestFirst) {
            // Work out if I sent this message. The '?.' stops a crash if the sender's account was deleted.
            const sentByMe = String(message.sender?._id) === String(user._id);

            // The "other person" is whoever wasn't me: the recipient if I sent it, otherwise the sender.
            const otherPerson = sentByMe ? message.recipient : message.sender;

            // If that account has been deleted there's nobody to show, so skip this message.
            if (!otherPerson) {
                // 'continue' jumps straight to the next message.
                continue;
            }

            // Turn the other person's id into text so it works as a label for the Map.
            const otherId = String(otherPerson._id);

            // We're going newest first, so the first message we see for each person is their LAST message.
            // If we already have a box for this person, this one is older, so skip it.
            if (conversations.has(otherId)) {
                // Jump to the next message.
                continue;
            }

            // First time seeing this person, so make their row for the list.
            conversations.set(otherId, {
                // Who the conversation is with. Only the id, name and role, nothing private.
                user: { _id: otherPerson._id, name: otherPerson.name, role: otherPerson.role },
                // The last message in the conversation.
                lastMessage: {
                    // The text of the message.
                    content: message.content,
                    // When it was sent (Mongoose adds this because the model has 'timestamps: true').
                    createdAt: message.createdAt,
                    // True if I sent it, so the page can show "You:" in front of it.
                    sentByMe
                }
            });
        }

        // The Map keeps things in the order we added them, so the newest conversation is first.
        // Array.from turns the Map's values into a normal list we can send back.
        return Array.from(conversations.values());
    }

    // Gets the FULL message history between the logged-in user and one other person (TBA-41).
    // Students and tutors both use this, so each side sees the same conversation from their own point of view.
    // user        = the logged-in user (the controller gets this from the login token)
    // otherUserId = the id of the person whose conversation we want to see
    async getConversationHistory(user, otherUserId) {
        // RULE 1: we need an id, and it has to look like a real MongoDB id.
        if (!otherUserId || !mongoose.isValidObjectId(otherUserId)) {
            // Stop here and send back a 400 (bad request) error.
            throw new MessageError('Please provide a valid user', 400);
        }

        // RULE 2: the other person has to actually exist in the database.
        const otherUser = await this.users.findById(otherUserId);

        // If the database found nobody with that id, 'otherUser' is empty (null).
        if (!otherUser) {
            // Stop here and send back a 404 (not found) error.
            throw new MessageError('User not found', 404);
        }

        // Find every message between the two of us, whichever way it went.
        // Reading doesn't change anything, so nothing gets announced to the observers.
        const messages = await this.messages.find({
            // '$or' means "match if either of these is true".
            $or: [
                // Messages I sent to them...
                { sender: user._id, recipient: otherUser._id },
                // ...and messages they sent to me. Nobody else's messages can match.
                { sender: otherUser._id, recipient: user._id }
            ]
        });

        // Sort the messages oldest first, like a normal chat, so the newest one ends up at the bottom.
        // I copy the list with [...messages] first so I don't change the original list.
        const oldestFirst = [...messages].sort(
            // 'a - b' puts the smaller (older) time first. new Date() turns the saved time into something we can subtract.
            (a, b) => new Date(a.createdAt) - new Date(b.createdAt)
        );

        // Tidy each message so it only has what the page needs.
        const history = oldestFirst.map((message) => ({
            // The message id (the page needs a unique id for each row).
            _id: message._id,
            // The text of the message.
            content: message.content,
            // When it was sent (Mongoose adds this because the model has 'timestamps: true').
            createdAt: message.createdAt,
            // True if I sent it, so the page can put it on my side of the chat.
            sentByMe: String(message.sender) === String(user._id)
        }));

        // Send back who the conversation is with, plus all the messages.
        return {
            // Only the id, name and role, nothing private.
            user: { _id: otherUser._id, name: otherUser.name, role: otherUser.role },
            // The whole history, oldest first.
            messages: history
        };
    }
}

// Export both classes so the controller and the tests can use them.
module.exports = { MessageService, MessageError };
