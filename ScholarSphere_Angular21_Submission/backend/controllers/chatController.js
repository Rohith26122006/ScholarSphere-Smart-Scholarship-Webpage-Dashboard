const crypto = require("crypto");
const asyncHandler = require("express-async-handler");
const ChatSession = require("../models/ChatSession");
const { getChatReply } = require("../services/chatService");
const { sanitizeInput } = require("../utils/chatHelpers");

// @route   POST /api/chat
// @desc    Send a message to ScholarSphere Assistant and get a reply. Works for both
//          logged-in users (personalized, DB-backed answers) and guests
//          (general scholarship/portal help) via optionalAuth upstream.
// @access  Public (optionally authenticated)
const sendMessage = asyncHandler(async (req, res) => {
  const { message, currentPage } = req.body;
  const cleanMessage = sanitizeInput(message);

  if (!cleanMessage) {
    res.status(400);
    throw new Error("Message is required");
  }

  // Anonymous visitors are tracked by a client-generated sessionId (a
  // random UUID stored in localStorage on the frontend) so their chat
  // history persists across a browsing session without requiring login.
  const sessionId = req.body.sessionId || crypto.randomUUID();

  const { reply, suggestedAction, scholarships, source } = await getChatReply({
    message: cleanMessage,
    user: req.user || null,
    currentPage: typeof currentPage === "string" ? currentPage.slice(0, 200) : undefined,
  });

  // Best-effort persistence - mirrors the notify.js pattern used elsewhere:
  // a failure to save chat history must never break the chat response
  // itself, since the user already has their answer.
  persistExchange({ userId: req.user?._id || null, sessionId, userMessage: cleanMessage, botReply: reply });

  res.status(200).json({
    success: true,
    reply,
    suggestedAction: suggestedAction || null,
    scholarships: Array.isArray(scholarships)
      ? scholarships.map((s) => ({
          id: String(s._id),
          title: s.title,
          provider: s.provider,
          amount: s.amount,
          category: s.category,
          deadline: s.applicationDeadline,
          eligibility: s.eligibility || null,
          totalSlots: s.totalSlots,
          filledSlots: s.filledSlots,
        }))
      : [],
    sessionId,
    source,
  });
});

async function persistExchange({ userId, sessionId, userMessage, botReply }) {
  try {
    const filter = userId ? { user: userId } : { sessionId };
    let session = await ChatSession.findOne(filter).sort({ updatedAt: -1 });

    if (!session) {
      session = new ChatSession({ user: userId, sessionId, messages: [] });
    }

    session.messages.push({ role: "user", content: userMessage });
    session.messages.push({ role: "assistant", content: botReply });

    // Cap history length so a long-lived session document can't grow
    // unbounded - keep the most recent 60 messages (30 exchanges).
    if (session.messages.length > 60) {
      session.messages = session.messages.slice(-60);
    }

    await session.save();
  } catch (err) {
    console.error("Failed to persist chat exchange:", err.message);
  }
}

// @route   GET /api/chat/history
// @desc    Retrieve the current user's (or guest session's) recent chat
//          history, so reopening the widget doesn't lose context.
// @access  Public (optionally authenticated)
const getHistory = asyncHandler(async (req, res) => {
  const { sessionId } = req.query;

  const filter = req.user ? { user: req.user._id } : { sessionId };
  if (!req.user && !sessionId) {
    return res.status(200).json({ success: true, messages: [] });
  }

  const session = await ChatSession.findOne(filter).sort({ updatedAt: -1 });

  res.status(200).json({
    success: true,
    messages: session?.messages || [],
  });
});

module.exports = { sendMessage, getHistory };
