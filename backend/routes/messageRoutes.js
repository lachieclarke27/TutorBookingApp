// Express is the web framework that handles our URLs.
const express = require('express');

// Grab the controller function that sends a message.
const { sendMessage } = require('../controllers/messageController');

// 'protect' is the login check that was already in the project. It blocks anyone without a valid token.
const { protect } = require('../middleware/authMiddleware');

// A router is just a small group of related URLs.
const router = express.Router();

// POST /api/messages
// 1) 'protect' runs first and checks the user is logged in.
// 2) If they are, 'sendMessage' runs and saves the message.
router.post('/', protect, sendMessage);

// Export the router so server.js can plug it in.
module.exports = router;
