const asyncHandler = require("express-async-handler");
const Scholarship = require("../models/Scholarship");
const Application = require("../models/Application");
const User = require("../models/User");
const { notifyAllStudents } = require("../utils/notify");

// @route   GET /api/scholarships/public-stats
// @desc    Lightweight, PII-free platform stats for the public landing page
//          (real counts, not marketing placeholders).
// @access  Public
const getPublicStats = asyncHandler(async (req, res) => {
  const [activeScholarships, totalStudents, disbursedAggregate] = await Promise.all([
    Scholarship.countDocuments({ status: "active" }),
    User.countDocuments({ role: "student" }),
    Application.aggregate([
      { $match: { status: "approved" } },
      {
        $lookup: {
          from: "scholarships",
          localField: "scholarship",
          foreignField: "_id",
          as: "scholarshipInfo",
        },
      },
      { $unwind: "$scholarshipInfo" },
      { $group: { _id: null, total: { $sum: "$scholarshipInfo.amount" }, count: { $sum: 1 } } },
    ]),
  ]);

  const disbursed = disbursedAggregate[0] || { total: 0, count: 0 };

  res.status(200).json({
    success: true,
    stats: {
      activeScholarships,
      totalStudents,
      studentsAwarded: disbursed.count,
      totalDisbursed: disbursed.total,
    },
  });
});

// @route   GET /api/scholarships
// @desc    List scholarships with search/filter/pagination.
//          Public users only ever see "active" scholarships;
//          admins can pass ?status= to see draft/closed ones too.
// @access  Public
const getScholarships = asyncHandler(async (req, res) => {
  const {
    search,
    category,
    categories,
    status,
    minAmount,
    maxAmount,
    sort,
    page = 1,
    limit = 9,
  } = req.query;

  const filter = {};

  // Non-admins (or unauthenticated visitors) can only ever see active scholarships,
  // regardless of what they pass in the query string.
  const isAdmin = req.user?.role === "admin";
  if (isAdmin && status) {
    filter.status = status;
  } else if (!isAdmin) {
    filter.status = "active";
  }

  // `categories` (CSV, e.g. "merit,sports") is additive to the existing
  // single `category` param - multi-select filtering without breaking any
  // existing caller that only ever passed one category.
  if (categories) {
    const list = categories.split(",").map((c) => c.trim()).filter(Boolean);
    if (list.length > 0) filter.category = { $in: list };
  } else if (category) {
    filter.category = category;
  }

  if (search) filter.$text = { $search: search };
  if (minAmount || maxAmount) {
    filter.amount = {};
    if (minAmount) filter.amount.$gte = Number(minAmount);
    if (maxAmount) filter.amount.$lte = Number(maxAmount);
  }

  // Sorting is optional - defaults to the original behavior (soonest
  // deadline first) when not specified, so existing callers are unaffected.
  const SORT_OPTIONS = {
    "deadline-asc": { applicationDeadline: 1 },
    "deadline-desc": { applicationDeadline: -1 },
    "amount-asc": { amount: 1 },
    "amount-desc": { amount: -1 },
    newest: { createdAt: -1 },
  };
  const sortBy = SORT_OPTIONS[sort] || { applicationDeadline: 1 };

  const pageNum = Math.max(Number(page), 1);
  const limitNum = Math.min(Math.max(Number(limit), 1), 50);
  const skip = (pageNum - 1) * limitNum;

  const [scholarships, total] = await Promise.all([
    Scholarship.find(filter)
      .sort(sortBy)
      .skip(skip)
      .limit(limitNum)
      .populate("createdBy", "name email"),
    Scholarship.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    count: scholarships.length,
    total,
    page: pageNum,
    pages: Math.ceil(total / limitNum),
    scholarships,
  });
});

// @route   GET /api/scholarships/:id
// @desc    Get a single scholarship's details
// @access  Public (draft/closed scholarships only visible to admins)
const getScholarshipById = asyncHandler(async (req, res) => {
  const scholarship = await Scholarship.findById(req.params.id).populate(
    "createdBy",
    "name email"
  );

  if (!scholarship) {
    res.status(404);
    throw new Error("Scholarship not found");
  }

  const isAdmin = req.user?.role === "admin";
  if (scholarship.status !== "active" && !isAdmin) {
    res.status(404);
    throw new Error("Scholarship not found");
  }

  // Best-effort recently-viewed tracking for logged-in students - mirrors
  // the notify.js pattern: fire-and-forget, never blocks or fails the
  // actual page load the student is waiting on.
  if (req.user?.role === "student") {
    recordScholarshipView(req.user._id, scholarship._id);
  }

  res.status(200).json({ success: true, scholarship });
});

async function recordScholarshipView(userId, scholarshipId) {
  try {
    const user = await User.findById(userId).select("recentlyViewed");
    user.recentlyViewed = user.recentlyViewed.filter(
      (v) => String(v.scholarship) !== String(scholarshipId)
    );
    user.recentlyViewed.unshift({ scholarship: scholarshipId, viewedAt: new Date() });
    user.recentlyViewed = user.recentlyViewed.slice(0, 10); // cap at 10
    await user.save({ validateBeforeSave: false });
  } catch (err) {
    console.error("Failed to record scholarship view:", err.message);
  }
}

// @route   GET /api/scholarships/suggestions
// @desc    Lightweight autocomplete - matching titles/providers only, for
//          an instant-search dropdown. Deliberately minimal payload (no
//          full scholarship documents) so it stays fast on every keystroke.
// @access  Public
const getSearchSuggestions = asyncHandler(async (req, res) => {
  const { q } = req.query;
  if (!q || q.trim().length < 2) {
    return res.status(200).json({ success: true, suggestions: [] });
  }

  const re = new RegExp(q.trim(), "i");
  const suggestions = await Scholarship.find({
    status: "active",
    $or: [{ title: re }, { provider: re }],
  })
    .select("title provider category")
    .limit(6);

  res.status(200).json({ success: true, suggestions });
});

