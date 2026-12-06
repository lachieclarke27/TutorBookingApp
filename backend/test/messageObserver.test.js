// 'expect' comes from Chai. It lets us write checks that read like English.
const { expect } = require('chai');
// Mongoose lets us make fake ids that look like real MongoDB ids.
const mongoose = require('mongoose');
// The subject (publisher) of the Observer pattern.
const MessagePublisher = require('../observers/MessagePublisher');
// The base observer class and the two real observers.
const { MessageObserver, MessageLogger, RecipientNotifier } = require('../observers/MessageObservers');
// The service, which is also a subject because it extends MessagePublisher.
const { MessageService } = require('../services/MessageService');

// A little helper that makes a brand new fake id every time we call it.
const newId = () => new mongoose.Types.ObjectId();

// A fake observer for the tests. It doesn't do anything except remember every message it's told about.
class SpyObserver extends MessageObserver {
    // Start with an empty list of received messages.
    constructor() {
        super();
        this.received = [];
    }

    // Each time the subject calls update(), store the message so the test can check it.
    update(message) {
        this.received.push(message);
    }
}

// GROUP 1: the subject (publisher) on its own.
describe('Observer pattern: MessagePublisher (the subject)', () => {
    // 'publisher' gets recreated before every test so the tests can't affect each other.
    let publisher;

    beforeEach(() => {
        publisher = new MessagePublisher();
    });

    it('tells a subscribed observer about a message', () => {
        // Make an observer and subscribe it.
        const observer = new SpyObserver();
        publisher.subscribe(observer);

        // Announce a message.
        publisher.notifySubscribers({ content: 'Hello' });

        // The observer should have received exactly that message.
        expect(observer.received).to.deep.equal([{ content: 'Hello' }]);
    });

    it('tells every observer (one subject, many observers)', () => {
        // Two different observers subscribe to the same subject.
        const first = new SpyObserver();
        const second = new SpyObserver();
        publisher.subscribe(first);
        publisher.subscribe(second);

        // One announcement...
        publisher.notifySubscribers({ content: 'Hello' });

        // ...reaches both of them.
        expect(first.received).to.have.lengthOf(1);
        expect(second.received).to.have.lengthOf(1);
    });

    it('stops telling an observer after it unsubscribes', () => {
        // Subscribe two observers.
        const stays = new SpyObserver();
        const leaves = new SpyObserver();
        publisher.subscribe(stays);
        publisher.subscribe(leaves);

        // One observer unsubscribes, then a message is announced.
        publisher.unsubscribe(leaves);
        publisher.notifySubscribers({ content: 'Hello' });

        // Only the observer that stayed hears about it.
        expect(stays.received).to.have.lengthOf(1);
        expect(leaves.received).to.have.lengthOf(0);
        expect(publisher.subscriberCount).to.equal(1);
    });

    it('keeps going if one observer breaks', () => {
        // The first observer always crashes when it's told something.
        const broken = { update: () => { throw new Error('boom'); } };
        const healthy = new SpyObserver();
        publisher.subscribe(broken);
        publisher.subscribe(healthy);

        // Temporarily silence console.error so the test output stays clean.
        const originalError = console.error;
        console.error = () => {};

        // 'try/finally' makes sure console.error always gets put back, even if the test fails.
        try {
            publisher.notifySubscribers({ content: 'Hello' });
        } finally {
            console.error = originalError;
        }

        // The healthy observer should still have been told.
        expect(healthy.received).to.have.lengthOf(1);
    });

    it('rejects something that is not a valid observer', () => {
        // An object with no update() method can't be an observer.
        expect(() => publisher.subscribe({})).to.throw('update()');
        expect(() => publisher.subscribe(null)).to.throw('update()');
    });
});

// GROUP 2: MessageService as the subject. Observers should only hear about SUCCESSFUL sends.
describe('Observer pattern: MessageService tells observers after sending', () => {
    let student;
    let tutor;
    let fakeMessageModel;
    let fakeUserModel;
    let service;
    let observer;

    // Same fake-database setup as message.test.js.
    beforeEach(() => {
        student = { _id: newId(), name: 'Sam Student', role: 'student' };
        tutor = { _id: newId(), name: 'Tia Tutor', role: 'tutor' };
        fakeMessageModel = { create: async (data) => ({ _id: newId(), ...data }) };
        fakeUserModel = { findById: async () => tutor };

        // Build the service and subscribe our spy observer to it.
        service = new MessageService(fakeMessageModel, fakeUserModel);
        observer = new SpyObserver();
        service.subscribe(observer);
    });

    it('notifies observers with the saved message', async () => {
        // Send a valid message.
        const saved = await service.sendMessage(student, tutor._id.toString(), 'Hello tutor');

        // The observer should have received the very same saved message.
        expect(observer.received).to.have.lengthOf(1);
        expect(observer.received[0]).to.equal(saved);
        expect(observer.received[0].content).to.equal('Hello tutor');
    });

    it('does not notify observers when the content is empty', async () => {
        // Try to send an empty message. It should get rejected.
        try {
            await service.sendMessage(student, tutor._id.toString(), '   ');
        } catch (error) {
            // We expect the error, so nothing to do here.
        }

        // Nothing was sent, so nobody should have been told.
        expect(observer.received).to.have.lengthOf(0);
    });

    it('does not notify observers when the recipient does not exist', async () => {
        // Make the fake User model find nobody.
        fakeUserModel.findById = async () => null;

        // Try to send to a user who doesn't exist.
        try {
            await service.sendMessage(student, newId().toString(), 'Hello');
        } catch (error) {
            // We expect the error, so nothing to do here.
        }

        // Nothing was sent, so nobody should have been told.
        expect(observer.received).to.have.lengthOf(0);
    });
});

// GROUP 3: the real observers and the base class.
describe('Observer pattern: the observers', () => {
    // A fake saved message that the observers get told about.
    const message = {
        _id: newId(),
        sender: newId(),
        recipient: newId(),
        content: 'My secret message'
    };

    it('MessageLogger writes the ids and length but never the text', () => {
        // Collect what the logger writes into an array instead of the real console.
        const lines = [];
        const logger = new MessageLogger((line) => lines.push(line));

        // Tell the logger about the message.
        logger.update(message);

        // One line should have been written, with the ids and the length.
        expect(lines).to.have.lengthOf(1);
        expect(lines[0]).to.include(message.sender.toString());
        expect(lines[0]).to.include(message.recipient.toString());
        expect(lines[0]).to.include(`${message.content.length} characters`);
        // The private text must NOT show up in the log.
        expect(lines[0]).to.not.include('secret');
    });

    it('RecipientNotifier says who should be notified', () => {
        // Collect what the notifier writes into an array.
        const lines = [];
        const notifier = new RecipientNotifier((line) => lines.push(line));

        // Tell the notifier about the message.
        notifier.update(message);

        // The line should name the recipient.
        expect(lines).to.have.lengthOf(1);
        expect(lines[0]).to.include(message.recipient.toString());
    });

    it('the base MessageObserver must be given its own update()', () => {
        // The base class has no real behaviour, so calling update() on it has to fail.
        expect(() => new MessageObserver().update(message)).to.throw('must implement');
    });
});
