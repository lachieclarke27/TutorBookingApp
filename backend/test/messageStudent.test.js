// 'expect' comes from Chai. It lets us write checks that read like English.
const { expect } = require('chai');
// Mongoose lets us make fake ids that look like real MongoDB ids.
const mongoose = require('mongoose');
// The service we're testing, plus the custom error type it throws.
const { MessageService, MessageError } = require('../services/MessageService');
// The Message model, used to check that a time sent gets saved.
const Message = require('../models/Message');
// The base observer class and the two real observers (the Observer pattern from TBA-5).
const { MessageObserver, MessageLogger, RecipientNotifier } = require('../observers/MessageObservers');

// A little helper that makes a brand new fake id every time we call it.
const newId = () => new mongoose.Types.ObjectId();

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
describe('TBA-13: tutor sends a message to a student', () => {
    // These variables are shared by all the tests below. They get filled in before each test.
    let tutor;            // a fake logged-in tutor
    let student;          // a fake student who gets the message
    let otherTutor;       // a second tutor, for the same-role test
    let otherStudent;     // a second student, for the same-role test
    let savedMessages;    // a list where our fake database "saves" messages
    let fakeMessageModel; // a pretend Message model (so we don't need a real database)
    let fakeUserModel;    // a pretend User model
    let service;          // the MessageService we're testing
    let spy;              // a fake observer so we can see if observers get told

    // 'beforeEach' runs before EVERY test, so each test starts fresh and can't affect the others.
    beforeEach(() => {
        // Make a fake tutor with their own id and role.
        tutor = { _id: newId(), name: 'Tia Tutor', role: 'tutor' };
        // Make a fake student.
        student = { _id: newId(), name: 'Sam Student', role: 'student' };
        // Make a second tutor, so we can test tutor-to-tutor.
        otherTutor = { _id: newId(), name: 'Tom Tutor', role: 'tutor' };
        // Make a second student, so we can test student-to-student.
        otherStudent = { _id: newId(), name: 'Sue Student', role: 'student' };

        // Start with an empty list of saved messages.
        savedMessages = [];

        // A pretend Message model. 'create' stores the data in our list instead of a database.
        fakeMessageModel = {
            // The pretend 'create' method, which takes the data to save.
            create: async (data) => {
                // Remember what got saved so the tests can look at it later.
                savedMessages.push(data);
                // Return the data with an id, like a real database would.
                return { _id: newId(), ...data };
            }
        };

        // A pretend User model. It looks through our four fake people for a matching id.
        fakeUserModel = {
            // The pretend 'findById' method, which takes the id to look for.
            findById: async (id) => {
                // Put everyone in one list so we can search it.
                const everyone = [tutor, student, otherTutor, otherStudent];
                // Return the matching person, or null if nobody matches (like the real database does).
                return everyone.find((person) => String(person._id) === String(id)) || null;
            }
        };

        // Build the service using the fake models instead of the real ones.
        service = new MessageService(fakeMessageModel, fakeUserModel);

        // Make the spy observer so we can check later whether the observers got told.
        spy = new SpyObserver();
        // Subscribe the spy to the service.
        service.subscribe(spy);
    });

    // A helper that checks a call fails with a MessageError, the right status code and (optionally) the right text.
    const expectError = async (promise, statusCode, text) => {
        // 'try' runs the call that should fail.
        try {
            // Wait for the call to finish. It should NOT get past this line.
            await promise;
        } catch (error) {
            // It failed, which is what we wanted. First check it's our own kind of error.
            expect(error).to.be.instanceOf(MessageError);
            // The status code has to match.
            expect(error.statusCode).to.equal(statusCode);
            // If we gave some text, the error message has to contain it.
            if (text) expect(error.message).to.include(text);
            // The test passed, so stop here.
            return;
        }
        // If we get to this line, the call did NOT fail, so the test fails.
        throw new Error('Expected the call to fail, but it worked');
    };

    // AC 1: a tutor who is logged in can send a message to a student (saved with the right sender and recipient).
    it('saves a message from a tutor to a student with the right sender and recipient', async () => {
        // The tutor sends a message. The extra spaces around the text should get removed.
        const result = await service.sendMessage(tutor, student._id.toString(), '  Are you free on Friday?  ');

        // Exactly one message should have been saved.
        expect(savedMessages).to.have.lengthOf(1);
        // The sender has to be the tutor.
        expect(result.sender).to.equal(tutor._id);
        // The recipient has to be the student.
        expect(result.recipient).to.equal(student._id);
        // The text should be saved without the extra spaces.
        expect(result.content).to.equal('Are you free on Friday?');
    });

    // The direction from TBA-5 has to keep working, so a student can still message a tutor.
    it('still lets a student send a message to a tutor', async () => {
        // The student sends a message to the tutor.
        const result = await service.sendMessage(student, tutor._id.toString(), 'Yes, Friday works');

        // The sender is now the student.
        expect(result.sender).to.equal(student._id);
        // And the recipient is the tutor.
        expect(result.recipient).to.equal(tutor._id);
    });

    // Extra check: the time a message was sent. The real timestamp is added by the database model.
    it('is set up to save the time a message was sent', () => {
        // 'timestamps: true' on the model makes Mongoose add 'createdAt' to every message.
        expect(Message.schema.options.timestamps).to.equal(true);
        // So the model should have a createdAt field in its list of fields.
        expect(Message.schema.path('createdAt')).to.exist;
    });

    // AC 2: tutors can't message themselves or other tutors (RULE 4 and RULE 5 in the service).
    it('rejects a tutor sending a message to themselves', async () => {
        // The tutor puts their own id as the recipient, so expect a 400 error.
        await expectError(service.sendMessage(tutor, tutor._id.toString(), 'Hello me'), 400, 'yourself');
        // Nothing should have been saved.
        expect(savedMessages).to.have.lengthOf(0);
    });

    // Tutor to tutor should be blocked.
    it('rejects a tutor sending a message to another tutor', async () => {
        // Both people are tutors, so expect a 403 error.
        await expectError(service.sendMessage(tutor, otherTutor._id.toString(), 'Hi'), 403, 'different role');
        // Nothing should have been saved.
        expect(savedMessages).to.have.lengthOf(0);
    });

    // Extra check: the same role rule blocks student to student too.
    it('rejects a student sending a message to another student', async () => {
        // Both people are students, so expect a 403 error.
        await expectError(service.sendMessage(student, otherStudent._id.toString(), 'Hi'), 403, 'different role');
        // Nothing should have been saved.
        expect(savedMessages).to.have.lengthOf(0);
    });

    // The old rules should still work for a tutor too.
    it('still rejects an empty message from a tutor', async () => {
        // Only spaces, so expect a 400 error.
        await expectError(service.sendMessage(tutor, student._id.toString(), '   '), 400, 'cannot be empty');
    });

    // AC 3: if the recipient doesn't exist, the API returns a 404.
    it('returns 404 when the recipient does not exist', async () => {
        // A well-formed id that none of our fake people have.
        await expectError(service.sendMessage(tutor, newId().toString(), 'Hello'), 404, 'not found');
    });
});