// @route   GET /api/scholarships/recently-viewed
// @desc    The logged-in student's recently viewed scholarships
// @access  Private/Student
const getRecentlyViewed = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).populate({
    path: "recentlyViewed.scholarship",
    select: "title provider amount status applicationDeadline",
  });

  // Filter out any entries whose scholarship was since deleted
  const items = (user.recentlyViewed || []).filter((v) => v.scholarship);

  res.status(200).json({ success: true, items });
});

// @route   POST /api/scholarships/:id/save
// @desc    Toggle bookmarking a scholarship for the logged-in student
// @access  Private/Student
const toggleSaveScholarship = asyncHandler(async (req, res) => {
  const scholarship = await Scholarship.findById(req.params.id);
  if (!scholarship) {
    res.status(404);
    throw new Error("Scholarship not found");
  }

  const user = await User.findById(req.user._id);
  const alreadySaved = user.savedScholarships.some(
    (id) => String(id) === String(scholarship._id)
  );

  if (alreadySaved) {
    user.savedScholarships = user.savedScholarships.filter(
      (id) => String(id) !== String(scholarship._id)
    );
  } else {
    user.savedScholarships.push(scholarship._id);
  }
  await user.save({ validateBeforeSave: false });

  res.status(200).json({
    success: true,
    saved: !alreadySaved,
    message: alreadySaved ? "Removed from saved scholarships" : "Saved for later",
  });
});

// @route   GET /api/scholarships/saved/list
// @desc    Get the logged-in student's bookmarked scholarships
// @access  Private/Student
const getSavedScholarships = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).populate({
    path: "savedScholarships",
    options: { sort: { applicationDeadline: 1 } },
  });

  res.status(200).json({
    success: true,
    scholarships: user.savedScholarships,
  });
});
const createScholarship = asyncHandler(async (req, res) => {
  const scholarship = await Scholarship.create({
    ...req.body,
    createdBy: req.user._id,
  });

  if (scholarship.status === "active") {
    notifyAllStudents({
      type: "new-scholarship",
      title: "New Scholarship Available",
      message: `"${scholarship.title}" is now open for applications`,
      relatedScholarship: scholarship._id,
    });
  }

  res.status(201).json({
    success: true,
    message: "Scholarship created successfully",
    scholarship,
  });
});

// @route   PUT /api/scholarships/:id
// @desc    Update an existing scholarship
// @access  Private/Admin
const updateScholarship = asyncHandler(async (req, res) => {
  const scholarship = await Scholarship.findById(req.params.id);

  if (!scholarship) {
    res.status(404);
    throw new Error("Scholarship not found");
  }

  // Prevent shrinking totalSlots below what's already been filled
  if (
    req.body.totalSlots !== undefined &&
    Number(req.body.totalSlots) < scholarship.filledSlots
  ) {
    res.status(400);
    throw new Error(
      `Total slots cannot be less than already-filled slots (${scholarship.filledSlots})`
    );
  }

  const previousStatus = scholarship.status;

  Object.assign(scholarship, req.body);
  await scholarship.save(); // triggers schema validation, incl. deadline > startDate

  if (previousStatus !== "active" && scholarship.status === "active") {
    notifyAllStudents({
      type: "new-scholarship",
      title: "New Scholarship Available",
      message: `"${scholarship.title}" is now open for applications`,
      relatedScholarship: scholarship._id,
    });
  }

  res.status(200).json({
    success: true,
    message: "Scholarship updated successfully",
    scholarship,
  });
});

// @route   PATCH /api/scholarships/:id/status
// @desc    Quickly change status (draft/active/closed) without a full update
// @access  Private/Admin
const updateScholarshipStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;

  if (!["draft", "active", "closed"].includes(status)) {
    res.status(400);
    throw new Error("Status must be draft, active, or closed");
  }

  const scholarship = await Scholarship.findById(req.params.id);
  if (!scholarship) {
    res.status(404);
    throw new Error("Scholarship not found");
  }

  const previousStatus = scholarship.status;
  scholarship.status = status;
  await scholarship.save();

  if (previousStatus !== "active" && status === "active") {
    notifyAllStudents({
      type: "new-scholarship",
      title: "New Scholarship Available",
      message: `"${scholarship.title}" is now open for applications`,
      relatedScholarship: scholarship._id,
    });
  }

  res.status(200).json({
    success: true,
    message: `Scholarship status updated to ${status}`,
    scholarship,
  });
});

// @route   DELETE /api/scholarships/:id
// @desc    Delete a scholarship
// @access  Private/Admin
const deleteScholarship = asyncHandler(async (req, res) => {
  const scholarship = await Scholarship.findById(req.params.id);

  if (!scholarship) {
    res.status(404);
    throw new Error("Scholarship not found");
  }

  // NOTE: once the Application module exists, add a check here to block
  // deletion (or cascade-handle) scholarships that already have applications.
  await scholarship.deleteOne();

  res.status(200).json({
    success: true,
    message: "Scholarship deleted successfully",
  });
});

module.exports = {
  getScholarships,
  getScholarshipById,
  createScholarship,
  updateScholarship,
  updateScholarshipStatus,
  deleteScholarship,
  getPublicStats,
  toggleSaveScholarship,
  getSavedScholarships,
  getSearchSuggestions,
  getRecentlyViewed,
};
