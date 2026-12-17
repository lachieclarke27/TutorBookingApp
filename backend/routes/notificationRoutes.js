// Express is the web framework that handles our URLs.
const express = require('express');

// Grab the controller functions: one gets the list of notifications, one marks one as read.
const { getMyNotifications, markAsRead } = require('../controllers/notificationController');

// 'protect' is the login check that was already in the project. It blocks anyone without a valid token.
const { protect } = require('../middleware/authMiddleware');

// A router is just a small group of related URLs.
const router = express.Router();

// GET /api/notifications
// 1) 'protect' runs first and checks the user is logged in.
// 2) If they are, 'getMyNotifications' returns the user's notifications.
router.get('/', protect, getMyNotifications);

// PUT /api/notifications/:id/read
// 1) 'protect' runs first and checks the user is logged in.
// 2) If they are, 'markAsRead' marks one notification as read.
router.put('/:id/read', protect, markAsRead);

// Export the router so server.js can plug it in.
module.exports = router;