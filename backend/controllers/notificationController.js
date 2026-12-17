// Grab the Notification model so we can read/update notifications in the database.
const Notification = require('../models/Notification');

// This function runs when someone calls GET /api/notifications.
// It returns every notification for the logged-in user, newest first.
const getMyNotifications = async (req, res) => {
    try {
        const notifications = await Notification.find({
            recipient: req.user._id
        }).sort({ createdAt: -1 });

        res.status(200).json({ notifications });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// This function runs when someone calls PUT /api/notifications/:id/read.
// It marks one notification as read, but only if it belongs to the logged-in user.
const markAsRead = async (req, res) => {
    try {
        const notification = await Notification.findOne({
            _id: req.params.id,
            recipient: req.user._id
        });

        // If the notification doesn't exist, or belongs to someone else, hide that fact
        // so the user can't work out that somebody else's notification exists.
        if (!notification) {
            return res.status(404).json({ message: 'Notification not found' });
        }

        notification.read = true;
        await notification.save();

        res.status(200).json({
            message: 'Notification marked as read',
            notification
        });
    } catch (error) {
        if (error.name === 'CastError') {
            return res.status(404).json({ message: 'Notification not found' });
        }

        res.status(500).json({ message: error.message });
    }
};

module.exports = {
    getMyNotifications,
    markAsRead
};