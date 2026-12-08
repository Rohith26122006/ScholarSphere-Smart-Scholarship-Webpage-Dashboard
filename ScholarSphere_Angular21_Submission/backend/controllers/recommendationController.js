const asyncHandler = require("express-async-handler");
const {
  getRecommendations,
  getClosingSoon,
  getTrending,
} = require("../services/recommendationService");

// @route   GET /api/recommendations
// @desc    Personalized scholarship recommendations for the logged-in
//          student, scored against their profile, plus closing-soon and
//          trending lists. All computed from real data - no fabricated
//          scores or placeholder content.
// @access  Private/Student
const getMyRecommendations = asyncHandler(async (req, res) => {
  const [recommendations, closingSoon, trending] = await Promise.all([
    getRecommendations(req.user, { limit: 6 }),
    getClosingSoon(5),
    getTrending(5),
  ]);

  const hasProfileData =
    req.user.gender ||
    req.user.cgpa != null ||
    req.user.state ||
    req.user.familyIncome != null ||
    req.user.education?.qualification ||
    (req.user.interests || []).length > 0;

  res.status(200).json({
    success: true,
    recommendations,
    closingSoon,
    trending,
    // Lets the frontend show a "complete your profile for better matches"
    // nudge honestly, rather than silently showing generic 85% scores.
    profileDataAvailable: !!hasProfileData,
  });
});

module.exports = { getMyRecommendations };
