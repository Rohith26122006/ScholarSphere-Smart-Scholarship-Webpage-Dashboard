const express = require("express");
const router = express.Router();

const {
  registerUser,
  loginUser,
  logoutUser,
  getMe,
  updatePassword,
  verifyEmailOtp,
  resendOtp,
  forgotPassword,
  resetPassword,
  updateProfile,
  uploadProfilePicture,
} = require("../controllers/authController");
const { protect } = require("../middlewares/authMiddleware");
const uploadProfileImage = require("../middlewares/uploadProfileImage");
const {
  registerValidationRules,
  loginValidationRules,
  forgotPasswordValidationRules,
  resetPasswordValidationRules,
  verifyOtpValidationRules,
  handleValidationErrors,
} = require("../middlewares/validators");

router.post(
  "/register",
  registerValidationRules,
  handleValidationErrors,
  registerUser
);
router.post("/login", loginValidationRules, handleValidationErrors, loginUser);
router.post("/logout", protect, logoutUser);
router.get("/me", protect, getMe);
router.put("/update-password", protect, updatePassword);
router.put("/profile", protect, updateProfile);
router.post("/profile/image", protect, uploadProfileImage.single("image"), uploadProfilePicture);

router.post("/verify-otp", protect, verifyOtpValidationRules, handleValidationErrors, verifyEmailOtp);
router.post("/resend-otp", protect, resendOtp);

router.post(
  "/forgot-password",
  forgotPasswordValidationRules,
  handleValidationErrors,
  forgotPassword
);
router.put(
  "/reset-password/:token",
  resetPasswordValidationRules,
  handleValidationErrors,
  resetPassword
);

module.exports = router;
