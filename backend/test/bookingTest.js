const chai = require('chai');
const sinon = require('sinon');
const mongoose = require('mongoose');

const Booking = require('../models/Booking');
const TutorAvailability = require('../models/TutorAvailability');
const User = require('../models/User');

const {
    createBooking,
    getMyBookings,
    getTutorBookings,
    approveBooking,
    declineBooking,
    cancelBooking
} = require('../controllers/bookingController');

const { expect } = chai;

describe('Booking Controller Tests', () => {

    afterEach(() => {
        sinon.restore();
    });

    //CREATE BOOKING

    describe('Create Booking Function Test', () => {

        it('should create a booking successfully', async () => {
            const studentId = new mongoose.Types.ObjectId();
            const tutorId = new mongoose.Types.ObjectId();
            const availabilityId = new mongoose.Types.ObjectId();

            const req = {
                user: { _id: studentId, role: 'student' },
                body: { availabilityId }
            };

            const availability = {
                _id: availabilityId,
                tutor: tutorId,
                date: '2099-12-31',
                startTime: '10:00'
            };

            const tutor = {
                _id: tutorId,
                role: 'tutor'
            };

            const booking = {
                student: studentId,
                tutor: tutorId,
                availability: availabilityId
            };

            sinon.stub(TutorAvailability, 'findById').resolves(availability);
            sinon.stub(User, 'findById').resolves(tutor);
            sinon.stub(Booking, 'findOne').resolves(null);
            const createStub = sinon.stub(Booking, 'create').resolves(booking);

            const res = {
                status: sinon.stub().returnsThis(),
                json: sinon.spy()
            };

            await createBooking(req, res);

            expect(createStub.calledOnce).to.be.true;
            expect(res.status.calledWith(201)).to.be.true;
            expect(res.json.calledWithMatch({
                message: 'Booking created successfully',
                booking
            })).to.be.true;
        });

        it('should return 403 if user is not a student', async () => {
            const req = {
                user: { role: 'tutor' },
                body: {}
            };

            const res = {
                status: sinon.stub().returnsThis(),
                json: sinon.spy()
            };

            await createBooking(req, res);

            expect(res.status.calledWith(403)).to.be.true;
            expect(res.json.calledWithMatch({
                message: 'Only students can create bookings'
            })).to.be.true;
        });

        it('should return 400 for an invalid availability ID', async () => {
            const req = {
                user: { role: 'student' },
                body: { availabilityId: 'invalid-id' }
            };

            const res = {
                status: sinon.stub().returnsThis(),
                json: sinon.spy()
            };

            await createBooking(req, res);

            expect(res.status.calledWith(400)).to.be.true;
        });

        it('should return 404 if availability slot is not found', async () => {
            const req = {
                user: {
                    _id: new mongoose.Types.ObjectId(),
                    role: 'student'
                },
                body: {
                    availabilityId: new mongoose.Types.ObjectId()
                }
            };

            sinon.stub(TutorAvailability, 'findById').resolves(null);

            const res = {
                status: sinon.stub().returnsThis(),
                json: sinon.spy()
            };

            await createBooking(req, res);

            expect(res.status.calledWith(404)).to.be.true;
        });

        it('should return 400 if the slot has already been booked', async () => {
            const studentId = new mongoose.Types.ObjectId();
            const tutorId = new mongoose.Types.ObjectId();
            const availabilityId = new mongoose.Types.ObjectId();

            const req = {
                user: { _id: studentId, role: 'student' },
                body: { availabilityId }
            };

            sinon.stub(TutorAvailability, 'findById').resolves({
                _id: availabilityId,
                tutor: tutorId,
                date: '2099-12-31',
                startTime: '10:00'
            });

            sinon.stub(User, 'findById').resolves({
                _id: tutorId,
                role: 'tutor'
            });

            sinon.stub(Booking, 'findOne').resolves({
                status: 'pending'
            });

            const res = {
                status: sinon.stub().returnsThis(),
                json: sinon.spy()
            };

            await createBooking(req, res);

            expect(res.status.calledWith(400)).to.be.true;
            expect(res.json.calledWithMatch({
                message: 'This availability slot has already been booked'
            })).to.be.true;
        });

        it('should return 500 if a database error occurs', async () => {
            const req = {
                user: {
                    _id: new mongoose.Types.ObjectId(),
                    role: 'student'
                },
                body: {
                    availabilityId: new mongoose.Types.ObjectId()
                }
            };

            sinon.stub(TutorAvailability, 'findById').throws(new Error('DB Error'));

            const res = {
                status: sinon.stub().returnsThis(),
                json: sinon.spy()
            };

            await createBooking(req, res);

            expect(res.status.calledWith(500)).to.be.true;
            expect(res.json.calledWithMatch({
                message: 'DB Error'
            })).to.be.true;
        });
    });

    //GET STUDENT BOOKINGS

    describe('Get My Bookings Function Test', () => {

        it('should return bookings for the logged-in student', async () => {
            const studentId = new mongoose.Types.ObjectId();
            const bookings = [{ status: 'pending' }];

            const sortStub = sinon.stub().returns(bookings);
            const populateAvailabilityStub = sinon.stub().returns({
                sort: sortStub
            });
            const populateTutorStub = sinon.stub().returns({
                populate: populateAvailabilityStub
            });

            sinon.stub(Booking, 'find').returns({
                populate: populateTutorStub
            });

            const req = {
                user: { _id: studentId, role: 'student' }
            };

            const res = {
                status: sinon.stub().returnsThis(),
                json: sinon.spy()
            };

            await getMyBookings(req, res);

            expect(res.status.calledWith(200)).to.be.true;
            expect(res.json.calledWithMatch({
                count: 1,
                bookings
            })).to.be.true;
        });

        it('should return 403 if user is not a student', async () => {
            const req = {
                user: { role: 'tutor' }
            };

            const res = {
                status: sinon.stub().returnsThis(),
                json: sinon.spy()
            };

            await getMyBookings(req, res);

            expect(res.status.calledWith(403)).to.be.true;
        });
    });

    //GET TUTOR BOOKINGS
    describe('Get Tutor Bookings Function Test', () => {

        it('should return bookings for the logged-in tutor', async () => {
            const bookings = [{ status: 'pending' }];

            const sortStub = sinon.stub().returns(bookings);
            const populateAvailabilityStub = sinon.stub().returns({
                sort: sortStub
            });
            const populateStudentStub = sinon.stub().returns({
                populate: populateAvailabilityStub
            });

            sinon.stub(Booking, 'find').returns({
                populate: populateStudentStub
            });

            const req = {
                user: {
                    _id: new mongoose.Types.ObjectId(),
                    role: 'tutor'
                }
            };

            const res = {
                status: sinon.stub().returnsThis(),
                json: sinon.spy()
            };

            await getTutorBookings(req, res);

            expect(res.status.calledWith(200)).to.be.true;
            expect(res.json.calledWithMatch({
                count: 1,
                bookings
            })).to.be.true;
        });

        it('should return 403 if user is not a tutor', async () => {
            const req = {
                user: { role: 'student' }
            };

            const res = {
                status: sinon.stub().returnsThis(),
                json: sinon.spy()
            };

            await getTutorBookings(req, res);

            expect(res.status.calledWith(403)).to.be.true;
        });
    });

    //APPROVE BOOKING 

    describe('Approve Booking Function Test', () => {

        it('should approve a pending booking successfully', async () => {
            const booking = {
                status: 'pending',
                save: sinon.stub().resolves()
            };

            sinon.stub(Booking, 'findOne').resolves(booking);

            const req = {
                user: {
                    _id: new mongoose.Types.ObjectId(),
                    role: 'tutor'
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

            expect(booking.status).to.equal('confirmed');
            expect(booking.save.calledOnce).to.be.true;
            expect(res.status.calledWith(200)).to.be.true;
        });

        it('should return 403 if user is not a tutor', async () => {
            const req = {
                user: { role: 'student' },
                params: { bookingId: new mongoose.Types.ObjectId() }
            };

            const res = {
                status: sinon.stub().returnsThis(),
                json: sinon.spy()
            };

            await approveBooking(req, res);

            expect(res.status.calledWith(403)).to.be.true;
        });

        it('should return 404 if booking is not found', async () => {
            sinon.stub(Booking, 'findOne').resolves(null);

            const req = {
                user: {
                    _id: new mongoose.Types.ObjectId(),
                    role: 'tutor'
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

            expect(res.status.calledWith(404)).to.be.true;
        });
    });

    //DECLINE BOOKING 

    describe('Decline Booking Function Test', () => {

        it('should decline a pending booking successfully', async () => {
            const booking = {
                status: 'pending',
                save: sinon.stub().resolves()
            };

            sinon.stub(Booking, 'findOne').resolves(booking);

            const req = {
                user: {
                    _id: new mongoose.Types.ObjectId(),
                    role: 'tutor'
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

            expect(booking.status).to.equal('declined');
            expect(booking.save.calledOnce).to.be.true;
            expect(res.status.calledWith(200)).to.be.true;
        });

        it('should return 400 if booking is not pending', async () => {
            sinon.stub(Booking, 'findOne').resolves({
                status: 'confirmed'
            });

            const req = {
                user: {
                    _id: new mongoose.Types.ObjectId(),
                    role: 'tutor'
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

            expect(res.status.calledWith(400)).to.be.true;
        });
    });

    //CANCEL BOOKING

    describe('Cancel Booking Function Test', () => {

        it('should cancel a booking successfully', async () => {
            const booking = {
                availability: new mongoose.Types.ObjectId(),
                status: 'pending',
                save: sinon.stub().resolves()
            };

            sinon.stub(Booking, 'findOne').resolves(booking);

            sinon.stub(TutorAvailability, 'findById').resolves({
                date: '2099-12-31'
            });

            const req = {
                user: {
                    _id: new mongoose.Types.ObjectId(),
                    role: 'student'
                },
                params: {
                    bookingId: new mongoose.Types.ObjectId()
                }
            };

            const res = {
                status: sinon.stub().returnsThis(),
                json: sinon.spy()
            };

            await cancelBooking(req, res);

            expect(booking.status).to.equal('cancelled');
            expect(booking.save.calledOnce).to.be.true;
            expect(res.status.calledWith(200)).to.be.true;
        });

        it('should return 403 if user is not a student', async () => {
            const req = {
                user: { role: 'tutor' },
                params: { bookingId: new mongoose.Types.ObjectId() }
            };

            const res = {
                status: sinon.stub().returnsThis(),
                json: sinon.spy()
            };

            await cancelBooking(req, res);

            expect(res.status.calledWith(403)).to.be.true;
        });

        it('should return 404 if booking is not found', async () => {
            sinon.stub(Booking, 'findOne').resolves(null);

            const req = {
                user: {
                    _id: new mongoose.Types.ObjectId(),
                    role: 'student'
                },
                params: {
                    bookingId: new mongoose.Types.ObjectId()
                }
            };

            const res = {
                status: sinon.stub().returnsThis(),
                json: sinon.spy()
            };

            await cancelBooking(req, res);

            expect(res.status.calledWith(404)).to.be.true;
        });
    });

});