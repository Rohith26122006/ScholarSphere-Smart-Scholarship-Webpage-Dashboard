/**
 * Computes a 0-100 "profile strength" score from real profile fields.
 *
 * IMPORTANT HONESTY NOTE: there is no resume-upload/parsing feature in this
 * app, so this is NOT literal resume-file analysis. It's an honest proxy -
 * how complete and scholarship-ready the student's PROFILE is - labeled as
 * such everywhere it's surfaced in the UI. Each weighted item reflects
 * something a real scholarship reviewer would actually want to see filled
 * in, not an arbitrary number.
 */
function computeProfileStrength(user) {
  const items = [
    { label: "Full name", earned: !!user.name, weight: 5 },
    { label: "Verified email", earned: !!user.isVerified, weight: 10 },
    { label: "Phone number", earned: !!user.phone, weight: 10 },
    { label: "Profile photo", earned: !!user.profileImage, weight: 5 },
    { label: "Education details", earned: !!user.education?.qualification, weight: 15 },
    { label: "Institution name", earned: !!user.education?.institution, weight: 10 },
    { label: "CGPA", earned: user.cgpa != null, weight: 15 },
    { label: "Family income", earned: user.familyIncome != null, weight: 10 },
    { label: "State", earned: !!user.state, weight: 5 },
    { label: "Skills listed", earned: (user.skills || []).length > 0, weight: 10 },
    { label: "Interests listed", earned: (user.interests || []).length > 0, weight: 5 },
  ];

  const earnedWeight = items.filter((i) => i.earned).reduce((sum, i) => sum + i.weight, 0);
  const totalWeight = items.reduce((sum, i) => sum + i.weight, 0);
  const score = Math.round((earnedWeight / totalWeight) * 100);

  const missing = items.filter((i) => !i.earned).map((i) => i.label);

  return { score, missing: missing.slice(0, 4) };
}

/**
 * Generates short, honest insight strings from real dashboard numbers -
 * simple conditional logic over data that was already fetched for the
 * dashboard, not an LLM call (keeps this instant and free to render).
 * Each insight is only included if its underlying condition is genuinely
 * true - no filler insights are ever fabricated to fill space.
 */
function generateInsights({ stats, profileStrength, closingSoonCount, recommendationCount }) {
  const insights = [];

  if (stats.totalApplications === 0) {
    insights.push({
      type: "action",
      text: "You haven't applied to any scholarships yet - browse recommendations below to get started.",
    });
  }

  if (stats.pending > 0) {
    insights.push({
      type: "info",
      text: `You have ${stats.pending} application${stats.pending === 1 ? "" : "s"} awaiting review.`,
    });
  }

  if (stats.approved > 0) {
    insights.push({
      type: "success",
      text: `Congratulations - you've been approved for ${stats.approved} scholarship${stats.approved === 1 ? "" : "s"}!`,
    });
  }

  if (profileStrength.score < 70) {
    insights.push({
      type: "warning",
      text: `Your profile is ${profileStrength.score}% complete. Adding ${profileStrength.missing[0]?.toLowerCase() || "more details"} can improve your scholarship matches.`,
    });
  }

  if (closingSoonCount > 0) {
    insights.push({
      type: "urgent",
      text: `${closingSoonCount} scholarship${closingSoonCount === 1 ? "" : "s"} matching your profile ${closingSoonCount === 1 ? "closes" : "close"} within a week.`,
    });
  }

  if (recommendationCount > 0 && stats.totalApplications < recommendationCount) {
    insights.push({
      type: "info",
      text: `We found ${recommendationCount} scholarship${recommendationCount === 1 ? "" : "s"} that match your profile - check them out below.`,
    });
  }

  return insights.slice(0, 4); // keep the dashboard focused, not a wall of text
}

module.exports = { computeProfileStrength, generateInsights };
