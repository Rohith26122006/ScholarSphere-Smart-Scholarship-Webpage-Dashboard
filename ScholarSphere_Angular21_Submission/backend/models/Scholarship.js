const mongoose = require("mongoose");

const scholarshipSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Scholarship title is required"],
      trim: true,
      maxlength: [200, "Title cannot exceed 200 characters"],
    },
    provider: {
      type: String,
      required: [true, "Provider/organization name is required"],
      trim: true,
    },
    description: {
      type: String,
      required: [true, "Description is required"],
      maxlength: [5000, "Description cannot exceed 5000 characters"],
    },
    category: {
      type: String,
      enum: ["merit", "need-based", "sports", "minority", "research", "other"],
      default: "other",
    },
    amount: {
      type: Number,
      required: [true, "Scholarship amount is required"],
      min: [0, "Amount cannot be negative"],
    },

    // ---------------- Eligibility Criteria ----------------
    eligibility: {
      minQualification: {
        type: String,
        trim: true,
        default: "",
      },
      maxFamilyIncome: {
        type: Number,
        min: 0,
        default: null, // null = no income restriction
      },
      minPercentage: {
        type: Number,
        min: 0,
        max: 100,
        default: 0,
      },
      genderRequirement: {
        type: String,
        enum: ["any", "male", "female", "other"],
        default: "any",
      },
      stateRestriction: {
        type: String,
        trim: true,
        default: "", // empty = open to all states
      },
      courseRestriction: {
        type: String,
        trim: true,
        default: "", // empty = open to all courses
      },
    },

    documentsRequired: {
      type: [String],
      default: ["Aadhar Card", "Income Certificate", "Marksheet"],
    },

    totalSlots: {
      type: Number,
      required: [true, "Total number of slots is required"],
      min: [1, "There must be at least 1 slot"],
    },
    filledSlots: {
      type: Number,
      default: 0,
      min: 0,
    },

    applicationStartDate: {
      type: Date,
      required: [true, "Application start date is required"],
    },
    applicationDeadline: {
      type: Date,
      required: [true, "Application deadline is required"],
      validate: {
        validator: function (value) {
          // 'this' refers to the document being validated on creation;
          // on updates via findByIdAndUpdate this validator is skipped
          // unless runValidators + context: 'query' is set (handled in controller).
          return !this.applicationStartDate || value > this.applicationStartDate;
        },
        message: "Deadline must be after the application start date",
      },
    },

    status: {
      type: String,
      enum: ["draft", "active", "closed"],
      default: "draft",
    },

    thumbnail: {
      type: String,
      default: "",
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

// Index to speed up the most common public queries (status + deadline sort)
scholarshipSchema.index({ status: 1, applicationDeadline: 1 });
scholarshipSchema.index({ title: "text", description: "text", provider: "text" });

// Virtual: remaining slots, computed on the fly rather than stored
scholarshipSchema.virtual("remainingSlots").get(function () {
  return Math.max(this.totalSlots - this.filledSlots, 0);
});

scholarshipSchema.set("toJSON", { virtuals: true });
scholarshipSchema.set("toObject", { virtuals: true });

module.exports = mongoose.model("Scholarship", scholarshipSchema);
