const express = require("express");
const router = express.Router();

// @route   GET /api/health
// @desc    Health check endpoint to confirm API is running
// @access  Public
router.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Smart Scholarship Portal API is running",
    timestamp: new Date().toISOString(),
  });
});

module.exports = router;
