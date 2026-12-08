const express = require("express");
const router = express.Router();

const {
  applyForScholarship,
  getMyApplications,
  getApplicationById,
  withdrawApplication,
  getAllApplications,
  downloadDocument,
  updateApplicationStatus,
} = require("../controllers/applicationController");
const { protect, authorize } = require("../middlewares/authMiddleware");
const upload = require("../middlewares/uploadMiddleware");

// All application routes require a logged-in user.
router.use(protect);

// ---------------- Student routes ----------------
// Order matters: "/my" must be registered before "/:id" or Express
// would try to treat "my" as an :id param.
router.get("/my", authorize("student"), getMyApplications);
router.post(
  "/",
  authorize("student"),
  upload.array("documents", 10),
  applyForScholarship
);
router.delete("/:id", authorize("student"), withdrawApplication);

// ---------------- Admin routes ----------------
router.get("/", authorize("admin"), getAllApplications);
router.patch("/:id/status", authorize("admin"), updateApplicationStatus);

// ---------------- Shared (student-owner or admin, checked in controller) ----------------
router.get("/:id", getApplicationById);
router.get("/:id/documents/:docIndex", downloadDocument);

module.exports = router;
