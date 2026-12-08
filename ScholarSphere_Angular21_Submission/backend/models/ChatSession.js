const mongoose = require("mongoose");

const chatMessageSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: ["user", "assistant"],
      required: true,
    },
    content: {
      type: String,
      required: true,
      maxlength: [2000, "Message cannot exceed 2000 characters"],
    },
  },
  { timestamps: true, _id: false }
);

const chatSessionSchema = new mongoose.Schema(
  {
    // Logged-in user, or null for an anonymous/guest visitor identified only
    // by sessionId. Both are supported so the widget works pre-login too.
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    sessionId: {
      type: String,
      required: true,
      index: true,
    },
    messages: {
      type: [chatMessageSchema],
      default: [],
    },
  },
  { timestamps: true }
);

// Speeds up "find this user's (or this guest session's) most recent chat"
chatSessionSchema.index({ user: 1, updatedAt: -1 });
chatSessionSchema.index({ sessionId: 1, updatedAt: -1 });

module.exports = mongoose.model("ChatSession", chatSessionSchema);
