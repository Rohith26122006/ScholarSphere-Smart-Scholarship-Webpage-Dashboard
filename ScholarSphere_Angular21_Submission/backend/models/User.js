const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: [2, "Name must be at least 2 characters"],
      maxlength: [100, "Name cannot exceed 100 characters"],
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        "Please provide a valid email address",
      ],
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: [6, "Password must be at least 6 characters"],
      select: false, // never return password by default in queries
    },
    role: {
      type: String,
      enum: ["student", "admin"],
      default: "student",
    },
    phone: {
      type: String,
      trim: true,
      default: "",
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    profileImage: {
      type: String,
      default: "",
    },
    passwordChangedAt: Date,

    // Additive: inputs for the scholarship recommendation engine (Module
    // 11.3). All optional - existing users/documents are unaffected until
    // they choose to fill these in via their Profile page.
    gender: {
      type: String,
      enum: ["male", "female", "other", null],
      default: null,
    },
    cgpa: {
      type: Number,
      min: 0,
      max: 10,
      default: null,
    },
    skills: {
      type: [String],
      default: [],
    },
    interests: {
      type: [String],
      default: [],
    },
    state: {
      type: String,
      trim: true,
      default: "",
    },
    preferredCountry: {
      type: String,
      trim: true,
      default: "",
    },

    // Additive: optional profile enrichment fields. Nothing existing reads
    // or depends on these being present, so this is a pure addition.
    education: {
      qualification: { type: String, trim: true, default: "" },
      institution: { type: String, trim: true, default: "" },
      graduationYear: { type: Number, default: null },
    },
    familyIncome: {
      type: Number,
      default: null,
      min: 0,
    },

    // Additive: lets students bookmark scholarships for later. Default
    // empty array - existing users/documents are completely unaffected.
    // Additive: last-10 recently viewed scholarships, most recent first.
    // Capped in application logic (not a DB-level cap) - see
    // recordScholarshipView in scholarshipController.js.
    recentlyViewed: {
      type: [
        {
          scholarship: { type: mongoose.Schema.Types.ObjectId, ref: "Scholarship" },
          viewedAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },

    savedScholarships: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Scholarship" }],
      default: [],
    },

    // ---------------- Additive fields for password reset + email OTP ----------------
    // All optional/select:false - existing queries, documents, and behavior
    // are completely unaffected by these being added.
    resetPasswordToken: {
      type: String,
      select: false,
    },
    resetPasswordExpire: {
      type: Date,
      select: false,
    },
    emailVerificationOtp: {
      type: String,
      select: false,
    },
    emailVerificationOtpExpire: {
      type: Date,
      select: false,
    },
  },
  { timestamps: true }
);

// ------------------ Middleware ------------------

// Hash password before saving, but only if it was modified
userSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();

  this.password = await bcrypt.hash(this.password, 12);

  // Skip on first creation (no need to invalidate tokens that don't exist yet)
  if (!this.isNew) {
    this.passwordChangedAt = Date.now() - 1000; // -1s to avoid JWT-issued-before race
  }

  next();
});

// ------------------ Instance Methods ------------------

// Compares a plain-text candidate password against the stored hash
userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

// Checks if the password was changed after a given JWT was issued
userSchema.methods.changedPasswordAfter = function (jwtTimestamp) {
  if (!this.passwordChangedAt) return false;
  const changedTimestamp = Math.floor(
    this.passwordChangedAt.getTime() / 1000
  );
  return jwtTimestamp < changedTimestamp;
};

module.exports = mongoose.model("User", userSchema);
