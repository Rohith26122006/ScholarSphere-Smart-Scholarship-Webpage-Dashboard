const express = require("express");
const router = express.Router();

const {
  getSavedSearches,
  createSavedSearch,
  deleteSavedSearch,
} = require("../controllers/savedSearchController");
const { protect, authorize } = require("../middlewares/authMiddleware");

router.use(protect, authorize("student"));

router.get("/", getSavedSearches);
router.post("/", createSavedSearch);
router.delete("/:id", deleteSavedSearch);

module.exports = router;
