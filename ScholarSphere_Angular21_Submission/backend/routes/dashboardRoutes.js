const express = require("express");
const router = express.Router();

const {
  getStudentDashboard,
  getAdminDashboard,
} = require("../controllers/dashboardController");
const { protect, authorize } = require("../middlewares/authMiddleware");

router.get("/student", protect, authorize("student"), getStudentDashboard);
router.get("/admin", protect, authorize("admin"), getAdminDashboard);

module.exports = router;
