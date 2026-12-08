const express = require("express");
const router = express.Router();

const { sendMessage, getHistory } = require("../controllers/chatController");
const { optionalAuth } = require("../middlewares/authMiddleware");
const {
  chatMessageValidationRules,
  handleValidationErrors,
} = require("../middlewares/validators");

// optionalAuth: works for guests (general help) and logged-in users
// (personalized, DB-backed answers scoped to req.user) alike - never
// requires login, exactly like the scholarship browsing routes.
router.post("/", optionalAuth, chatMessageValidationRules, handleValidationErrors, sendMessage);
router.get("/history", optionalAuth, getHistory);

module.exports = router;
