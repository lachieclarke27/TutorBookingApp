// 'expect' comes from Chai. It lets us write checks that read like English, e.g. expect(a).to.equal(b).
const { expect } = require('chai');
// Mongoose lets us make fake ids that look like real MongoDB ids.
const mongoose = require('mongoose');
// The service we're testing.
const { NotificationService } = require('../services/NotificationService');
// The base channel class and the two real channels (the strategies).
const { NotificationChannel, InAppChannel, EmailChannel } = require('../notifications/NotificationChannels');

// A little helper that makes a brand new fake id every time we call it.
const newId = () => new mongoose.Types.ObjectId();

// 'describe' groups related tests together under one heading.
describe('TBA-64: NotificationService and notification channels', () => {
    // These variables are shared by all the tests below. They get filled in before each test.
    let tutor;                // a fake tutor who receives the notification
    let bookingId;             // a fake booking id the notification is about
    let fakeUserModel;         // a pretend User model
    let logs;                  // a list where the logger "writes" its lines
    let logger;                // a function that pushes into 'logs' instead of using console.error
    let savedNotifications;    // a list where our fake database "saves" in-app notifications
    let fakeNotificationModel; // a pretend Notification model
    let sentEmails;            // a list where our fake transporter "sends" emails
    let fakeTransporter;       // a pretend transporter that always succeeds
    let brokenTransporter;     // a pretend transporter that always fails
    let inAppChannel;          // a real InAppChannel wired up to the fake model
    let emailChannel;          // a real EmailChannel wired up to the working fake transporter
    let brokenEmailChannel;    // a real EmailChannel wired up to the broken fake transporter

    // 'beforeEach' runs before EVERY test, so each test starts fresh and can't affect the others.
    beforeEach(() => {
        // Make a fake tutor with their own id and a real-looking email.
        tutor = { _id: newId(), name: 'Tia Tutor', email: 'tia@example.com' };
        // Make a fake booking id. We don't need a real Booking document for these tests.
        bookingId = newId();

        // A pretend User model. By default, looking up any id finds our fake tutor.
        fakeUserModel = { findById: async () => tutor };

        // Start with an empty list of log lines, and a logger that just pushes into it.
        logs = [];
        logger = (line) => logs.push(line);

        // A pretend Notification model. 'create' just stores the data in our list instead of a database.
        savedNotifications = [];
        fakeNotificationModel = {
            create: async (data) => {
                // Return the data with an id, like a real database would.
                const saved = { _id: newId(), ...data };
                // Remember what got saved so the tests can look at it later.
                savedNotifications.push(saved);
                return saved;
            }
        };

        // A pretend transporter that "sends" an email by just remembering the mail options.
        sentEmails = [];
        fakeTransporter = {
            sendMail: async (mailOptions) => {
                sentEmails.push(mailOptions);
                return mailOptions;
            }
        };

        // A pretend transporter that always fails, so we can test NFR-R1.
        brokenTransporter = {
            sendMail: async () => {
                throw new Error('SMTP down');
            }
        };

        // Build the real channels, wired up to the fakes above.
        inAppChannel = new InAppChannel(fakeNotificationModel);
        emailChannel = new EmailChannel(fakeTransporter, 'noreply@tutorbooking.com');
        brokenEmailChannel = new EmailChannel(brokenTransporter, 'noreply@tutorbooking.com');
    });

    // TEST 1: both channels should be used when notify() is called.
    it('sends through every channel it is given', async () => {
        const service = new NotificationService([inAppChannel, emailChannel], fakeUserModel, logger);

        await service.notify(tutor._id.toString(), bookingId.toString(), 'booking_confirmed', 'Your booking is confirmed');

        // One in-app record saved, one email sent.
        expect(savedNotifications).to.have.lengthOf(1);
        expect(sentEmails).to.have.lengthOf(1);
    });

    // TEST 2: InAppChannel must not leak the email address into the saved record.
    it('InAppChannel saves only the fields the Notification model needs', async () => {
        const service = new NotificationService([inAppChannel], fakeUserModel, logger);

        await service.notify(tutor._id.toString(), bookingId.toString(), 'booking_confirmed', 'Your booking is confirmed');

        const saved = savedNotifications[0];
        expect(saved.recipient).to.equal(tutor._id);
        expect(saved.booking).to.equal(bookingId.toString());
        expect(saved.type).to.equal('booking_confirmed');
        expect(saved.message).to.equal('Your booking is confirmed');
        // 'recipientEmail' is only for EmailChannel, so it must NOT end up in the saved record.
        expect(saved.recipientEmail).to.not.exist;
    });

    // TEST 3: EmailChannel must send to the right address, with the right text and a subject about the event.
    it('EmailChannel emails the recipient with the message text and a subject about the event', async () => {
        const service = new NotificationService([emailChannel], fakeUserModel, logger);

        await service.notify(tutor._id.toString(), bookingId.toString(), 'booking_confirmed', 'Your booking is confirmed');

        expect(sentEmails).to.have.lengthOf(1);
        expect(sentEmails[0].to).to.equal(tutor.email);
        expect(sentEmails[0].text).to.equal('Your booking is confirmed');
        expect(sentEmails[0].subject).to.include('confirmed');
    });

    // TEST 4 (NFR-R1): if email fails, the in-app notification must still be saved.
    // The broken email channel is listed FIRST, so this proves the loop carries on
    // to the next channel after a failure, instead of stopping.
    it('NFR-R1: keeps going after a channel fails, so in-app is still saved even if email fails', async () => {
        const service = new NotificationService([brokenEmailChannel, inAppChannel], fakeUserModel, logger);

        // 'notify()' must never throw, even though the email channel will blow up.
        let thrown = null;
        try {
            await service.notify(tutor._id.toString(), bookingId.toString(), 'booking_confirmed', 'Your booking is confirmed');
        } catch (error) {
            thrown = error;
        }

        expect(thrown).to.equal(null);
        // Even though email failed, in-app should still have been saved.
        expect(savedNotifications).to.have.lengthOf(1);
    });

    // TEST 5: when a channel fails, the log has to say which channel it was,
    // without leaking the recipient's email address or the message text.
    it('logs which channel failed without logging the email address or the message text', async () => {
        const service = new NotificationService([brokenEmailChannel, inAppChannel], fakeUserModel, logger);

        await service.notify(tutor._id.toString(), bookingId.toString(), 'booking_confirmed', 'Your booking is confirmed');

        expect(logs).to.have.lengthOf(1);
        expect(logs[0]).to.include('EmailChannel');
        expect(logs[0]).to.not.include(tutor.email);
        expect(logs[0]).to.not.include('Your booking is confirmed');
    });

    // TEST 6: if the recipient doesn't exist, nothing should be saved or sent, and notify() must not throw.
    it('does nothing and does not throw when the recipient does not exist', async () => {
        fakeUserModel.findById = async () => null;
        const service = new NotificationService([inAppChannel, emailChannel], fakeUserModel, logger);

        let thrown = null;
        try {
            await service.notify(newId().toString(), bookingId.toString(), 'booking_confirmed', 'Your booking is confirmed');
        } catch (error) {
            thrown = error;
        }

        expect(thrown).to.equal(null);
        expect(savedNotifications).to.have.lengthOf(0);
        expect(sentEmails).to.have.lengthOf(0);
        expect(logs).to.have.lengthOf(1);
    });

    // TEST 7: the base class has no real behaviour, so calling send() on it has to fail.
    it('the base NotificationChannel must be given its own send()', async () => {
        try {
            await new NotificationChannel().send({});
        } catch (error) {
            expect(error.message).to.include('must implement');
            return;
        }
        // If we get here, send() did NOT reject, so the test has to fail.
        throw new Error('Expected send() to reject');
    });
});