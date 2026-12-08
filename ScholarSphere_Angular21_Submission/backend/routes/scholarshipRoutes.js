const express = require("express");
const router = express.Router();

const {
  getScholarships,
  getScholarshipById,
  createScholarship,
  updateScholarship,
  updateScholarshipStatus,
  deleteScholarship,
  getPublicStats,
  toggleSaveScholarship,
  getSavedScholarships,
  getSearchSuggestions,
  getRecentlyViewed,
} = require("../controllers/scholarshipController");
const { protect, authorize, optionalAuth } = require("../middlewares/authMiddleware");
const {
  scholarshipValidationRules,
  handleValidationErrors,
} = require("../middlewares/validators");

// ---------------- Public routes ----------------
// optionalAuth lets an admin see draft/closed scholarships without
// requiring every visitor to be logged in.
// NOTE: "/public-stats", "/saved/list", "/suggestions", and
// "/recently-viewed" must be registered before "/:id" or Express would try
// to treat them as an :id param.
router.get("/public-stats", getPublicStats);
router.get("/saved/list", protect, authorize("student"), getSavedScholarships);
router.get("/suggestions", getSearchSuggestions);
router.get("/recently-viewed", protect, authorize("student"), getRecentlyViewed);
router.get("/", optionalAuth, getScholarships);
router.get("/:id", optionalAuth, getScholarshipById);

// ---------------- Student routes ----------------
router.post("/:id/save", protect, authorize("student"), toggleSaveScholarship);

// ---------------- Admin-only routes ----------------
router.post(
  "/",
  protect,
  authorize("admin"),
  scholarshipValidationRules,
  handleValidationErrors,
  createScholarship
);
router.put(
  "/:id",
  protect,
  authorize("admin"),
  scholarshipValidationRules,
  handleValidationErrors,
  updateScholarship
);
router.patch("/:id/status", protect, authorize("admin"), updateScholarshipStatus);
router.delete("/:id", protect, authorize("admin"), deleteScholarship);

module.exports = router;
