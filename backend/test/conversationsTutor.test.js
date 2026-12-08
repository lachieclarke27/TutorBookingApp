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
describe('TBA-25: view my conversations as a tutor', () => {
    // These variables are shared by all the tests below. They get filled in before each test.
    let tutor;            // the fake logged-in tutor
    let otherTutor;       // a second tutor, to check we never show someone else's conversations
    let studentA;         // three fake students for the tutor to talk to
    let studentB;         // the second student
    let studentC;         // the third student
    let people;           // everyone who exists in our fake database
    let storedMessages;   // the list our fake database "saves" messages into
    let populateCalls;    // remembers what the service asked 'populate' for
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
        // Make a fake tutor. The email and password are in here so we can check they never leak out.
        tutor = { _id: newId(), name: 'Tia Tutor', role: 'tutor', email: 'tia@test.com', password: 'secret1' };
        // Make a second tutor.
        otherTutor = { _id: newId(), name: 'Tom Tutor', role: 'tutor', email: 'tom@test.com', password: 'secret2' };
        // Make the three students.
        studentA = { _id: newId(), name: 'Sam Student', role: 'student', email: 'sam@test.com', password: 'secret3' };
        // The second student.
        studentB = { _id: newId(), name: 'Sue Student', role: 'student', email: 'sue@test.com', password: 'secret4' };
        // The third student.
        studentC = { _id: newId(), name: 'Sid Student', role: 'student', email: 'sid@test.com', password: 'secret5' };
        // Put everyone in one list, which is our pretend list of users in the database.
        people = [tutor, otherTutor, studentA, studentB, studentC];

        // Start with no saved messages, no populate calls and no searches.
        storedMessages = [];
        // Start with an empty list of populate calls.
        populateCalls = [];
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
            // The pretend 'find' method (used when we list conversations). It takes the search the service asked for.
            find: (query) => {
                // Remember the search so a test can check it later.
                findCalls.push(query);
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

    // AC 1: the list shows each student's name, their last message and the time it was sent.
    it('shows the student name, the last message and when it was sent', async () => {
        // Work out the time the last message was sent, so we can check for it later.
        const sentAt = minutesAgo(10);
        // The student writes first, a while ago.
        addMessage(studentA, tutor, 'Hi Tia, are you free on Friday?', minutesAgo(30));
        // Then the tutor replies. This is the LAST message.
        addMessage(tutor, studentA, 'Yes, Friday works', sentAt);

        // Ask the service for the tutor's conversations.
        const result = await service.getConversations(tutor);

        // There's one conversation, because there's only one student.
        expect(result).to.have.lengthOf(1);
        // It shows the student's name.
        expect(result[0].user.name).to.equal('Sam Student');
        // It carries the student's id too, so the page can link to them.
        expect(result[0].user._id).to.equal(studentA._id);
        // The other person is a student, not another tutor.
        expect(result[0].user.role).to.equal('student');
        // It shows the LAST message, not the first one.
        expect(result[0].lastMessage.content).to.equal('Yes, Friday works');
        // It shows when that last message was sent.
        expect(result[0].lastMessage.createdAt).to.equal(sentAt);
    });

    // AC 1: a student only gets one row, however many messages there are.
    it('shows one row per student even when there are lots of messages', async () => {
        // Three messages with student A.
        addMessage(studentA, tutor, 'one', minutesAgo(40));
        // The second one.
        addMessage(tutor, studentA, 'two', minutesAgo(30));
        // The third one.
        addMessage(studentA, tutor, 'three', minutesAgo(20));
        // One message with student B.
        addMessage(studentB, tutor, 'hello Tia', minutesAgo(10));

        // Ask the service for the tutor's conversations.
        const result = await service.getConversations(tutor);

        // Two students, so two rows (not four).
        expect(result).to.have.lengthOf(2);
    });

    // AC 1: the page needs to know who sent the last message so it can say "You:".
    it('says whether I sent the last message or the student did', async () => {
        // Student A sent the last message in their conversation.
        addMessage(tutor, studentA, 'Question?', minutesAgo(20));
        // The student's reply is the last one.
        addMessage(studentA, tutor, 'Answer!', minutesAgo(15));
        // I (the tutor) sent the last message in student B's conversation.
        addMessage(studentB, tutor, 'Hello', minutesAgo(10));
        // My reply is the last one.
        addMessage(tutor, studentB, 'Hi back', minutesAgo(5));

        // Ask the service for the tutor's conversations (student B is newest, so first).
        const result = await service.getConversations(tutor);

        // Student B's last message was sent by me, the tutor.
        expect(result[0].lastMessage.sentByMe).to.equal(true);
        // Student A's last message was sent by the student.
        expect(result[1].lastMessage.sentByMe).to.equal(false);
    });

    // Extra check: the same newest-first order as the student's list (TBA-18).
    it('puts the most recent conversation at the top', async () => {
        // I add these in a mixed up order on purpose, to prove the service does the sorting.
        // Student C's last message was 20 minutes ago.
        addMessage(studentC, tutor, 'from Sid', minutesAgo(20));
        // Student A's last message was 50 minutes ago.
        addMessage(studentA, tutor, 'from Sam', minutesAgo(50));
        // Student B's last message was 5 minutes ago, so this should be at the top.
        addMessage(studentB, tutor, 'from Sue', minutesAgo(5));

        // Ask the service for the tutor's conversations.
        const result = await service.getConversations(tutor);

        // Pull out just the names so the check is easy to read.
        const names = result.map((conversation) => conversation.user.name);
        // Newest first: Sue (5 min), then Sid (20 min), then Sam (50 min).
        expect(names).to.deep.equal(['Sue Student', 'Sid Student', 'Sam Student']);
    });

    // AC 2: tutors only see conversations they're part of.
    it('only shows each tutor their own conversations', async () => {
        // Student A is talking to our tutor.
        addMessage(studentA, tutor, 'for Tia', minutesAgo(10));
        // Student B is talking to the OTHER tutor. Our tutor shouldn't see this.
        addMessage(studentB, otherTutor, 'for Tom', minutesAgo(5));

        // Ask for each tutor's conversations.
        const tiaList = await service.getConversations(tutor);
        // And the other tutor's.
        const tomList = await service.getConversations(otherTutor);

        // Tia only sees Sam.
        expect(tiaList.map((conversation) => conversation.user.name)).to.deep.equal(['Sam Student']);
        // Tom only sees Sue.
        expect(tomList.map((conversation) => conversation.user.name)).to.deep.equal(['Sue Student']);
    });

    // AC 2: the same student can talk to two tutors, and the tutors still can't see each other's messages.
    it('does not mix a student\'s chat with another tutor into my conversation', async () => {
        // Student A messaged our tutor a long time ago.
        addMessage(studentA, tutor, 'for Tia', minutesAgo(60));
        // Student A messaged the other tutor very recently.
        addMessage(studentA, otherTutor, 'for Tom', minutesAgo(1));

        // Ask for our tutor's conversations.
        const result = await service.getConversations(tutor);

        // There's still just one row.
        expect(result).to.have.lengthOf(1);
        // And it shows the message sent to ME, not the newer one sent to the other tutor.
        expect(result[0].lastMessage.content).to.equal('for Tia');
    });

    // AC 2: this checks the search itself. It should only ask for messages where the tutor is the sender or the recipient.
    it('only searches for messages where the tutor is the sender or the recipient', async () => {
        // Ask for the tutor's conversations.
        await service.getConversations(tutor);

        // The service searched exactly once...
        expect(findCalls).to.have.lengthOf(1);
        // ...and the search was "sender is the tutor OR recipient is the tutor", nothing wider.
        expect(findCalls[0]).to.deep.equal({ $or: [{ sender: tutor._id }, { recipient: tutor._id }] });
    });

    // Privacy check: nothing private about the student gets sent back.
    it('only asks for the name and role of the student, never their email or password', async () => {
        // One conversation is enough for this check.
        addMessage(studentA, tutor, 'hello', minutesAgo(5));

        // Ask for the tutor's conversations.
        const result = await service.getConversations(tutor);

        // Both populate calls only asked for 'name role'.
        expect(populateCalls).to.deep.equal([
            // The sender populate.
            { field: 'sender', fields: 'name role' },
            // The recipient populate.
            { field: 'recipient', fields: 'name role' }
        ]);
        // The student only has an id, name and role. No email, no password.
        expect(Object.keys(result[0].user)).to.have.members(['_id', 'name', 'role']);
    });

    // AC 3: a tutor with no messages gets an empty list, not an error, so the page can show a friendly message.
    it('gives back an empty list when the tutor has no messages yet', async () => {
        // The fake database has no messages at all.
        const result = await service.getConversations(tutor);

        // It's a proper list...
        expect(result).to.be.an('array');
        // ...and it's empty.
        expect(result).to.have.lengthOf(0);
    });

    // AC 3: other people's messages don't count as the tutor's messages.
    it('gives an empty list to a tutor with no messages even when other tutors have some', async () => {
        // The other tutor has a conversation, but ours has none.
        addMessage(studentA, otherTutor, 'for Tom', minutesAgo(5));

        // Our tutor's list is empty...
        expect(await service.getConversations(tutor)).to.have.lengthOf(0);
        // ...while the other tutor's list has their one conversation.
        expect(await service.getConversations(otherTutor)).to.have.lengthOf(1);
    });

    // Safety check: a deleted account shouldn't crash the whole list.
    it('skips a conversation when the student no longer exists', async () => {
        // A student who has been deleted (they're not in our list of people).
        const deletedStudent = { _id: newId(), name: 'Gone Student', role: 'student' };
        // They sent the tutor a message back when they existed.
        addMessage(deletedStudent, tutor, 'I used to exist', minutesAgo(30));
        // The tutor also has a normal conversation with student A.
        addMessage(studentA, tutor, 'hello', minutesAgo(10));

        // Ask for the tutor's conversations. This shouldn't throw an error.
        const result = await service.getConversations(tutor);

        // Only student A is in the list.
        expect(result).to.have.lengthOf(1);
        // Check it's student A.
        expect(result[0].user.name).to.equal('Sam Student');
    });

    // A second group of tests, to prove the Observer pattern from TBA-5, TBA-13 and TBA-18 still works.
    describe('TBA-25: Observer pattern is still working', () => {
        // The service has to still be the Observer subject.
        it('keeps the service as the Observer subject with its observers subscribed', () => {
            // The service is still built from the subject class (Inheritance).
            expect(service).to.be.instanceOf(MessagePublisher);
            // The spy we subscribed in beforeEach is still on the list.
            expect(service.subscriberCount).to.equal(1);
        });

        // A tutor sending a message still tells the observers.
        it('still notifies the observers when a tutor sends a message', async () => {
            // The tutor sends a message to student A.
            await service.sendMessage(tutor, studentA._id.toString(), 'Hello Sam');

            // The spy was told exactly once.
            expect(spy.received).to.have.lengthOf(1);
            // And it was told about the right message.
            expect(spy.received[0].content).to.equal('Hello Sam');
        });

        // Looking at the list doesn't change anything, so nobody should be notified.
        it('does not notify the observers when a tutor just views their conversations', async () => {
            // Put a message in the fake database.
            addMessage(studentA, tutor, 'an old message', minutesAgo(5));

            // View the conversations.
            await service.getConversations(tutor);

            // The spy wasn't told anything, because nothing was sent.
            expect(spy.received).to.have.lengthOf(0);
        });

        // The message the observers heard about is the same one that shows up in the tutor's list.
        it('shows the same message in the list that the observers were told about', async () => {
            // The tutor sends a message through the subject.
            await service.sendMessage(tutor, studentB._id.toString(), 'Can we do Monday?');

            // View the conversations.
            const result = await service.getConversations(tutor);

            // The list's last message matches what the observer received.
            expect(result[0].lastMessage.content).to.equal(spy.received[0].content);
            // And the row says the tutor sent it.
            expect(result[0].lastMessage.sentByMe).to.equal(true);
        });
    });
});
