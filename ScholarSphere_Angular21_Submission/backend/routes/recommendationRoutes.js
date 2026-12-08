const express = require("express");
const router = express.Router();

const { getMyRecommendations } = require("../controllers/recommendationController");
const { protect, authorize } = require("../middlewares/authMiddleware");

router.get("/", protect, authorize("student"), getMyRecommendations);

module.exports = router;
