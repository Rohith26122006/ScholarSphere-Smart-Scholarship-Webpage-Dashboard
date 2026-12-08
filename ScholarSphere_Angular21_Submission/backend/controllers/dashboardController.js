const asyncHandler = require("express-async-handler");
const Application = require("../models/Application");
const Scholarship = require("../models/Scholarship");
const User = require("../models/User");
const { computeProfileStrength, generateInsights } = require("../utils/insightHelpers");
const { getRecommendations, getClosingSoon } = require("../services/recommendationService");

// @route   GET /api/dashboard/student
// @desc    Aggregated stats + recent activity for the logged-in student
// @access  Private/Student
const getStudentDashboard = asyncHandler(async (req, res) => {
  const studentId = req.user._id;

  const [
    totalApplications,
    pendingCount,
    underReviewCount,
    approvedCount,
    rejectedCount,
    recentApplications,
    appliedScholarshipIds,
    documentsAggregate,
  ] = await Promise.all([
    Application.countDocuments({ student: studentId }),
    Application.countDocuments({ student: studentId, status: "pending" }),
    Application.countDocuments({ student: studentId, status: "under-review" }),
    Application.countDocuments({ student: studentId, status: "approved" }),
    Application.countDocuments({ student: studentId, status: "rejected" }),
    Application.find({ student: studentId })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate("scholarship", "title provider amount"),
    Application.find({ student: studentId }).distinct("scholarship"),
    Application.aggregate([
      { $match: { student: studentId } },
      { $project: { docCount: { $size: { $ifNull: ["$documents", []] } } } },
      { $group: { _id: null, total: { $sum: "$docCount" } } },
    ]),
  ]);

  const documentsUploaded = documentsAggregate[0]?.total || 0;

  // Recommend active scholarships the student hasn't already applied to,
  // soonest deadline first - gives them something actionable to do next.
  const recommendedScholarships = await Scholarship.find({
    status: "active",
    _id: { $nin: appliedScholarshipIds },
    applicationDeadline: { $gte: new Date() },
  })
    .sort({ applicationDeadline: 1 })
    .limit(5);

  // Recommendation engine + closing-soon reuse the exact same real logic
  // that powers /api/recommendations - the dashboard's "AI insights" are
  // built from this real data, not a separate fabricated source.
  const [recommendations, closingSoon] = await Promise.all([
    getRecommendations(req.user, { limit: 5 }),
    getClosingSoon(10),
  ]);

  const profileStrength = computeProfileStrength(req.user);

  const statsForInsights = {
    totalApplications,
    pending: pendingCount,
    approved: approvedCount,
  };
  const insights = generateInsights({
    stats: statsForInsights,
    profileStrength,
    closingSoonCount: closingSoon.length,
    recommendationCount: recommendations.length,
  });

  res.status(200).json({
    success: true,
    stats: {
      totalApplications,
      pending: pendingCount,
      underReview: underReviewCount,
      approved: approvedCount,
      rejected: rejectedCount,
      documentsUploaded,
    },
    recentApplications,
    recommendedScholarships,
    insights,
    profileStrength,
    closingSoonCount: closingSoon.length,
  });
});

// @route   GET /api/dashboard/admin
// @desc    Aggregated platform-wide stats for the admin dashboard
// @access  Private/Admin
const getAdminDashboard = asyncHandler(async (req, res) => {
  const [
    totalScholarships,
    activeScholarships,
    draftScholarships,
    closedScholarships,
    totalStudents,
    totalAdmins,
    inactiveUsers,
    totalApplications,
    pendingCount,
    underReviewCount,
    approvedCount,
    rejectedCount,
    slotAggregate,
    disbursedAggregate,
    applicationsNeedingReview,
    scholarshipsNearingDeadline,
    applicationTrendsRaw,
    categoryDistribution,
    recentStudents,
    recentScholarships,
  ] = await Promise.all([
    Scholarship.countDocuments({}),
    Scholarship.countDocuments({ status: "active" }),
    Scholarship.countDocuments({ status: "draft" }),
    Scholarship.countDocuments({ status: "closed" }),
    User.countDocuments({ role: "student" }),
    User.countDocuments({ role: "admin" }),
    User.countDocuments({ isActive: false }),
    Application.countDocuments({}),
    Application.countDocuments({ status: "pending" }),
    Application.countDocuments({ status: "under-review" }),
    Application.countDocuments({ status: "approved" }),
    Application.countDocuments({ status: "rejected" }),
    Scholarship.aggregate([
      {
        $group: {
          _id: null,
          totalSlots: { $sum: "$totalSlots" },
          filledSlots: { $sum: "$filledSlots" },
        },
      },
    ]),
    // Total scholarship amount awarded = sum of scholarship.amount for every
    // approved application (joins Application -> Scholarship via $lookup
    // since amount lives on the scholarship, not the application).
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
      {
        $group: {
          _id: null,
          totalDisbursed: { $sum: "$scholarshipInfo.amount" },
        },
      },
    ]),
    Application.find({ status: { $in: ["pending", "under-review"] } })
      .sort({ createdAt: 1 }) // oldest first - these have been waiting longest
      .limit(5)
      .populate("student", "name email")
      .populate("scholarship", "title"),
    Scholarship.find({
      status: "active",
      applicationDeadline: { $gte: new Date() },
    })
      .sort({ applicationDeadline: 1 })
      .limit(5),
    // Daily application submission counts for the last 14 days - real
    // time-series data (not fabricated), grouped by calendar day.
    Application.aggregate([
      {
        $match: {
          createdAt: { $gte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    // Scholarship count grouped by category - powers the category
    // distribution chart.
    Scholarship.aggregate([
      { $group: { _id: "$category", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    User.find({ role: "student" }).sort({ createdAt: -1 }).limit(5).select("name email createdAt"),
    Scholarship.find({}).sort({ createdAt: -1 }).limit(5).select("title status createdAt totalSlots filledSlots"),
  ]);

  const slots = slotAggregate[0] || { totalSlots: 0, filledSlots: 0 };
  const totalDisbursed = disbursedAggregate[0]?.totalDisbursed || 0;

  // Fill in any missing days in the 14-day window with 0 so the chart shows
  // a continuous line rather than gaps for days with no applications.
  const trendsMap = new Map(applicationTrendsRaw.map((d) => [d._id, d.count]));
  const applicationTrends = [];
  for (let i = 13; i >= 0; i--) {
    const date = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    const key = date.toISOString().split("T")[0];
    applicationTrends.push({ date: key, count: trendsMap.get(key) || 0 });
  }

  res.status(200).json({
    success: true,
    stats: {
      scholarships: {
        total: totalScholarships,
        active: activeScholarships,
        draft: draftScholarships,
        closed: closedScholarships,
      },
      users: {
        students: totalStudents,
        admins: totalAdmins,
        inactive: inactiveUsers,
      },
      applications: {
        total: totalApplications,
        pending: pendingCount,
        underReview: underReviewCount,
        approved: approvedCount,
        rejected: rejectedCount,
      },
      slots: {
        total: slots.totalSlots,
        filled: slots.filledSlots,
        remaining: Math.max(slots.totalSlots - slots.filledSlots, 0),
      },
      totalDisbursed,
    },
    applicationsNeedingReview,
    scholarshipsNearingDeadline,
    applicationTrends,
    categoryDistribution,
    recentStudents,
    recentScholarships,
  });
});

module.exports = { getStudentDashboard, getAdminDashboard };
