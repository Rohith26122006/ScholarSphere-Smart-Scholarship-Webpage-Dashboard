const mongoose = require("mongoose");

const savedSearchSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    name: {
      type: String,
      required: [true, "A name is required for the saved search"],
      trim: true,
      maxlength: 100,
    },
    // Stored as the raw filter set the frontend already sends to
    // GET /api/scholarships - re-applying a saved search is just replaying
    // these params, no separate query-building logic needed.
    filters: {
      search: { type: String, default: "" },
      categories: { type: [String], default: [] },
      sort: { type: String, default: "deadline-asc" },
      minAmount: { type: Number, default: null },
      maxAmount: { type: Number, default: null },
    },
  },
  { timestamps: true }
);

savedSearchSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("SavedSearch", savedSearchSchema);
