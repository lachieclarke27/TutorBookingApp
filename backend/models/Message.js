// Import Mongoose. This is the library that lets our Node.js code talk to the MongoDB database.
const mongoose = require('mongoose');

// A "schema" describes what ONE message looks like when it's saved in the database.
const messageSchema = new mongoose.Schema(
    {
        // WHO sent the message.
        sender: {
            // We store the sender's user id (every MongoDB document has a unique id called an ObjectId).
            type: mongoose.Schema.Types.ObjectId,
            // 'ref' tells Mongoose this id points to a document in the 'User' collection.
            ref: 'User',
            // A message can't be saved without a sender.
            required: true
        },

        // WHO the message is for.
        recipient: {
            // Same deal as the sender: we store the other person's user id.
            type: mongoose.Schema.Types.ObjectId,
            // This id also points to a document in the 'User' collection.
            ref: 'User',
            // A message can't be saved without a recipient.
            required: true
        },

        // WHAT the message says.
        content: {
            // The message text is a string.
            type: String,
            // A message can't be saved without any text.
            required: true,
            // 'trim' cuts extra spaces off the start and end before saving.
            trim: true
        },

        // Has the recipient opened the message yet? (I use this later, when messages can be marked as read.)
        read: {
            // true or false.
            type: Boolean,
            // A brand new message starts off unread.
            default: false
        }
    },
    {
        // This makes Mongoose add 'createdAt' and 'updatedAt' to every message for us.
        // 'createdAt' is the "timestamp" the acceptance criteria asks for.
        timestamps: true
    }
);

// Make the 'Message' model from the schema and export it so other files can use it.
// MongoDB stores these messages in a collection called 'messages'.
module.exports = mongoose.model('Message', messageSchema);
