// Import Mongoose. This is the library that lets our Node.js code talk to the MongoDB database.
const mongoose = require('mongoose');

// A "schema" describes what ONE notification looks like when it's saved in the database.
const notificationSchema = new mongoose.Schema(
    {
        // WHO sees this notification.
        recipient: {
            // We store the recipient's user id (every MongoDB document has a unique id called an ObjectId).
            type: mongoose.Schema.Types.ObjectId,
            // 'ref' tells Mongoose this id points to a document in the 'User' collection.
            ref: 'User',
            // TBA-66 filters notifications by recipient, so we always need this.
            required: true
        },

        // WHICH booking this notification is about.
        booking: {
            // We store the booking's id so we can link back to it.
            type: mongoose.Schema.Types.ObjectId,
            // This id points to a document in the 'Booking' collection.
            ref: 'Booking',
            // A notification can't be saved without the booking it relates to.
            required: true
        },

        // WHAT kind of booking event triggered this notification.
        type: {
            // Stored as a string so it's easy to read and compare.
            type: String,
            // A notification can't be saved without a type.
            required: true,
            // Only these four events generate notifications. This is what lets the
            // email and in-app text differ depending on what happened to the booking.
            enum: ['booking_created', 'booking_confirmed', 'booking_declined', 'booking_cancelled']
        },

        // THE text shown to the user.
        message: {
            // The notification text is a string.
            type: String,
            // A notification can't be saved without any text.
            required: true,
            // 'trim' cuts extra spaces off the start and end before saving.
            trim: true
        },

        // Has the recipient seen this notification yet?
        read: {
            // true or false.
            type: Boolean,
            // A brand new notification starts off unread. TBA-66 marks it read later.
            default: false
        }
    },
    {
        // This makes Mongoose add 'createdAt' and 'updatedAt' to every notification for us.
        timestamps: true
    }
);

// Make the 'Notification' model from the schema and export it so other files can use it.
// MongoDB stores these notifications in a collection called 'notifications'.
module.exports = mongoose.model('Notification', notificationSchema);