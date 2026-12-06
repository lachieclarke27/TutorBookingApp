// OBSERVER PATTERN - this is the "Subject" (some people call it the "Publisher").
// Basically it keeps a list of observers and pings every one of them when something happens.
// In my app, "something happens" means a message got sent and saved.
class MessagePublisher {
    // The list of observers (aka "subscribers").
    // The '#' makes it private, so nothing outside this class can mess with the list directly.
    // The only way in is through subscribe() and unsubscribe() below. (Encapsulation)
    #subscribers = [];

    // Adds an observer to the list so it hears about new messages.
    subscribe(observer) {
        // Every observer needs an update() method, since that's what we call later.
        // If it doesn't have one, throw an error now instead of letting it blow up later.
        if (!observer || typeof observer.update !== 'function') {
            throw new Error('An observer must have an update() method');
        }

        // Stick the observer on the end of the list.
        this.#subscribers.push(observer);
    }

    // Takes an observer off the list so it stops hearing about new messages.
    unsubscribe(observer) {
        // Keep everyone in the list EXCEPT the observer we're removing.
        this.#subscribers = this.#subscribers.filter((existing) => existing !== observer);
    }

    // Lets every observer know a message was sent.
    // 'message' is the saved message, and each observer gets a copy of it.
    notifySubscribers(message) {
        // Loop through the list, one observer at a time.
        for (const observer of this.#subscribers) {
            // 'try' = have a go at this, and if it breaks jump down to 'catch'.
            try {
                // Call the observer's update() method. We don't care what kind of observer
                // it is, because they all have update(). (Polymorphism)
                observer.update(message);
            } catch (error) {
                // If one observer breaks we just log it. The message is already saved,
                // so one broken observer shouldn't stop the others or make the send fail.
                console.error(`An observer failed: ${error.message}`);
            }
        }
    }

    // How many observers are subscribed right now. Mostly handy for the tests.
    get subscriberCount() {
        // Just return how long the private list is.
        return this.#subscribers.length;
    }
}

// Export the class so MessageService can extend it.
module.exports = MessagePublisher;
