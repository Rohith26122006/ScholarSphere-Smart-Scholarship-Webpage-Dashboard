const express = require("express");
const router = express.Router();

const {
  getUsers,
  getUserById,
  updateUserRole,
  updateUserStatus,
  deleteUser,
} = require("../controllers/userController");
const { protect, authorize } = require("../middlewares/authMiddleware");

// Every route below requires a valid JWT AND the "admin" role.
// protect() first (who are you?), then authorize() (are you allowed?).
router.use(protect, authorize("admin"));

router.get("/", getUsers);
router.get("/:id", getUserById);
router.put("/:id/role", updateUserRole);
router.put("/:id/status", updateUserStatus);
router.delete("/:id", deleteUser);

module.exports = router;
