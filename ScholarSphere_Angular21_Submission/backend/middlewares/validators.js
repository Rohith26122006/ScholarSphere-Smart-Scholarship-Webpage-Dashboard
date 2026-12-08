const { body, validationResult } = require("express-validator");

/**
 * Runs after the validation chains below; collects and formats any errors.
 */
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400);
    const message = errors
      .array()
      .map((err) => err.msg)
      .join(", ");
    throw new Error(message);
  }
  next();
};

const registerValidationRules = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Name is required")
    .isLength({ min: 2, max: 100 })
    .withMessage("Name must be between 2 and 100 characters"),
  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email is required")
    .isEmail()
    .withMessage("Please provide a valid email"),
  body("password")
    .notEmpty()
    .withMessage("Password is required")
    .isLength({ min: 6 })
    .withMessage("Password must be at least 6 characters"),
  body("role")
    .optional()
    .isIn(["student", "admin"])
    .withMessage("Role must be either student or admin"),
];

const loginValidationRules = [
  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email is required")
    .isEmail()
    .withMessage("Please provide a valid email"),
  body("password").notEmpty().withMessage("Password is required"),
];

// ------------------ Scholarship Validators ------------------

const scholarshipValidationRules = [
  body("title")
    .trim()
    .notEmpty()
    .withMessage("Title is required")
    .isLength({ max: 200 })
    .withMessage("Title cannot exceed 200 characters"),
  body("provider").trim().notEmpty().withMessage("Provider name is required"),
  body("description")
    .trim()
    .notEmpty()
    .withMessage("Description is required")
    .isLength({ max: 5000 })
    .withMessage("Description cannot exceed 5000 characters"),
  body("amount")
    .notEmpty()
    .withMessage("Amount is required")
    .isFloat({ min: 0 })
    .withMessage("Amount must be a positive number"),
  body("totalSlots")
    .notEmpty()
    .withMessage("Total slots is required")
    .isInt({ min: 1 })
    .withMessage("There must be at least 1 slot"),
  body("applicationStartDate")
    .notEmpty()
    .withMessage("Application start date is required")
    .isISO8601()
    .withMessage("Application start date must be a valid date"),
  body("applicationDeadline")
    .notEmpty()
    .withMessage("Application deadline is required")
    .isISO8601()
    .withMessage("Application deadline must be a valid date")
    .custom((value, { req }) => {
      const start = new Date(req.body.applicationStartDate);
      const deadline = new Date(value);
      if (start && deadline <= start) {
        throw new Error("Deadline must be after the application start date");
      }
      return true;
    }),
  body("category")
    .optional()
    .isIn(["merit", "need-based", "sports", "minority", "research", "other"])
    .withMessage("Invalid category"),
  body("status")
    .optional()
    .isIn(["draft", "active", "closed"])
    .withMessage("Invalid status"),
];

const forgotPasswordValidationRules = [
  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email is required")
    .isEmail()
    .withMessage("Please provide a valid email"),
];

const resetPasswordValidationRules = [
  body("password")
    .notEmpty()
    .withMessage("Password is required")
    .isLength({ min: 6 })
    .withMessage("Password must be at least 6 characters"),
];

const verifyOtpValidationRules = [
  body("otp")
    .trim()
    .notEmpty()
    .withMessage("OTP is required")
    .isLength({ min: 6, max: 6 })
    .withMessage("OTP must be 6 digits")
    .isNumeric()
    .withMessage("OTP must contain only numbers"),
];

const chatMessageValidationRules = [
  body("message")
    .trim()
    .notEmpty()
    .withMessage("Message is required")
    .isLength({ max: 2000 })
    .withMessage("Message cannot exceed 2000 characters"),
];

module.exports = {
  handleValidationErrors,
  registerValidationRules,
  loginValidationRules,
  scholarshipValidationRules,
  forgotPasswordValidationRules,
  resetPasswordValidationRules,
  verifyOtpValidationRules,
  chatMessageValidationRules,
};
