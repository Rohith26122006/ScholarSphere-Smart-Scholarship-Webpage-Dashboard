const Notification = require("../models/Notification");
const User = require("../models/User");

/**
 * Creates a single in-app notification.
 * Deliberately swallows errors (logs only) - a failed notification should
 * never break the primary action (e.g. submitting an application) that
 * triggered it.
 */
const notifyUser = async (recipientId, { type, title, message, relatedApplication, relatedScholarship }) => {
  try {
    await Notification.create({
      recipient: recipientId,
      type,
      title,
      message,
      relatedApplication: relatedApplication || null,
      relatedScholarship: relatedScholarship || null,
    });
  } catch (err) {
    console.error(`Failed to create notification for user ${recipientId}:`, err.message);
  }
};

/**
 * Notifies every admin account (used e.g. when a student submits an application).
 */
const notifyAllAdmins = async (payload) => {
  try {
    const admins = await User.find({ role: "admin", isActive: true }).select("_id");
    if (admins.length === 0) return;

    await Notification.insertMany(
      admins.map((admin) => ({
        recipient: admin._id,
        type: payload.type,
        title: payload.title,
        message: payload.message,
        relatedApplication: payload.relatedApplication || null,
        relatedScholarship: payload.relatedScholarship || null,
      }))
    );
  } catch (err) {
    console.error("Failed to notify admins:", err.message);
  }
};

/**
 * Notifies every active student (used when a scholarship newly goes "active").
 * Uses insertMany for a single bulk write rather than one Notification.create()
 * per student, which would be N separate round trips for a large student base.
 */
const notifyAllStudents = async (payload) => {
  try {
    const students = await User.find({ role: "student", isActive: true }).select("_id");
    if (students.length === 0) return;

    await Notification.insertMany(
      students.map((student) => ({
        recipient: student._id,
        type: payload.type,
        title: payload.title,
        message: payload.message,
        relatedApplication: payload.relatedApplication || null,
        relatedScholarship: payload.relatedScholarship || null,
      }))
    );
  } catch (err) {
    console.error("Failed to notify students:", err.message);
  }
};

module.exports = { notifyUser, notifyAllAdmins, notifyAllStudents };
