const Scholarship = require("../models/Scholarship");
const Application = require("../models/Application");

const SOON_WINDOW_DAYS = 7;

/**
 * Scores a single scholarship against a student profile.
 *
 * Design: eligibility criteria (gender, income, percentage, state, course)
 * are treated as SOFT signals here, not hard filters - a student slightly
 * outside a criterion still sees the scholarship, with the gap explained,
 * rather than it silently disappearing. Interests/skills are pure bonus
 * signal (relevance, not eligibility) and never lower the score.
 */
function scoreScholarship(scholarship, profile) {
  const reasons = [];
  const missing = [];
  let metCriteria = 0;
  let totalCriteria = 0;

  const elig = scholarship.eligibility || {};

  // Gender
  if (elig.genderRequirement && elig.genderRequirement !== "any") {
    totalCriteria++;
    if (profile.gender && profile.gender === elig.genderRequirement) {
      metCriteria++;
      reasons.push(`Open to ${elig.genderRequirement} applicants like you`);
    } else if (profile.gender) {
      missing.push(`Restricted to ${elig.genderRequirement} applicants`);
    } else {
      missing.push(`Requires gender: ${elig.genderRequirement} (add yours in Profile)`);
    }
  } else {
    reasons.push("Open to all genders");
  }

  // Family income ceiling
  if (elig.maxFamilyIncome) {
    totalCriteria++;
    if (profile.familyIncome != null) {
      if (profile.familyIncome <= elig.maxFamilyIncome) {
        metCriteria++;
        reasons.push("Your family income is within the limit");
      } else {
        missing.push(
          `Family income limit is ₹${elig.maxFamilyIncome.toLocaleString("en-IN")} - yours is above that`
        );
      }
    } else {
      missing.push("Requires family income info (add yours in Profile)");
    }
  }

  // Minimum percentage (approximated from CGPA on a 10-point scale)
  if (elig.minPercentage) {
    totalCriteria++;
    if (profile.cgpa != null) {
      const approxPercentage = profile.cgpa * 9.5; // standard CGPA->% conversion factor
      if (approxPercentage >= elig.minPercentage) {
        metCriteria++;
        reasons.push(`Your CGPA meets the ${elig.minPercentage}% requirement`);
      } else {
        missing.push(`Requires ~${elig.minPercentage}% - your CGPA falls short`);
      }
    } else {
      missing.push("Requires minimum percentage/CGPA (add yours in Profile)");
    }
  }

  // State restriction
  if (elig.stateRestriction) {
    totalCriteria++;
    if (profile.state) {
      if (profile.state.toLowerCase() === elig.stateRestriction.toLowerCase()) {
        metCriteria++;
        reasons.push(`Available in your state (${profile.state})`);
      } else {
        missing.push(`Restricted to ${elig.stateRestriction} residents`);
      }
    } else {
      missing.push(`Restricted to ${elig.stateRestriction} residents (add your state in Profile)`);
    }
  }

  // Course restriction
  if (elig.courseRestriction) {
    totalCriteria++;
    const qualification = (profile.qualification || "").toLowerCase();
    const restriction = elig.courseRestriction.toLowerCase();
    if (qualification && (qualification.includes(restriction) || restriction.includes(qualification))) {
      metCriteria++;
      reasons.push(`Matches your course (${profile.qualification})`);
    } else if (qualification) {
      missing.push(`Intended for ${elig.courseRestriction} students`);
    } else {
      missing.push(`Intended for ${elig.courseRestriction} students (add your qualification in Profile)`);
    }
  }

  // Base score from hard-ish criteria actually present on this scholarship.
  // No criteria at all -> treat as broadly open (85%, not a fabricated 100%).
  let matchPercent = totalCriteria === 0 ? 85 : Math.round((metCriteria / totalCriteria) * 100);

  // Bonus signal: interests/skills relevance (never lowers the score)
  const haystack = `${scholarship.title} ${scholarship.description} ${scholarship.category}`.toLowerCase();
  const interestHits = (profile.interests || []).filter((i) => haystack.includes(i.toLowerCase()));
  const skillHits = (profile.skills || []).filter((s) => haystack.includes(s.toLowerCase()));

  if (interestHits.length > 0) {
    matchPercent = Math.min(100, matchPercent + 8);
    reasons.push(`Matches your interest in ${interestHits[0]}`);
  }
  if (skillHits.length > 0) {
    matchPercent = Math.min(100, matchPercent + 5);
    reasons.push(`Relevant to your skill in ${skillHits[0]}`);
  }

  if (reasons.length === 0) reasons.push("Currently open for applications");

  return { matchPercent, reasons: reasons.slice(0, 3), missing: missing.slice(0, 3) };
}

/**
 * Returns active, not-yet-applied-to scholarships ranked by match
 * percentage against the student's profile.
 */
async function getRecommendations(user, { limit = 6 } = {}) {
  const appliedIds = await Application.find({ student: user._id }).distinct("scholarship");

  const scholarships = await Scholarship.find({
    status: "active",
    applicationDeadline: { $gte: new Date() },
    _id: { $nin: appliedIds },
  }).select(
    "title provider description amount category applicationDeadline totalSlots filledSlots eligibility"
  );

  const profile = {
    gender: user.gender,
    familyIncome: user.familyIncome,
    cgpa: user.cgpa,
    state: user.state,
    qualification: user.education?.qualification,
    interests: user.interests || [],
    skills: user.skills || [],
  };

  const scored = scholarships.map((s) => {
    const { matchPercent, reasons, missing } = scoreScholarship(s, profile);
    return { scholarship: s, matchPercent, reasons, missing };
  });

  scored.sort((a, b) => b.matchPercent - a.matchPercent);

  return scored.slice(0, limit);
}

/**
 * Active scholarships closing within SOON_WINDOW_DAYS - a simple, honest
 * "act now" signal computed straight from real deadline data.
 */
async function getClosingSoon(limit = 5) {
  const now = new Date();
  const soon = new Date(now.getTime() + SOON_WINDOW_DAYS * 24 * 60 * 60 * 1000);

  return Scholarship.find({
    status: "active",
    applicationDeadline: { $gte: now, $lte: soon },
  })
    .sort({ applicationDeadline: 1 })
    .limit(limit)
    .select("title provider amount applicationDeadline");
}

/**
 * "Trending" = active scholarships with the most applications in the last
 * 14 days - real aggregated activity, not a fabricated popularity score.
 */
async function getTrending(limit = 5) {
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);

  const trending = await Application.aggregate([
    { $match: { createdAt: { $gte: since } } },
    { $group: { _id: "$scholarship", applicationCount: { $sum: 1 } } },
    { $sort: { applicationCount: -1 } },
    { $limit: limit },
    {
      $lookup: {
        from: "scholarships",
        localField: "_id",
        foreignField: "_id",
        as: "scholarship",
      },
    },
    { $unwind: "$scholarship" },
    { $match: { "scholarship.status": "active" } },
    {
      $project: {
        applicationCount: 1,
        "scholarship.title": 1,
        "scholarship.provider": 1,
        "scholarship.amount": 1,
        "scholarship.applicationDeadline": 1,
      },
    },
  ]);

  return trending.map((t) => ({ ...t.scholarship, applicationCount: t.applicationCount }));
}

module.exports = { scoreScholarship, getRecommendations, getClosingSoon, getTrending };
