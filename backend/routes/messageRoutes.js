// Express is the web framework that handles our URLs.
const express = require('express');

// Grab the controller functions: one sends a message, one gets the conversation list, one gets a full conversation.
const { sendMessage, getConversations, getConversationHistory } = require('../controllers/messageController');

// 'protect' is the login check that was already in the project. It blocks anyone without a valid token.
const { protect } = require('../middleware/authMiddleware');

// A router is just a small group of related URLs.
const router = express.Router();

// POST /api/messages
// 1) 'protect' runs first and checks the user is logged in.
// 2) If they are, 'sendMessage' runs and saves the message.
router.post('/', protect, sendMessage);

// GET /api/messages/conversations (TBA-18 for students, TBA-25 for tutors)
// 1) 'protect' checks the user is logged in, same as above.
// 2) If they are, 'getConversations' sends back their list of conversations.
router.get('/conversations', protect, getConversations);

// GET /api/messages/:userId (TBA-41)
// ':userId' is the other person's id, and this sends back the whole conversation with them.
// This has to come AFTER '/conversations' above. Express checks the routes from top to bottom,
// so if this one was first it would treat the word "conversations" as a user id.
router.get('/:userId', protect, getConversationHistory);

// Export the router so server.js can plug it in.
module.exports = router;
