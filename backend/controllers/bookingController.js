const Booking = require('../models/Booking');
const TutorAvailability = require('../models/TutorAvailability');
const { NotificationService } = require('../services/NotificationService');
const { InAppChannel, EmailChannel } = require('../notifications/NotificationChannels');
const { createTransporter } = require('../config/mailer');

// Make one service object that every request shares, the same way messageController shares messageService.
// Its channels are InAppChannel (saves to the database) and EmailChannel (emails the recipient).
// This is exported below so the tests can stub notify() instead of hitting a real database/SMTP server.
const notificationService = new NotificationService([
    new InAppChannel(),
    new EmailChannel(createTransporter(), process.env.EMAIL_FROM)
]);

// Create a new booking
const createBooking = async (req, res) => {
    try {
        // Only students can create bookings
        if (req.user.role !== 'student') {
            return res.status(403).json({
                message: 'Only students can create bookings'
            });
        }

        const { availabilityId } = req.body;

        // Check availability ID
        if (!availabilityId || !require('mongoose').isValidObjectId(availabilityId)) {
            return res.status(400).json({
                message: 'Please provide a valid availability slot'
            });
        }

        // Find the selected availability
        const availability = await TutorAvailability.findById(availabilityId);

        if (!availability) {
            return res.status(404).json({
                message: 'Availability slot not found'
            });
        }

        // Prevent students from booking their own availability
        if (availability.tutor.toString() === req.user._id.toString()) {
            return res.status(403).json({
                message: 'You cannot book your own availability'
            });
        }

        // Check that the availability belongs to a tutor
        const User = require('../models/User');
        const tutor = await User.findById(availability.tutor);

        if (!tutor || tutor.role !== 'tutor') {
            return res.status(400).json({
                message: 'This availability does not belong to a valid tutor'
            });
        }

        // Prevent booking past dates and times
        const now = new Date();

        const today = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Australia/Brisbane'
        }).format(now);

        const currentTime = new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Australia/Brisbane',
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23'
        }).format(now);

        if (
            availability.date < today ||
            (availability.date === today && availability.startTime <= currentTime)
        ) {
            return res.status(400).json({
                message: 'This availability slot has already passed'
            });
        }

        // Check whether the slot has already been booked
        const existingBooking = await Booking.findOne({
            availability: availabilityId,
            status: { $in: ['pending', 'confirmed'] }
        });

        if (existingBooking) {
            return res.status(400).json({
                message: 'This availability slot has already been booked'
            });
        }

        // Create the booking
        const booking = await Booking.create({
            student: req.user._id,
            tutor: availability.tutor,
            availability: availability._id
        });

        // STRATEGY PATTERN: tell the tutor a new booking has come in.
        // Not awaited - notify() never throws (NFR-R1), so the response doesn't wait on the ~1-2s email send.
        notificationService.notify(
            availability.tutor,
            booking._id,
            'booking_created',
            `${req.user.name} booked your availability on ${availability.date} at ${availability.startTime}`
        );

        res.status(201).json({
            message: 'Booking created successfully',
            booking
        });

    } catch (error) {
        // Handle duplicate booking attempts
        if (error.code === 11000) {
            return res.status(400).json({
                message: 'This availability slot has already been booked'
            });
        }

        res.status(500).json({
            message: error.message
        });
    }
};

