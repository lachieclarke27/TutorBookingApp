// 'expect' comes from Chai. It lets us write checks that read like English.
const { expect } = require('chai');
// Mongoose lets us make fake ids that look like real MongoDB ids.
const mongoose = require('mongoose');
// The service and the error type we're testing.
const { MessageService, MessageError } = require('../services/MessageService');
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
describe('TBA-41: full conversation history between tutors and students', () => {
    // These variables are shared by all the tests below. They get filled in before each test.
    let student;          // the fake student
    let otherStudent;     // a second student, to check their chats never show up
    let tutor;            // the fake tutor
    let otherTutor;       // a second tutor, to check their chats never show up
    let people;           // everyone who exists in our fake database
    let storedMessages;   // the list our fake database "saves" messages into
    let findCalls;        // remembers the searches the service asked the database to do
    let fakeMessageModel; // a pretend Message model (so we don't need a real database)
    let fakeUserModel;    // a pretend User model
    let service;          // the MessageService we're testing
    let spy;              // a fake observer so we can see if observers get told

    // A helper that puts a message straight into the fake database with a time we choose.
    const addMessage = (from, to, content, whenSent) => {
        // Save the raw message, with ids for the sender and recipient (like the real database does).
        storedMessages.push({ _id: newId(), sender: from._id, recipient: to._id, content, createdAt: whenSent });
    };

    // A helper that pulls just the message texts out of a history, so the checks are easy to read.
    const texts = (history) => history.messages.map((message) => message.content);

    // 'beforeEach' runs before EVERY test, so each test starts fresh and can't affect the others.
    beforeEach(() => {
        // Make a fake student. The email and password are in here so we can check they never leak out.
        student = { _id: newId(), name: 'Sam Student', role: 'student', email: 'sam@test.com', password: 'secret1' };
        // Make a second student.
        otherStudent = { _id: newId(), name: 'Sue Student', role: 'student', email: 'sue@test.com', password: 'secret2' };
        // Make a tutor.
        tutor = { _id: newId(), name: 'Tia Tutor', role: 'tutor', email: 'tia@test.com', password: 'secret3' };
        // Make a second tutor.
        otherTutor = { _id: newId(), name: 'Tom Tutor', role: 'tutor', email: 'tom@test.com', password: 'secret4' };
        // Put everyone in one list, which is our pretend list of users in the database.
        people = [student, otherStudent, tutor, otherTutor];

        // Start with no saved messages and no searches.
        storedMessages = [];
        // Start with an empty list of searches.
        findCalls = [];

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
            // The pretend 'find' method. It takes the search the service asked for and gives back the matching messages.
            find: async (query) => {
                // Remember the search so a test can check it later.
                findCalls.push(query);
                // Keep only the messages that match one of the '$or' conditions.
                return storedMessages.filter((message) =>
                    // 'some' is true if at least one condition matches.
                    query.$or.some((condition) =>
                        // A condition matches when every field in it equals the message's value for that field.
                        Object.entries(condition).every(([field, value]) => String(message[field]) === String(value))
                    )
                );
            }
        };

        // A pretend User model. It looks through our fake people for a matching id.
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

    // The bug: only the last message was showing. The whole history should come back.
    it('shows every message in the conversation, not just the last one', async () => {
        // Four messages going back and forth.
        addMessage(student, tutor, 'message 1', minutesAgo(40));
        // The tutor replies.
        addMessage(tutor, student, 'message 2', minutesAgo(30));
        // The student writes again.
        addMessage(student, tutor, 'message 3', minutesAgo(20));
        // And the tutor replies again.
        addMessage(tutor, student, 'message 4', minutesAgo(10));

        // Ask for the student's history with the tutor.
        const history = await service.getConversationHistory(student, tutor._id.toString());

        // All four messages come back.
        expect(history.messages).to.have.lengthOf(4);
        // And they're the right ones.
        expect(texts(history)).to.deep.equal(['message 1', 'message 2', 'message 3', 'message 4']);
    });

    // The exact thing that was reported: send a second message and the first one should still be there.
    it('still shows the first message after a second message is sent', async () => {
        // The student sends the first message through the real sendMessage method.
        await service.sendMessage(student, tutor._id.toString(), 'first message');
        // The tutor replies.
        await service.sendMessage(tutor, student._id.toString(), 'second message');
        // The student sends another one.
        await service.sendMessage(student, tutor._id.toString(), 'third message');

        // The student looks at the conversation.
        const studentView = await service.getConversationHistory(student, tutor._id.toString());
        // The tutor looks at the conversation.
        const tutorView = await service.getConversationHistory(tutor, student._id.toString());

        // The student sees all three messages.
        expect(texts(studentView)).to.deep.equal(['first message', 'second message', 'third message']);
        // The tutor sees all three messages too.
        expect(texts(tutorView)).to.deep.equal(['first message', 'second message', 'third message']);
    });

    // A chat reads from the top (oldest) to the bottom (newest).
    it('puts the messages in order, oldest first', async () => {
        // I add these in a mixed up order on purpose, to prove the service does the sorting.
        addMessage(student, tutor, 'third', minutesAgo(5));
        // The oldest one.
        addMessage(student, tutor, 'first', minutesAgo(30));
        // The one in the middle.
        addMessage(tutor, student, 'second', minutesAgo(15));

        // Ask for the history.
        const history = await service.getConversationHistory(student, tutor._id.toString());

        // They come back oldest first.
        expect(texts(history)).to.deep.equal(['first', 'second', 'third']);
    });

    // Each message needs the text, the time sent, and who sent it.
    it('gives each message its text, when it was sent and whether I sent it', async () => {
        // Work out the time of the tutor's message so we can check for it.
        const sentAt = minutesAgo(10);
        // The student writes first.
        addMessage(student, tutor, 'from the student', minutesAgo(20));
        // The tutor replies.
        addMessage(tutor, student, 'from the tutor', sentAt);

        // Ask for the student's history.
        const history = await service.getConversationHistory(student, tutor._id.toString());

        // The student's own message is marked as sent by me.
        expect(history.messages[0].sentByMe).to.equal(true);
        // The tutor's message is not.
        expect(history.messages[1].sentByMe).to.equal(false);
        // The tutor's message has its text...
        expect(history.messages[1].content).to.equal('from the tutor');
        // ...and the time it was sent.
        expect(history.messages[1].createdAt).to.equal(sentAt);
        // Every message has an id the page can use.
        expect(history.messages[0]._id).to.exist;
    });

    // The tutor sees the same conversation, but from their side.
    it('shows the same conversation to the tutor, with the sides flipped', async () => {
        // The student writes first.
        addMessage(student, tutor, 'question', minutesAgo(20));
        // The tutor replies.
        addMessage(tutor, student, 'answer', minutesAgo(10));

        // Ask for the history from both sides.
        const studentView = await service.getConversationHistory(student, tutor._id.toString());
        // The tutor's view.
        const tutorView = await service.getConversationHistory(tutor, student._id.toString());

        // Both see the same two messages.
        expect(texts(tutorView)).to.deep.equal(texts(studentView));
        // The student sent the first one, so it's "mine" for the student and not for the tutor.
        expect(studentView.messages.map((message) => message.sentByMe)).to.deep.equal([true, false]);
        // And the other way round for the tutor.
        expect(tutorView.messages.map((message) => message.sentByMe)).to.deep.equal([false, true]);
    });

    // Other conversations must never leak into this one.
    it('only includes messages between these two people', async () => {
        // The conversation we're asking for.
        addMessage(student, tutor, 'between Sam and Tia', minutesAgo(30));
        // Sam talking to a different tutor.
        addMessage(student, otherTutor, 'between Sam and Tom', minutesAgo(20));
        // A different student talking to Tia.
        addMessage(otherStudent, tutor, 'between Sue and Tia', minutesAgo(10));
        // Two other people talking to each other.
        addMessage(otherStudent, otherTutor, 'between Sue and Tom', minutesAgo(5));

        // Ask for Sam's history with Tia.
        const history = await service.getConversationHistory(student, tutor._id.toString());

        // Only the Sam and Tia message is in there.
        expect(texts(history)).to.deep.equal(['between Sam and Tia']);
    });

    // This checks the search itself, which is what keeps other people's messages out.
    it('only searches for messages going between the two people', async () => {
        // Ask for the history.
        await service.getConversationHistory(student, tutor._id.toString());

        // The service searched exactly once...
        expect(findCalls).to.have.lengthOf(1);
        // ...and the search was "I sent it to them OR they sent it to me", nothing wider.
        expect(findCalls[0]).to.deep.equal({
            // The two directions.
            $or: [
                // From me to them.
                { sender: student._id, recipient: tutor._id },
                // From them to me.
                { sender: tutor._id, recipient: student._id }
            ]
        });
    });

    // The page shows who the conversation is with, but nothing private about them.
    it('says who the conversation is with, without their email or password', async () => {
        // Ask for the history.
        const history = await service.getConversationHistory(student, tutor._id.toString());

        // The other person's name and role are there.
        expect(history.user.name).to.equal('Tia Tutor');
        // Their role is there.
        expect(history.user.role).to.equal('tutor');
        // Their id is there.
        expect(history.user._id).to.equal(tutor._id);
        // Nothing else (no email, no password) comes with them.
        expect(Object.keys(history.user)).to.have.members(['_id', 'name', 'role']);
    });

    // Two people who haven't talked yet should get an empty list, not an error.
    it('gives back an empty list when the two people have not messaged yet', async () => {
        // Nobody has messaged anybody. Ask for the history.
        const history = await service.getConversationHistory(student, tutor._id.toString());

        // It's a proper list...
        expect(history.messages).to.be.an('array');
        // ...and it's empty.
        expect(history.messages).to.have.lengthOf(0);
        // But we still know who the conversation is with, so the page can show their name.
        expect(history.user.name).to.equal('Tia Tutor');
    });

    // A little helper for the error tests below. It runs something that should fail and hands back the error.
    const expectError = async (promise) => {
        // 'try' = have a go, 'catch' = grab the error it throws.
        try {
            // Wait for the promise. If it works, that's a failure for these tests.
            await promise;
        } catch (error) {
            // Hand the error back so the test can check it.
            return error;
        }
        // If we got here nothing was thrown, so fail the test on purpose.
        throw new Error('Expected an error but nothing was thrown');
    };

    // Error check: the id has to look like a real id.
    it('returns 400 when the user id is not a valid id', async () => {
        // Ask for the history with an id that isn't shaped like a MongoDB id.
        const error = await expectError(service.getConversationHistory(student, 'not-an-id'));

        // It's one of our own errors, with the 400 (bad request) status.
        expect(error).to.be.instanceOf(MessageError);
        // The status code is 400.
        expect(error.statusCode).to.equal(400);
        // The message asks for a valid user.
        expect(error.message).to.include('valid user');
    });

    // Error check: a missing id is a 400 too.
    it('returns 400 when there is no user id at all', async () => {
        // Ask for the history with nothing.
        const error = await expectError(service.getConversationHistory(student, undefined));

        // The status code is 400.
        expect(error.statusCode).to.equal(400);
    });

    // Error check: the other person has to exist.
    it('returns 404 when the other user does not exist', async () => {
        // A well-formed id that no user has.
        const error = await expectError(service.getConversationHistory(student, newId().toString()));

        // The status code is 404.
        expect(error.statusCode).to.equal(404);
        // The message says the user wasn't found.
        expect(error.message).to.include('not found');
    });

    // A second group of tests, to prove the Observer pattern from the earlier tickets still works.
    describe('TBA-41: Observer pattern is still working', () => {
        // The service has to still be the Observer subject.
        it('keeps the service as the Observer subject with its observers subscribed', () => {
            // The service is still built from the subject class (Inheritance).
            expect(service).to.be.instanceOf(MessagePublisher);
            // The spy we subscribed in beforeEach is still on the list.
            expect(service.subscriberCount).to.equal(1);
        });

        // Sending a message still tells the observers, and the history shows what they heard about.
        it('still notifies the observers on every send, and the history shows those same messages', async () => {
            // The student sends two messages.
            await service.sendMessage(student, tutor._id.toString(), 'hello');
            // The second message.
            await service.sendMessage(student, tutor._id.toString(), 'hello again');

            // The spy was told about both, in order.
            expect(spy.received.map((message) => message.content)).to.deep.equal(['hello', 'hello again']);

            // The history shows the same two messages.
            const history = await service.getConversationHistory(student, tutor._id.toString());
            // They match what the observers heard.
            expect(texts(history)).to.deep.equal(spy.received.map((message) => message.content));
        });

        // Looking at the history doesn't change anything, so nobody should be notified.
        it('does not notify the observers when the history is just viewed', async () => {
            // Put a message in the fake database.
            addMessage(student, tutor, 'an old message', minutesAgo(5));

            // View the history.
            await service.getConversationHistory(student, tutor._id.toString());

            // The spy wasn't told anything, because nothing was sent.
            expect(spy.received).to.have.lengthOf(0);
        });
    });
});
