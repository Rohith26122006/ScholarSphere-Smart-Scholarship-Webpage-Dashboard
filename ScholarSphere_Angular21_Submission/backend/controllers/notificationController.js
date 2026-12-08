const asyncHandler = require("express-async-handler");
const Notification = require("../models/Notification");

// @route   GET /api/notifications
// @desc    List the logged-in user's notifications (newest first)
// @access  Private
const getMyNotifications = asyncHandler(async (req, res) => {
  const { unreadOnly, type, page = 1, limit = 15 } = req.query;

  const filter = { recipient: req.user._id };
  if (unreadOnly === "true") filter.isRead = false;
  if (type) filter.type = type;

  const pageNum = Math.max(Number(page), 1);
  const limitNum = Math.min(Math.max(Number(limit), 1), 50);
  const skip = (pageNum - 1) * limitNum;

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum),
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipient: req.user._id, isRead: false }),
  ]);

  res.status(200).json({
    success: true,
    count: notifications.length,
    total,
    page: pageNum,
    pages: Math.ceil(total / limitNum),
    unreadCount,
    notifications,
  });
});

// @route   GET /api/notifications/unread-count
// @desc    Lightweight endpoint for polling just the unread badge count
// @access  Private
const getUnreadCount = asyncHandler(async (req, res) => {
  const unreadCount = await Notification.countDocuments({
    recipient: req.user._id,
    isRead: false,
  });
  res.status(200).json({ success: true, unreadCount });
});

// @route   PATCH /api/notifications/:id/read
// @desc    Mark a single notification as read
// @access  Private (own notifications only)
const markAsRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findById(req.params.id);

  if (!notification) {
    res.status(404);
    throw new Error("Notification not found");
  }
  if (String(notification.recipient) !== String(req.user._id)) {
    res.status(403);
    throw new Error("You cannot modify another user's notification");
  }

  notification.isRead = true;
  await notification.save();

  res.status(200).json({ success: true, notification });
});

// @route   PATCH /api/notifications/read-all
// @desc    Mark all of the logged-in user's notifications as read
// @access  Private
const markAllAsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany(
    { recipient: req.user._id, isRead: false },
    { $set: { isRead: true } }
  );
  res.status(200).json({ success: true, message: "All notifications marked as read" });
});

// @route   DELETE /api/notifications/:id
// @desc    Delete a single notification
// @access  Private (own notifications only)
const deleteNotification = asyncHandler(async (req, res) => {
  const notification = await Notification.findById(req.params.id);

  if (!notification) {
    res.status(404);
    throw new Error("Notification not found");
  }
  if (String(notification.recipient) !== String(req.user._id)) {
    res.status(403);
    throw new Error("You cannot delete another user's notification");
  }

  await notification.deleteOne();
  res.status(200).json({ success: true, message: "Notification deleted" });
});

module.exports = {
  getMyNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  deleteNotification,
};
