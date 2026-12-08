const mongoose = require("mongoose");

const documentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true }, // e.g. "Income Certificate"
    filePath: { type: String, required: true }, // relative path on disk
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const applicationSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    scholarship: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Scholarship",
      required: true,
    },

    documents: {
      type: [documentSchema],
      default: [],
    },

    // Free-text answers to eligibility-related questions the student confirms
    // at application time (kept simple for now; can grow into dynamic fields later)
    additionalNotes: {
      type: String,
      maxlength: [2000, "Notes cannot exceed 2000 characters"],
      default: "",
    },

    status: {
      type: String,
      enum: ["pending", "under-review", "approved", "rejected"],
      default: "pending",
    },

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    reviewNotes: {
      type: String,
      maxlength: [1000, "Review notes cannot exceed 1000 characters"],
      default: "",
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

// A student can only apply once per scholarship - enforced at the DB level,
// not just in application logic, so a race condition can't create duplicates.
applicationSchema.index({ student: 1, scholarship: 1 }, { unique: true });

module.exports = mongoose.model("Application", applicationSchema);
