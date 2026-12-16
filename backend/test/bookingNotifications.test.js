const chai = require('chai');
const sinon = require('sinon');
const mongoose = require('mongoose');

const Booking = require('../models/Booking');
const TutorAvailability = require('../models/TutorAvailability');
const User = require('../models/User');

const {
    createBooking,
    cancelBooking,
    approveBooking,
    declineBooking,
    notificationService
} = require('../controllers/bookingController');

const { expect } = chai;

describe('TBA-64: booking notifications', () => {
    // 'notifyStub' replaces the real notify() so these tests never touch a real database or SMTP server.
    let notifyStub;

    beforeEach(() => {
        notifyStub = sinon.stub(notificationService, 'notify').resolves();
    });

    afterEach(() => {
        sinon.restore();
    });

    // Reuses the "create booking successfully" setup from bookingTest.js.
    it('notifies the tutor when a booking is created', async () => {
        const studentId = new mongoose.Types.ObjectId();
        const tutorId = new mongoose.Types.ObjectId();
        const availabilityId = new mongoose.Types.ObjectId();

        const req = {
            user: { _id: studentId, role: 'student', name: 'Sam Student' },
            body: { availabilityId }
        };

        const availability = {
            _id: availabilityId,
            tutor: tutorId,
            date: '2099-12-31',
            startTime: '10:00'
        };

        const booking = {
            _id: new mongoose.Types.ObjectId(),
            student: studentId,
            tutor: tutorId,
            availability: availabilityId
        };

        sinon.stub(TutorAvailability, 'findById').resolves(availability);
        sinon.stub(User, 'findById').resolves({ _id: tutorId, role: 'tutor' });
        sinon.stub(Booking, 'findOne').resolves(null);
        sinon.stub(Booking, 'create').resolves(booking);

        const res = {
            status: sinon.stub().returnsThis(),
            json: sinon.spy()
        };

        await createBooking(req, res);

        expect(notifyStub.calledOnce).to.be.true;
        expect(notifyStub.firstCall.args[0]).to.equal(tutorId);
        expect(notifyStub.firstCall.args[2]).to.equal('booking_created');
    });

    // Reuses the "cancel successfully" setup from bookingTest.js.
    it('notifies the tutor when a booking is cancelled', async () => {
        const tutorId = new mongoose.Types.ObjectId();

        const booking = {
            tutor: tutorId,
            availability: new mongoose.Types.ObjectId(),
            status: 'pending',
            save: sinon.stub().resolves()
        };

        sinon.stub(Booking, 'findOne').resolves(booking);
        sinon.stub(TutorAvailability, 'findById').resolves({ date: '2099-12-31' });

        const req = {
            user: { _id: new mongoose.Types.ObjectId(), role: 'student', name: 'Sam Student' },
            params: { bookingId: new mongoose.Types.ObjectId() }
        };

        const res = {
            status: sinon.stub().returnsThis(),
            json: sinon.spy()
        };

        await cancelBooking(req, res);

        expect(notifyStub.calledOnce).to.be.true;
        expect(notifyStub.firstCall.args[0]).to.equal(tutorId);
        expect(notifyStub.firstCall.args[2]).to.equal('booking_cancelled');
    });

    it('sends nothing when the booking fails because the slot is already booked', async () => {
        const studentId = new mongoose.Types.ObjectId();
        const tutorId = new mongoose.Types.ObjectId();
        const availabilityId = new mongoose.Types.ObjectId();

        const req = {
            user: { _id: studentId, role: 'student', name: 'Sam Student' },
            body: { availabilityId }
        };

        sinon.stub(TutorAvailability, 'findById').resolves({
            _id: availabilityId,
            tutor: tutorId,
            date: '2099-12-31',
            startTime: '10:00'
        });

        sinon.stub(User, 'findById').resolves({ _id: tutorId, role: 'tutor' });
        sinon.stub(Booking, 'findOne').resolves({ status: 'pending' });

        const res = {
            status: sinon.stub().returnsThis(),
            json: sinon.spy()
        };

        await createBooking(req, res);

        expect(res.status.calledWith(400)).to.be.true;
        expect(notifyStub.called).to.be.false;
    });
});

// TBA-65: the student is notified when a tutor approves or declines a booking,
// and no notification is sent when the booking is not pending.
describe('TBA-65: booking notifications', () => {
    let notifyStub;

    beforeEach(() => {
        notifyStub = sinon.stub(notificationService, 'notify').resolves();
    });

    afterEach(() => {
        sinon.restore();
    });

    it('notifies the student when a booking is approved', async () => {
        const studentId = new mongoose.Types.ObjectId();
        const booking = {
            _id: new mongoose.Types.ObjectId(),
            student: studentId,
            status: 'pending',
            save: sinon.stub().resolves()
        };

        sinon.stub(Booking, 'findOne').resolves(booking);

        const req = {
            user: {
                _id: new mongoose.Types.ObjectId(),
                role: 'tutor',
                name: 'Tia Tutor'
            },
            params: {
                bookingId: new mongoose.Types.ObjectId()
            }
        };

        const res = {
            status: sinon.stub().returnsThis(),
            json: sinon.spy()
        };

        await approveBooking(req, res);

        expect(res.status.calledWith(200)).to.be.true;
        expect(notifyStub.calledOnce).to.be.true;
        expect(notifyStub.firstCall.args[0]).to.equal(studentId);
        expect(notifyStub.firstCall.args[2]).to.equal('booking_confirmed');
    });

    it('notifies the student when a booking is declined', async () => {
        const studentId = new mongoose.Types.ObjectId();
        const booking = {
            _id: new mongoose.Types.ObjectId(),
            student: studentId,
            status: 'pending',
            save: sinon.stub().resolves()
        };

        sinon.stub(Booking, 'findOne').resolves(booking);

        const req = {
            user: {
                _id: new mongoose.Types.ObjectId(),
                role: 'tutor',
                name: 'Tia Tutor'
            },
            params: {
                bookingId: new mongoose.Types.ObjectId()
            }
        };

        const res = {
            status: sinon.stub().returnsThis(),
            json: sinon.spy()
        };

        await declineBooking(req, res);

        expect(res.status.calledWith(200)).to.be.true;
        expect(notifyStub.calledOnce).to.be.true;
        expect(notifyStub.firstCall.args[0]).to.equal(studentId);
        expect(notifyStub.firstCall.args[2]).to.equal('booking_declined');
    });

    it('sends nothing when the booking is not pending', async () => {
        const studentId = new mongoose.Types.ObjectId();
        const booking = {
            _id: new mongoose.Types.ObjectId(),
            student: studentId,
            status: 'confirmed',
            save: sinon.stub().resolves()
        };

        sinon.stub(Booking, 'findOne').resolves(booking);

        const req = {
            user: {
                _id: new mongoose.Types.ObjectId(),
                role: 'tutor',
                name: 'Tia Tutor'
            },
            params: {
                bookingId: new mongoose.Types.ObjectId()
            }
        };

        const res = {
            status: sinon.stub().returnsThis(),
            json: sinon.spy()
        };

        await approveBooking(req, res);

        expect(res.status.calledWith(400)).to.be.true;
        expect(notifyStub.called).to.be.false;
    });
});