// A second group of tests, checking that this ticket still follows the Observer pattern.
describe('TBA-13: Observer pattern with a tutor sending the message', () => {
    // Same fake people and fake database as above, but a bit smaller.
    let tutor;        // a fake tutor
    let student;      // a fake student
    let otherTutor;   // a second tutor
    let service;      // the service we're testing
    let spy;          // a fake observer that remembers what it's told

    // Fresh setup before every test.
    beforeEach(() => {
        // Make the fake tutor.
        tutor = { _id: newId(), name: 'Tia Tutor', role: 'tutor' };
        // Make the fake student.
        student = { _id: newId(), name: 'Sam Student', role: 'student' };
        // Make the second tutor.
        otherTutor = { _id: newId(), name: 'Tom Tutor', role: 'tutor' };

        // A fake Message model that just returns what it's given, plus an id.
        const fakeMessageModel = { create: async (data) => ({ _id: newId(), ...data }) };
        // A fake User model that finds people by id.
        const fakeUserModel = {
            // Look through our three fake people and return the match, or null if there isn't one.
            findById: async (id) => [tutor, student, otherTutor].find((p) => String(p._id) === String(id)) || null
        };

        // Build the service using the fake models.
        service = new MessageService(fakeMessageModel, fakeUserModel);
        // Make the spy observer.
        spy = new SpyObserver();
        // Subscribe the spy to the service.
        service.subscribe(spy);
    });

    // The happy path: the observers should hear about it.
    it('tells the observers when a tutor sends a message to a student', async () => {
        // The tutor sends a valid message.
        const saved = await service.sendMessage(tutor, student._id.toString(), 'See you Friday');

        // The spy should have been told exactly once.
        expect(spy.received).to.have.lengthOf(1);
        // And it should have been given the very same saved message.
        expect(spy.received[0]).to.equal(saved);
    });

    // A blocked message should NOT reach the observers.
    it('does not tell the observers when a tutor messages themselves', async () => {
        // Try to send to yourself. It should get rejected.
        try {
            // This line should throw an error.
            await service.sendMessage(tutor, tutor._id.toString(), 'Hello me');
        } catch (error) {
            // We expect the error, so there's nothing to do here.
        }

        // Nothing was sent, so nobody should have been told.
        expect(spy.received).to.have.lengthOf(0);
    });

    // Same idea for two tutors.
    it('does not tell the observers when two tutors try to message each other', async () => {
        // Try to send between two tutors. It should get rejected.
        try {
            // This line should throw an error.
            await service.sendMessage(tutor, otherTutor._id.toString(), 'Hi');
        } catch (error) {
            // We expect the error, so there's nothing to do here.
        }

        // Nothing was sent, so nobody should have been told.
        expect(spy.received).to.have.lengthOf(0);
    });

    // The real observers should do their jobs too.
    it('the real observers write their lines when a tutor messages a student', async () => {
        // A list for what the logger writes, instead of the real console.
        const loggerLines = [];
        // A list for what the notifier writes.
        const notifierLines = [];
        // Subscribe a real MessageLogger that writes into our list.
        service.subscribe(new MessageLogger((line) => loggerLines.push(line)));
        // Subscribe a real RecipientNotifier that writes into our other list.
        service.subscribe(new RecipientNotifier((line) => notifierLines.push(line)));

        // The tutor sends a message to the student.
        await service.sendMessage(tutor, student._id.toString(), 'See you Friday');

        // The logger should have written exactly one line.
        expect(loggerLines).to.have.lengthOf(1);
        // That line should name the tutor as the sender.
        expect(loggerLines[0]).to.include(tutor._id.toString());
        // And it should name the student as the recipient.
        expect(loggerLines[0]).to.include(student._id.toString());
        // The message text must never be written to the log.
        expect(loggerLines[0]).to.not.include('Friday');
        // The notifier should have written exactly one line.
        expect(notifierLines).to.have.lengthOf(1);
        // That line should name the student, since they're the one getting the message.
        expect(notifierLines[0]).to.include(student._id.toString());
    });
});
