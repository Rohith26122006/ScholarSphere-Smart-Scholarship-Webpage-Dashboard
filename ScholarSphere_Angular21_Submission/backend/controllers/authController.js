const path = require("path");
const fs = require("fs");
const asyncHandler = require("express-async-handler");
const User = require("../models/User");
const { sendTokenResponse } = require("../utils/generateToken");
const { generateOtp, generateResetToken, hashValue } = require("../utils/otp");
const { sendEmail } = require("../utils/sendEmail");

// @route   POST /api/auth/register
// @desc    Register a new student account
// @access  Public
// SECURITY NOTE: role is intentionally NOT accepted from the request body.
// Every public registration becomes a "student". Admin accounts are created
// separately (via seed script or by an existing admin) so no one can grant
// themselves admin access by tampering with the request.
const registerUser = asyncHandler(async (req, res) => {
  const { name, email, password, phone } = req.body;

  const existingUser = await User.findOne({ email });
  if (existingUser) {
    res.status(400);
    throw new Error("An account with this email already exists");
  }

  const user = await User.create({
    name,
    email,
    password,
    phone,
    role: "student",
  });

  // Additive: send an email verification OTP. This is best-effort and
  // never blocks registration or login - isVerified stays informational,
  // not a gate, so the existing register -> immediately logged in flow is
  // completely unchanged.
  const { otp, hashedOtp } = generateOtp();
  user.emailVerificationOtp = hashedOtp;
  user.emailVerificationOtpExpire = Date.now() + 10 * 60 * 1000; // 10 minutes
  await user.save({ validateBeforeSave: false });

  sendEmail({
    to: user.email,
    subject: "Verify your email - Smart Scholarship Portal",
    text: `Your verification code is ${otp}. It expires in 10 minutes.`,
  });

  sendTokenResponse(user, 201, res);
});

// @route   POST /api/auth/login
// @desc    Authenticate user and return JWT
// @access  Public
const loginUser = asyncHandler(async (req, res) => {
  const { email, password, rememberMe } = req.body;

  // password has `select: false` on the schema, so we explicitly request it
  const user = await User.findOne({ email }).select("+password");

  if (!user || !(await user.comparePassword(password))) {
    res.status(401);
    throw new Error("Invalid email or password");
  }

  if (!user.isActive) {
    res.status(403);
    throw new Error("This account has been deactivated. Contact support");
  }

  sendTokenResponse(user, 200, res, rememberMe);
});

// @route   POST /api/auth/logout
// @desc    Clear auth cookie
// @access  Private
const logoutUser = asyncHandler(async (req, res) => {
  res.cookie("token", "none", {
    expires: new Date(Date.now() + 5 * 1000),
    httpOnly: true,
  });
  res.status(200).json({ success: true, message: "Logged out successfully" });
});

// @route   GET /api/auth/me
// @desc    Get the currently authenticated user's profile
// @access  Private
const getMe = asyncHandler(async (req, res) => {
  // req.user was attached by the `protect` middleware
  res.status(200).json({
    success: true,
    user: req.user,
  });
});

// @route   PUT /api/auth/update-password
// @desc    Change password for the logged-in user
// @access  Private
const updatePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    res.status(400);
    throw new Error("Current and new password are required");
  }

  const user = await User.findById(req.user._id).select("+password");

  if (!(await user.comparePassword(currentPassword))) {
    res.status(401);
    throw new Error("Current password is incorrect");
  }

  user.password = newPassword; // pre-save hook will hash it
  await user.save();

  sendTokenResponse(user, 200, res);
});

// @route   POST /api/auth/verify-otp
// @desc    Verify the emailed OTP and mark the account as email-verified.
//          isVerified is informational only - it never gates login/access,
//          so this is purely additive to the existing auth flow.
// @access  Private
const verifyEmailOtp = asyncHandler(async (req, res) => {
  const { otp } = req.body;

  if (!otp) {
    res.status(400);
    throw new Error("OTP is required");
  }

  const user = await User.findById(req.user._id).select(
    "+emailVerificationOtp +emailVerificationOtpExpire"
  );

  if (user.isVerified) {
    res.status(400);
    throw new Error("Your email is already verified");
  }

  if (
    !user.emailVerificationOtp ||
    !user.emailVerificationOtpExpire ||
    user.emailVerificationOtpExpire < Date.now()
  ) {
    res.status(400);
    throw new Error("OTP has expired. Please request a new one");
  }

  if (hashValue(otp) !== user.emailVerificationOtp) {
    res.status(400);
    throw new Error("Invalid OTP");
  }

  user.isVerified = true;
  user.emailVerificationOtp = undefined;
  user.emailVerificationOtpExpire = undefined;
  await user.save({ validateBeforeSave: false });

  res.status(200).json({ success: true, message: "Email verified successfully" });
});