// Get all bookings belonging to the logged-in student
const getMyBookings = async (req, res) => {
    try {
        // Only students can retrieve their bookings
        if (req.user.role !== 'student') {
            return res.status(403).json({
                message: 'Only students can view their bookings'
            });
        }

        const bookings = await Booking.find({
            student: req.user._id
        })
            .populate('tutor', 'name')
            .populate('availability', 'date startTime endTime')
            .sort({ createdAt: -1 });

        res.status(200).json({
            count: bookings.length,
            bookings
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};

// Get all bookings belonging to the logged-in tutor
const getTutorBookings = async (req, res) => {
    try {
        // Only tutors can retrieve their bookings
        if (req.user.role !== 'tutor') {
            return res.status(403).json({
                message: 'Only tutors can view their bookings'
            });
        }

        const bookings = await Booking.find({
            tutor: req.user._id
        })
            .populate('student', 'name')
            .populate('availability', 'date startTime endTime')
            .sort({ createdAt: -1 });

        res.status(200).json({
            count: bookings.length,
            bookings
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};

// Approve a booking
const approveBooking = async (req, res) => {
    try {
        // Only tutors can approve bookings
        if (req.user.role !== 'tutor') {
            return res.status(403).json({
                message: 'Only tutors can approve bookings'
            });
        }

        const { bookingId } = req.params;

        // Find booking belonging to the logged-in tutor
        const booking = await Booking.findOne({
            _id: bookingId,
            tutor: req.user._id
        });

        if (!booking) {
            return res.status(404).json({
                message: 'Booking not found'
            });
        }

        // Only pending bookings can be approved
        if (booking.status !== 'pending') {
            return res.status(400).json({
                message: 'Only pending bookings can be approved'
            });
        }

        // Update booking status
        booking.status = 'confirmed';

        await booking.save();

        // STRATEGY PATTERN: tell the student the tutor approved the booking.
        // Not awaited - notify() never throws (NFR-R1), so the response doesn't wait on the ~1-2s email send.
        notificationService.notify(
            booking.student,
            booking._id,
            'booking_confirmed',
            `${req.user.name} approved your booking`
        );

        res.status(200).json({
            message: 'Booking approved successfully',
            booking
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};

// Decline a booking
const declineBooking = async (req, res) => {
    try {
        // Only tutors can decline bookings
        if (req.user.role !== 'tutor') {
            return res.status(403).json({
                message: 'Only tutors can decline bookings'
            });
        }

        const { bookingId } = req.params;

        // Find booking belonging to the logged-in tutor
        const booking = await Booking.findOne({
            _id: bookingId,
            tutor: req.user._id
        });

        if (!booking) {
            return res.status(404).json({
                message: 'Booking not found'
            });
        }

        // Only pending bookings can be declined
        if (booking.status !== 'pending') {
            return res.status(400).json({
                message: 'Only pending bookings can be declined'
            });
        }

        // Update booking status
        booking.status = 'declined';

        await booking.save();

        // STRATEGY PATTERN: tell the student the tutor declined the booking.
        // Not awaited - notify() never throws (NFR-R1), so the response doesn't wait on the ~1-2s email send.
        notificationService.notify(
            booking.student,
            booking._id,
            'booking_declined',
            `${req.user.name} declined your booking`
        );


        res.status(200).json({
            message: 'Booking declined successfully',
            booking
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};

// Cancel a booking
const cancelBooking = async (req, res) => {
    try {
        // Only students can cancel bookings
        if (req.user.role !== 'student') {
            return res.status(403).json({
                message: 'Only students can cancel bookings'
            });
        }

        const { bookingId } = req.params;

        // Find booking belonging to the logged-in student
        const booking = await Booking.findOne({
            _id: bookingId,
            student: req.user._id
        });

        if (!booking) {
            return res.status(404).json({
                message: 'Booking not found'
            });
        }

        // Prevent cancelling an already cancelled booking
        if (!['pending', 'confirmed'].includes(booking.status)) {
            return res.status(400).json({
                message: 'This booking cannot be cancelled'
            });
        }

        // Prevent cancelling past bookings
        const availability = await TutorAvailability.findById(
            booking.availability
        );

        if (!availability) {
            return res.status(404).json({
                message: 'Booking availability not found'
            });
        }

        const today = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Australia/Brisbane'
        }).format(new Date());

        if (availability.date < today) {
            return res.status(400).json({
                message: 'Cannot cancel a past booking'
            });
        }

        // Update booking status
        booking.status = 'cancelled';

        await booking.save();

        // STRATEGY PATTERN: tell the tutor the booking was cancelled.
        // Not awaited - notify() never throws (NFR-R1), so the response doesn't wait on the ~1-2s email send.
        notificationService.notify(
            booking.tutor,
            booking._id,
            'booking_cancelled',
            `${req.user.name} cancelled the booking on ${availability.date}`
        );

        res.status(200).json({
            message: 'Booking cancelled successfully',
            booking
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};

module.exports = {
    createBooking,
    getMyBookings,
    cancelBooking,
    getTutorBookings,
    approveBooking,
    declineBooking,
    notificationService
};