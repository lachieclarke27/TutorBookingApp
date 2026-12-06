// 'expect' comes from Chai. It lets us write checks that read like English, e.g. expect(a).to.equal(b).
const { expect } = require('chai');
// Mongoose lets us make fake ids that look like real MongoDB ids.
const mongoose = require('mongoose');
// The code we're testing, plus the custom error type it throws.
const { MessageService, MessageError } = require('../services/MessageService');
// The Message model, used to test the shape of a saved message.
const Message = require('../models/Message');

// A little helper that makes a brand new fake id every time we call it.
const newId = () => new mongoose.Types.ObjectId();

// 'describe' groups related tests together under one heading.
describe('TBA-5: sending a message', () => {
    // These variables are shared by all the tests below. They get filled in before each test.
    let student;          // a fake logged-in student
    let tutor;            // a fake tutor who gets the message
    let savedMessages;    // a list where our fake database "saves" messages
    let fakeMessageModel; // a pretend Message model (so we don't need a real database)
    let fakeUserModel;    // a pretend User model
    let service;          // the MessageService we're testing

    // 'beforeEach' runs before EVERY test, so each test starts fresh and can't affect the others.
    beforeEach(() => {
        // Make a fake student and a fake tutor with their own ids.
        student = { _id: newId(), name: 'Sam Student', role: 'student' };
        tutor = { _id: newId(), name: 'Tia Tutor', role: 'tutor' };

        // Start with an empty list of saved messages.
        savedMessages = [];

        // A pretend Message model. 'create' just stores the data in our list instead of a database.
        fakeMessageModel = {
            create: async (data) => {
                // Remember what got saved so the tests can look at it later.
                savedMessages.push(data);
                // Return the data with an id, like a real database would.
                return { _id: newId(), ...data };
            }
        };

        // A pretend User model. By default, looking up any id finds our fake tutor.
        fakeUserModel = {
            findById: async () => tutor
        };

        // Build the service using the fake models instead of the real ones.
        service = new MessageService(fakeMessageModel, fakeUserModel);
    });

    // A helper that checks a call fails with a MessageError, the right status code and (optionally) the right text.
    const expectError = async (promise, statusCode, text) => {
        // 'try' runs the call that should fail.
        try {
            // Wait for the call to finish. It should NOT get past this line.
            await promise;
        } catch (error) {
            // It failed, which is what we wanted. Now check it failed the right way.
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

    // 'it' is a single test. This one checks the happy path.
    it('saves a message from a student to a tutor', async () => {
        // Send a message. The extra spaces around the text should get removed.
        const result = await service.sendMessage(student, tutor._id.toString(), '  Can you help with maths?  ');

        // Exactly one message should have been saved.
        expect(savedMessages).to.have.lengthOf(1);
        // The sender has to be the student.
        expect(result.sender).to.equal(student._id);
        // The recipient has to be the tutor.
        expect(result.recipient).to.equal(tutor._id);
        // The text should be saved without the extra spaces.
        expect(result.content).to.equal('Can you help with maths?');
    });

    // A message made of only spaces has to be rejected.
    it('rejects a message that is only spaces', async () => {
        // Try to send three spaces and expect a 400 error mentioning 'empty'.
        await expectError(service.sendMessage(student, tutor._id.toString(), '   '), 400, 'cannot be empty');
        // Nothing should have been saved.
        expect(savedMessages).to.have.lengthOf(0);
    });

    // A missing message has to be rejected too.
    it('rejects a message with no content', async () => {
        // 'undefined' means no content was given at all.
        await expectError(service.sendMessage(student, tutor._id.toString(), undefined), 400);
        // Nothing should have been saved.
        expect(savedMessages).to.have.lengthOf(0);
    });

    // A missing recipient has to be rejected.
    it('rejects a missing recipient', async () => {
        // No recipient id is given.
        await expectError(service.sendMessage(student, undefined, 'Hello'), 400, 'valid user');
    });

    // A recipient id that isn't a real id format has to be rejected.
    it('rejects an invalid recipient id', async () => {
        // 'not-an-id' isn't the shape of a MongoDB id.
        await expectError(service.sendMessage(student, 'not-an-id', 'Hello'), 400, 'valid user');
    });

    // An id that looks valid but matches nobody should give a 404.
    it('returns 404 when the recipient does not exist', async () => {
        // Make the fake User model find nobody.
        fakeUserModel.findById = async () => null;
        // Expect a 404 error saying the user wasn't found.
        await expectError(service.sendMessage(student, newId().toString(), 'Hello'), 404, 'not found');
        // Nothing should have been saved.
        expect(savedMessages).to.have.lengthOf(0);
    });
});

// A second group of tests, checking the Message model itself.
describe('TBA-5: Message model', () => {
    // A message with nothing filled in has to fail validation.
    it('requires a sender, a recipient and content', () => {
        // 'validateSync' checks the rules and gives back any problems it found.
        const problems = new Message({}).validateSync();

        // Each required field should show up as a problem.
        expect(problems.errors.sender).to.exist;
        expect(problems.errors.recipient).to.exist;
        expect(problems.errors.content).to.exist;
    });

    // A new message should start off unread.
    it('starts as unread', () => {
        // Build a message with all the required bits.
        const message = new Message({ sender: newId(), recipient: newId(), content: 'Hello' });

        // The 'read' flag should default to false.
        expect(message.read).to.equal(false);
    });
});