// @route   POST /api/auth/resend-otp
// @desc    Generate and email a fresh OTP (e.g. if the previous one expired)
// @access  Private
const resendOtp = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);

  if (user.isVerified) {
    res.status(400);
    throw new Error("Your email is already verified");
  }

  const { otp, hashedOtp } = generateOtp();
  user.emailVerificationOtp = hashedOtp;
  user.emailVerificationOtpExpire = Date.now() + 10 * 60 * 1000;
  await user.save({ validateBeforeSave: false });

  await sendEmail({
    to: user.email,
    subject: "Your new verification code - Smart Scholarship Portal",
    text: `Your verification code is ${otp}. It expires in 10 minutes.`,
  });

  res.status(200).json({ success: true, message: "A new OTP has been sent to your email" });
});

// @route   POST /api/auth/forgot-password
// @desc    Email a password reset link. Always responds with a generic
//          success message regardless of whether the email exists, to
//          avoid leaking which emails are registered.
// @access  Public
const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;

  if (!email) {
    res.status(400);
    throw new Error("Email is required");
  }

  const user = await User.findOne({ email });

  if (user) {
    const { token, hashedToken } = generateResetToken();
    user.resetPasswordToken = hashedToken;
    user.resetPasswordExpire = Date.now() + 15 * 60 * 1000; // 15 minutes
    await user.save({ validateBeforeSave: false });

    const resetUrl = `${process.env.CLIENT_URL?.split(",")[0]}/reset-password/${token}`;

    await sendEmail({
      to: user.email,
      subject: "Reset your password - Smart Scholarship Portal",
      text: `You requested a password reset. Use this link within 15 minutes: ${resetUrl}\n\nIf you didn't request this, you can safely ignore this email.`,
    });
  }

  res.status(200).json({
    success: true,
    message: "If an account exists for that email, a reset link has been sent",
  });
});

// @route   PUT /api/auth/reset-password/:token
// @desc    Set a new password using a valid reset token, then auto-login
// @access  Public
const resetPassword = asyncHandler(async (req, res) => {
  const { password } = req.body;

  if (!password || password.length < 6) {
    res.status(400);
    throw new Error("Password must be at least 6 characters");
  }

  const hashedToken = hashValue(req.params.token);

  const user = await User.findOne({
    resetPasswordToken: hashedToken,
    resetPasswordExpire: { $gt: Date.now() },
  }).select("+resetPasswordToken +resetPasswordExpire");

  if (!user) {
    res.status(400);
    throw new Error("This reset link is invalid or has expired");
  }

  user.password = password; // pre-save hook hashes it + sets passwordChangedAt
  user.resetPasswordToken = undefined;
  user.resetPasswordExpire = undefined;
  await user.save();

  sendTokenResponse(user, 200, res);
});

// @route   PUT /api/auth/profile
// @desc    Update editable profile fields for the logged-in user.
//          Deliberately excludes email and role - those require dedicated,
//          more careful flows (email would need re-verification; role
//          changes are admin-only, see Module 3).
// @access  Private
const updateProfile = asyncHandler(async (req, res) => {
  const {
    name,
    phone,
    education,
    familyIncome,
    gender,
    cgpa,
    skills,
    interests,
    state,
    preferredCountry,
  } = req.body;

  const user = await User.findById(req.user._id);

  if (name !== undefined) user.name = name;
  if (phone !== undefined) user.phone = phone;
  if (familyIncome !== undefined) {
    user.familyIncome = familyIncome === "" ? null : Number(familyIncome);
  }
  if (education !== undefined) {
    user.education = {
      qualification: education.qualification || "",
      institution: education.institution || "",
      graduationYear: education.graduationYear ? Number(education.graduationYear) : null,
    };
  }
  if (gender !== undefined) user.gender = gender || null;
  if (cgpa !== undefined) user.cgpa = cgpa === "" ? null : Number(cgpa);
  if (state !== undefined) user.state = state;
  if (preferredCountry !== undefined) user.preferredCountry = preferredCountry;
  if (skills !== undefined) {
    user.skills = Array.isArray(skills)
      ? skills
      : String(skills).split(",").map((s) => s.trim()).filter(Boolean);
  }
  if (interests !== undefined) {
    user.interests = Array.isArray(interests)
      ? interests
      : String(interests).split(",").map((s) => s.trim()).filter(Boolean);
  }

  await user.save();

  res.status(200).json({
    success: true,
    message: "Profile updated successfully",
    user,
  });
});

// @route   POST /api/auth/profile/image
// @desc    Upload/replace the logged-in user's profile picture
// @access  Private
const uploadProfilePicture = asyncHandler(async (req, res) => {
  if (!req.file) {
    res.status(400);
    throw new Error("No image file was uploaded");
  }

  const user = await User.findById(req.user._id);

  // Clean up the previous avatar file from disk (best-effort) before
  // replacing the reference, so old images don't accumulate forever.
  if (user.profileImage) {
    const oldPath = path.join(__dirname, "..", user.profileImage);
    fs.unlink(oldPath, () => {});
  }

  user.profileImage = path.relative(
    path.join(__dirname, ".."),
    req.file.path
  );
  await user.save();

  res.status(200).json({
    success: true,
    message: "Profile picture updated",
    profileImage: user.profileImage,
  });
});

module.exports = {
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
};
