// OBSERVER PATTERN - these are the "Observers" (aka the "Subscribers").
// An observer just sits there quietly until the subject calls its update() method.

// The parent (base) class that all the observers are built from.
// It sets the rule (every observer needs an update()) and each child class does its own version.
class MessageObserver {
    // Every observer has to replace this method with its own version.
    update(message) {
        // If a child class forgets to, fail loudly so the mistake is easy to spot.
        throw new Error('Each observer must implement its own update() method.');
    }
}

// OBSERVER 1: writes a line to the server log every time a message is sent.
// 'extends' means MessageLogger is a child of MessageObserver. (Inheritance)
class MessageLogger extends MessageObserver {
    // 'output' is the function used to write the line. It defaults to console.log.
    // The tests pass in a different function so they can read what got written.
    constructor(output = console.log) {
        // A child class has to call super() first, which runs the parent's constructor.
        super();
        // Hang onto the output function for later.
        this.output = output;
    }

    // Runs automatically when the subject announces a new message.
    update(message) {
        // Log who sent it, who got it and how long it was.
        // I deliberately do NOT log the message text, because messages are private.
        this.output(
            `[MessageLogger] Message ${message._id} sent from ${message.sender} ` +
            `to ${message.recipient} (${message.content.length} characters)`
        );
    }
}

// OBSERVER 2: stands in for "tell the recipient they've got a new message".
// For now it only writes a line. Later it could send an email or a push notification.
class RecipientNotifier extends MessageObserver {
    // Same idea as MessageLogger: the output function can be swapped out for the tests.
    constructor(output = console.log) {
        // Run the parent's constructor first.
        super();
        // Hang onto the output function for later.
        this.output = output;
    }

    // Runs automatically when the subject announces a new message.
    update(message) {
        // Write a line saying who should be notified.
        this.output(`[RecipientNotifier] Notify user ${message.recipient}: you have a new message`);
    }
}

// Export all three classes so the controller and the tests can use them.
module.exports = { MessageObserver, MessageLogger, RecipientNotifier };
