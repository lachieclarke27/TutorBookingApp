// 'expect' comes from Chai. It lets us write checks that read like English.
const { expect } = require('chai');
// Mongoose lets us make fake ids that look like real MongoDB ids.
const mongoose = require('mongoose');
// The service we're testing.
const { MessageService } = require('../services/MessageService');
// The Observer "subject" the service is built on, so we can check the service is still one.
const MessagePublisher = require('../observers/MessagePublisher');
// The base observer class (the Observer pattern from TBA-5).
const { MessageObserver } = require('../observers/MessageObservers');

// A little helper that makes a brand new fake id every time we call it.
const newId = () => new mongoose.Types.ObjectId();

// A little helper that makes a time that many minutes ago. Minutes are easier to think about than dates.
const minutesAgo = (minutes) => new Date(Date.now() - minutes * 60 * 1000);

// A fake observer for the tests. It just remembers every message it's told about.
class SpyObserver extends MessageObserver {
    // Start with an empty list of received messages.
    constructor() {
        // Run the parent's constructor first.
        super();
        // Make the empty list that will hold the messages.
        this.received = [];
    }

    // Each time the subject calls update(), store the message so the test can look at it.
    update(message) {
        // Add the message to our list.
        this.received.push(message);
    }
}

// 'describe' groups related tests together under one heading.
describe('TBA-18: view my conversations as a student', () => {
    // These variables are shared by all the tests below. They get filled in before each test.
    let student;          // the fake logged-in student
    let otherStudent;     // a second student, to check we never show someone else's messages
    let tutorA;           // three fake tutors for the student to talk to
    let tutorB;           // the second tutor
    let tutorC;           // the third tutor
    let people;           // everyone who exists in our fake database
    let storedMessages;   // the list our fake database "saves" messages into
    let populateCalls;    // remembers what the service asked 'populate' for
    let fakeMessageModel; // a pretend Message model (so we don't need a real database)
    let fakeUserModel;    // a pretend User model
    let service;          // the MessageService we're testing
    let spy;              // a fake observer so we can see if observers get told

    // A helper that puts a message straight into the fake database with a time we choose.
    const addMessage = (from, to, content, whenSent) => {
        // Save the raw message, with ids for the sender and recipient (like the real database does).
        storedMessages.push({ _id: newId(), sender: from._id, recipient: to._id, content, createdAt: whenSent });
    };

    // A helper that copies only the asked-for fields off a person (like the real 'populate' does).
    const pickFields = (person, fields) => {
        // The id always comes along.
        const picked = { _id: person._id };
        // Then copy each field in the list, e.g. 'name role' gives us name and role.
        fields.split(' ').forEach((field) => { picked[field] = person[field]; });
        // Hand back the cut-down person.
        return picked;
    };

    // 'beforeEach' runs before EVERY test, so each test starts fresh and can't affect the others.
    beforeEach(() => {
        // Make a fake student. The email and password are in here so we can check they never leak out.
        student = { _id: newId(), name: 'Sam Student', role: 'student', email: 'sam@test.com', password: 'secret1' };
        // Make a second student.
        otherStudent = { _id: newId(), name: 'Sue Student', role: 'student', email: 'sue@test.com', password: 'secret2' };
        // Make the three tutors.
        tutorA = { _id: newId(), name: 'Tia Tutor', role: 'tutor', email: 'tia@test.com', password: 'secret3' };
        // The second tutor.
        tutorB = { _id: newId(), name: 'Tom Tutor', role: 'tutor', email: 'tom@test.com', password: 'secret4' };
        // The third tutor.
        tutorC = { _id: newId(), name: 'Tess Tutor', role: 'tutor', email: 'tess@test.com', password: 'secret5' };
        // Put everyone in one list, which is our pretend list of users in the database.
        people = [student, otherStudent, tutorA, tutorB, tutorC];

        // Start with no saved messages and no populate calls.
        storedMessages = [];
        // Start with an empty list of populate calls.
        populateCalls = [];

        // A pretend Message model.
        fakeMessageModel = {
            // The pretend 'create' method (used when a message is sent). It saves into our list with the time right now.
            create: async (data) => {
                // Make the saved record, with an id and a time sent.
                const record = { _id: newId(), ...data, createdAt: new Date() };
                // Put it in our fake database.
                storedMessages.push(record);
                // Hand it back, like the real database does.
                return record;
            },
            // The pretend 'find' method (used when we list conversations). It takes the search the service asked for.
            find: (query) => {
                // Keep only the messages that match one of the '$or' conditions (sender is me, or recipient is me).
                const matches = storedMessages.filter((message) =>
                    // 'some' is true if at least one condition matches.
                    query.$or.some((condition) =>
                        // A condition matches when every field in it equals the message's value for that field.
                        Object.entries(condition).every(([field, value]) => String(message[field]) === String(value))
                    )
                );
                // Remember which fields the service asked us to populate.
                const asked = {};
                // The pretend query. Real Mongoose lets us chain .populate() and then await the result.
                const fakeQuery = {
                    // The pretend 'populate'. It remembers what was asked for, then returns itself so chaining works.
                    populate: (field, fields) => {
                        // Record the call so a test can check it later.
                        populateCalls.push({ field, fields });
                        // Remember the fields for this one.
                        asked[field] = fields;
                        // Return the query so the next .populate() can be chained on.
                        return fakeQuery;
                    },
                    // 'await' calls this to get the final answer. We swap ids for people, like the real populate does.
                    then: (resolve) => {
                        // Go through each matching message.
                        const result = matches.map((message) => {
                            // Copy it so we don't change what's in the fake database.
                            const copy = { ...message };
                            // Do the swap for the sender and the recipient.
                            ['sender', 'recipient'].forEach((field) => {
                                // Only swap if the service asked for this field to be populated.
                                if (asked[field]) {
                                    // Find the person with that id.
                                    const person = people.find((p) => String(p._id) === String(message[field]));
                                    // Swap in the cut-down person, or null if that account doesn't exist any more.
                                    copy[field] = person ? pickFields(person, asked[field]) : null;
                                }
                            });
                            // Give back the finished copy.
                            return copy;
                        });
                        // Hand the answer back to 'await'.
                        resolve(result);
                    }
                };
                // Return the pretend query.
                return fakeQuery;
            }
        };

        // A pretend User model. It looks through our fake people for a matching id (sendMessage needs this).
        fakeUserModel = {
            // The pretend 'findById' method.
            findById: async (id) => people.find((person) => String(person._id) === String(id)) || null
        };

        // Build the service using the fake models instead of the real ones.
        service = new MessageService(fakeMessageModel, fakeUserModel);

        // Make the spy observer so we can check later whether the observers got told.
        spy = new SpyObserver();
        // Subscribe the spy to the service.
        service.subscribe(spy);
    });

    // AC 1: the list shows each tutor's name, their last message and when it was sent.
    it('shows the tutor name, the last message and when it was sent', async () => {
        // Work out the time the last message was sent, so we can check for it later.
        const sentAt = minutesAgo(10);
        // The student writes first, a while ago.
        addMessage(student, tutorA, 'Hi Tia, are you free on Friday?', minutesAgo(30));
        // Then the tutor replies. This is the LAST message.
        addMessage(tutorA, student, 'Yes, Friday works', sentAt);

        // Ask the service for the student's conversations.
        const result = await service.getConversations(student);

        // There's one conversation, because there's only one tutor.
        expect(result).to.have.lengthOf(1);
        // It shows the tutor's name.
        expect(result[0].user.name).to.equal('Tia Tutor');
        // It carries the tutor's id and role too, so the page can link to them.
        expect(result[0].user._id).to.equal(tutorA._id);
        // The tutor's role is there.
        expect(result[0].user.role).to.equal('tutor');
        // It shows the LAST message, not the first one.
        expect(result[0].lastMessage.content).to.equal('Yes, Friday works');
        // It shows when that last message was sent.
        expect(result[0].lastMessage.createdAt).to.equal(sentAt);
    });

    // AC 1: a tutor only gets one row, however many messages there are.
    it('shows one row per tutor even when there are lots of messages', async () => {
        // Three messages with tutor A.
        addMessage(student, tutorA, 'one', minutesAgo(40));
        // The second one.
        addMessage(tutorA, student, 'two', minutesAgo(30));
        // The third one.
        addMessage(student, tutorA, 'three', minutesAgo(20));
        // One message with tutor B.
        addMessage(student, tutorB, 'hello Tom', minutesAgo(10));

        // Ask the service for the student's conversations.
        const result = await service.getConversations(student);

        // Two tutors, so two rows (not four).
        expect(result).to.have.lengthOf(2);
    });

    // AC 1: the page needs to know who sent the last message so it can say "You:".
    it('says whether I sent the last message or the tutor did', async () => {
        // Tutor A sent the last message in their conversation.
        addMessage(student, tutorA, 'Question?', minutesAgo(20));
        // The tutor's reply is the last one.
        addMessage(tutorA, student, 'Answer!', minutesAgo(15));
        // I sent the last message in tutor B's conversation.
        addMessage(tutorB, student, 'Hello', minutesAgo(10));
        // My reply is the last one.
        addMessage(student, tutorB, 'Hi back', minutesAgo(5));

        // Ask the service for the student's conversations (tutor B is newest, so first).
        const result = await service.getConversations(student);

        // Tutor B's last message was sent by me.
        expect(result[0].lastMessage.sentByMe).to.equal(true);
        // Tutor A's last message was sent by the tutor.
        expect(result[1].lastMessage.sentByMe).to.equal(false);
    });

    // AC 2: the most recent conversation sits at the top.
    it('puts the most recent conversation at the top', async () => {
        // I add these in a mixed up order on purpose, to prove the service does the sorting.
        // Tutor C's last message was 20 minutes ago.
        addMessage(student, tutorC, 'to Tess', minutesAgo(20));
        // Tutor A's last message was 50 minutes ago.
        addMessage(student, tutorA, 'to Tia', minutesAgo(50));
        // Tutor B's last message was 5 minutes ago, so this should be at the top.
        addMessage(student, tutorB, 'to Tom', minutesAgo(5));

        // Ask the service for the student's conversations.
        const result = await service.getConversations(student);

        // Pull out just the names so the check is easy to read.
        const names = result.map((conversation) => conversation.user.name);
        // Newest first: Tom (5 min), then Tess (20 min), then Tia (50 min).
        expect(names).to.deep.equal(['Tom Tutor', 'Tess Tutor', 'Tia Tutor']);
    });

    // AC 2: a conversation's spot depends on its LAST message, not its first one.
    it('uses the last message to decide the order, not the first', async () => {
        // Tutor A's conversation started a long time ago...
        addMessage(student, tutorA, 'old first message', minutesAgo(100));
        // ...but had a brand new message one minute ago.
        addMessage(tutorA, student, 'brand new message', minutesAgo(1));
        // Tutor B only has one message, 10 minutes ago.
        addMessage(student, tutorB, 'a message', minutesAgo(10));

        // Ask the service for the student's conversations.
        const result = await service.getConversations(student);

        // Tutor A should be on top because of their brand new message.
        expect(result[0].user.name).to.equal('Tia Tutor');
        // And the row should show that brand new message.
        expect(result[0].lastMessage.content).to.equal('brand new message');
    });

    // AC 2: sending a new message pushes that tutor's conversation to the top.
    it('moves a conversation to the top after I send a new message in it', async () => {
        // Tutor A was messaged 20 minutes ago.
        addMessage(student, tutorA, 'older chat', minutesAgo(20));
        // Tutor B was messaged 5 minutes ago, so they're on top to start with.
        addMessage(student, tutorB, 'newer chat', minutesAgo(5));

        // Check the starting order first.
        const before = await service.getConversations(student);
        // Tom is on top at the start.
        expect(before[0].user.name).to.equal('Tom Tutor');

        // Now the student sends a new message to tutor A through the real sendMessage method.
        await service.sendMessage(student, tutorA._id.toString(), 'Are you free later?');

        // Ask for the list again.
        const after = await service.getConversations(student);
        // Tia has jumped to the top.
        expect(after[0].user.name).to.equal('Tia Tutor');
        // And her row now shows the message we just sent.
        expect(after[0].lastMessage.content).to.equal('Are you free later?');
    });

    // AC 3: a student with no messages gets an empty list, not an error, so the page can show a friendly message.
    it('gives back an empty list when the student has no messages yet', async () => {
        // The fake database has no messages at all.
        const result = await service.getConversations(student);

        // It's a proper list...
        expect(result).to.be.an('array');
        // ...and it's empty.
        expect(result).to.have.lengthOf(0);
    });

    // AC 3: other people's messages don't count as the student's messages.
    it('only shows the logged-in student their own conversations', async () => {
        // Another student is talking to tutor A. That has nothing to do with our student.
        addMessage(otherStudent, tutorA, 'private chat', minutesAgo(5));
        // Our student is talking to tutor B.
        addMessage(student, tutorB, 'my chat', minutesAgo(10));

        // Ask for our student's conversations.
        const result = await service.getConversations(student);
        // Pull out the names.
        const names = result.map((conversation) => conversation.user.name);

        // Only tutor B is in the list.
        expect(names).to.deep.equal(['Tom Tutor']);

        // Now make a brand new student who has no messages of their own.
        const newStudent = { _id: newId(), name: 'New Student', role: 'student' };
        // They still get an empty list, even though the database has other people's messages in it.
        expect(await service.getConversations(newStudent)).to.have.lengthOf(0);
    });

    // Privacy check: nothing private gets sent back with the other person.
    it('only asks for the name and role of the other person, never their email or password', async () => {
        // One conversation is enough for this check.
        addMessage(student, tutorA, 'hello', minutesAgo(5));

        // Ask for the student's conversations.
        const result = await service.getConversations(student);

        // Both populate calls only asked for 'name role'.
        expect(populateCalls).to.deep.equal([
            // The sender populate.
            { field: 'sender', fields: 'name role' },
            // The recipient populate.
            { field: 'recipient', fields: 'name role' }
        ]);
        // The other person only has an id, name and role. No email, no password.
        expect(Object.keys(result[0].user)).to.have.members(['_id', 'name', 'role']);
    });

    // Safety check: a deleted account shouldn't crash the whole list.
    it('skips a conversation when the other person no longer exists', async () => {
        // A tutor who has been deleted (they're not in our list of people).
        const deletedTutor = { _id: newId(), name: 'Gone Tutor', role: 'tutor' };
        // They sent the student a message back when they existed.
        addMessage(deletedTutor, student, 'I used to exist', minutesAgo(30));
        // The student also has a normal conversation with tutor A.
        addMessage(student, tutorA, 'hello', minutesAgo(10));

        // Ask for the student's conversations. This shouldn't throw an error.
        const result = await service.getConversations(student);

        // Only tutor A is in the list.
        expect(result).to.have.lengthOf(1);
        // Check it's tutor A.
        expect(result[0].user.name).to.equal('Tia Tutor');
    });

    // A second group of tests, to prove the Observer pattern from TBA-5 and TBA-13 still works.
    describe('TBA-18: Observer pattern is still working', () => {
        // The service has to still be the Observer subject.
        it('keeps the service as the Observer subject with its observers subscribed', () => {
            // The service is still built from the subject class (Inheritance).
            expect(service).to.be.instanceOf(MessagePublisher);
            // The spy we subscribed in beforeEach is still on the list.
            expect(service.subscriberCount).to.equal(1);
        });

        // Sending a message still tells the observers.
        it('still notifies the observers when a message is sent', async () => {
            // The student sends a message to tutor A.
            await service.sendMessage(student, tutorA._id.toString(), 'Hello Tia');

            // The spy was told exactly once.
            expect(spy.received).to.have.lengthOf(1);
            // And it was told about the right message.
            expect(spy.received[0].content).to.equal('Hello Tia');
        });

        // Looking at the list doesn't change anything, so nobody should be notified.
        it('does not notify the observers when conversations are just viewed', async () => {
            // Put a message in the fake database.
            addMessage(student, tutorA, 'an old message', minutesAgo(5));

            // View the conversations.
            await service.getConversations(student);

            // The spy wasn't told anything, because nothing was sent.
            expect(spy.received).to.have.lengthOf(0);
        });

        // The message the observers heard about is the same one that shows up in the list.
        it('shows the same message in the list that the observers were told about', async () => {
            // Send a message through the subject.
            await service.sendMessage(student, tutorB._id.toString(), 'Can we do Monday?');

            // View the conversations.
            const result = await service.getConversations(student);

            // The list's last message matches what the observer received.
            expect(result[0].lastMessage.content).to.equal(spy.received[0].content);
        });
    });
});
