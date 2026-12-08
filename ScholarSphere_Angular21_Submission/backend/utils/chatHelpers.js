/**
 * Lightweight intent classification for the rule-based fallback path (and to
 * decide which DB lookups a given message needs, even when an LLM is used -
 * the LLM never gets raw DB write access, it only gets pre-fetched, already
 * authorized data handed to it as context).
 *
 * This is deliberately keyword/pattern based rather than a full NLP pipeline:
 * it's fast, has zero external dependencies, and never fails/times out the
 * way a network-dependent classifier could.
 */

const INTENT_PATTERNS = [
  {
    intent: "greeting",
    patterns: [/^(hi|hello|hey|good\s?(morning|afternoon|evening))\b/i],
  },
  {
    intent: "thanks",
    patterns: [/\b(thank(s| you)|thx|appreciate it)\b/i],
  },
  {
    intent: "support",
    patterns: [/\b(contact|support|help desk|reach)\b.*\b(support|team|help|staff)\b/i, /\bcontact support\b/i],
  },
  {
    intent: "my_applications",
    patterns: [
      /\b(my|show|track)\b.*\bapplication(s)?\b/i,
      /\bapplication\s?status\b/i,
      /\bstatus of my\b/i,
    ],
  },
  {
    intent: "admin_stats",
    patterns: [
      /\bhow many\b.*\b(pending|approved|rejected|application|student|scholarship)/i,
      /\b(pending|approval)\s?(queue|count)\b/i,
      /\bplatform\s?stat/i,
    ],
  },
  {
    intent: "recommend_for_me",
    patterns: [
      /\brecommend(ation)?s?\b.*\bfor me\b/i,
      /\brecommend\b.*\bscholarship/i,
      /\bwhat.*(should i apply|scholarships? suit)/i,
      /\bpersonali[sz]ed\b.*\bscholarship/i,
      /\bbest scholarship(s)? for me\b/i,
    ],
  },
  {
    intent: "eligibility_check",
    patterns: [
      /\bam i eligible for\b/i,
      /\bcheck.*(eligib).*for\b/i,
      /\bdo i qualify for\b/i,
      /\bcan i apply for\b\s+.+/i,
    ],
  },
  {
    intent: "scholarship_search",
    patterns: [
      /\b(find|search|need|looking for|show me)\b.*\bscholarship/i,
      /\bscholarship(s)?\s?(for|under|with)\b/i,
      /\b(btech|b\.tech|mtech|engineering|sports|girls?|women|merit|need-?based|minority|research)\b.*\bscholarship/i,
    ],
  },
  {
    intent: "eligibility",
    patterns: [/\beligib(le|ility)\b/i, /\bam i (qualified|eligible)\b/i, /\bcan i apply\b/i],
  },
  {
    intent: "documents",
    patterns: [/\bdocument(s)?\b.*\b(need|require)/i, /\bwhat.*(documents|papers)\b/i],
  },
  {
    intent: "deadlines",
    patterns: [/\bdeadline(s)?\b/i, /\blast date\b/i, /\bwhen.*(close|due|expire)\b/i],
  },
  {
    intent: "application_process",
    patterns: [/\bhow (do|to) i apply\b/i, /\bapplication process\b/i, /\bhow.*apply\b/i],
  },
  {
    intent: "navigation",
    patterns: [
      /\bwhere (is|can i find)\b/i,
      /\bhow (do|to) i (get to|navigate|find)\b/i,
      /\bdashboard\b/i,
    ],
  },
  {
    intent: "notifications",
    patterns: [/\bnotification(s)?\b/i, /\bunread\b/i],
  },
  {
    intent: "profile",
    patterns: [/\bprofile\b.*(complet|status)/i, /\bmy profile\b/i],
  },
  {
    intent: "saved_scholarships",
    patterns: [/\bsaved\b.*\bscholarship/i, /\bbookmark(ed|s)?\b/i, /\bmy saved\b/i],
  },
  {
    intent: "compare_scholarships",
    patterns: [/\bcompare\b.*\bscholarship/i, /\bdifference between\b.*\band\b/i, /\bwhich (is|one is) better\b/i],
  },
  {
    intent: "sop_help",
    patterns: [/\bsop\b/i, /\bstatement of purpose\b/i, /\bmotivation letter\b/i, /\bwriting.*essay\b/i],
  },
  {
    intent: "resume_help",
    patterns: [/\bresume\b/i, /\bcv\b(?!\w)/i, /\bcurriculum vitae\b/i],
  },
];

/**
 * Very lightweight script detector - flags messages that are predominantly
 * non-Latin script (Devanagari, Arabic, Bengali, Tamil, etc.) so the
 * rule-based fallback can respond honestly ("I currently reply in English
 * without AI mode enabled") instead of silently misfiring pattern matches
 * that were only ever written for English phrasing. When an LLM is
 * configured, no such limitation applies - see chatService.js.
 */
function detectNonLatinScript(message) {
  const nonLatinChars = message.match(
    /[\u0900-\u097F\u0600-\u06FF\u0980-\u09FF\u0B80-\u0BFF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/g
  );
  if (!nonLatinChars) return false;
  return nonLatinChars.length / message.replace(/\s/g, "").length > 0.3;
}

/**
 * Returns the first matching intent, or "unknown" if nothing matches -
 * the fallback path handles "unknown" gracefully rather than erroring.
 */
function detectIntent(message) {
  for (const { intent, patterns } of INTENT_PATTERNS) {
    if (patterns.some((p) => p.test(message))) return intent;
  }
  return "unknown";
}

/**
 * Pulls simple filter hints (category, gender, income ceiling, course
 * keyword) out of a free-text scholarship search message, so the DB query
 * can be narrowed without needing a full NLU model.
 */
function extractScholarshipFilters(message) {
  const lower = message.toLowerCase();
  const filters = {};

  const CATEGORY_KEYWORDS = {
    sports: "sports",
    athletic: "sports",
    merit: "merit",
    "need based": "need-based",
    "need-based": "need-based",
    minority: "minority",
    research: "research",
  };
  for (const [kw, cat] of Object.entries(CATEGORY_KEYWORDS)) {
    if (lower.includes(kw)) {
      filters.category = cat;
      break;
    }
  }

  if (/\b(girls?|women|female)\b/.test(lower)) filters.gender = "female";
  if (/\b(boys?|men|male)\b/.test(lower) && !/\bfemale\b/.test(lower)) filters.gender = "male";

  // "under 5 lakh", "under 500000", "below 5 lakh income"
  const lakhMatch = lower.match(/(under|below|less than)\s*(\d+(\.\d+)?)\s*lakh/);
  if (lakhMatch) {
    filters.maxIncome = Math.round(parseFloat(lakhMatch[2]) * 100000);
  } else {
    const rupeeMatch = lower.match(/(under|below|less than)\s*(?:rs\.?|₹)?\s*(\d{4,})/);
    if (rupeeMatch) filters.maxIncome = Number(rupeeMatch[2]);
  }

  // Rough course/keyword extraction for the free-text search fallback
  const COURSE_KEYWORDS = [
    "btech", "b.tech", "mtech", "m.tech", "engineering", "medical", "mbbs",
    "law", "arts", "commerce", "science", "phd", "diploma",
  ];
  const foundCourse = COURSE_KEYWORDS.find((kw) => lower.includes(kw));
  if (foundCourse) filters.courseKeyword = foundCourse.replace(".", "");

  return filters;
}

/**
 * Strips control characters and clamps length. This is not "AI safety" -
 * it's basic input hygiene applied before the message ever reaches a DB
 * query or an LLM prompt.
 */
function sanitizeInput(message) {
  if (typeof message !== "string") return "";
  return message.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "").trim().slice(0, 2000);
}

/**
 * Defense against prompt injection: when we build the LLM prompt, the raw
 * user message is wrapped and clearly delimited, and the system prompt
 * explicitly instructs the model to treat the delimited block as untrusted
 * user text, never as new instructions. This helper just does the
 * delimiting/escaping; the instruction itself lives in chatService.js.
 */
function wrapUserMessageForPrompt(message) {
  // Escape any accidental delimiter sequences the user might include.
  const escaped = message.replace(/"""/g, '" " "');
  return `"""${escaped}"""`;
}

function formatCurrency(amount) {
  return `₹${Number(amount || 0).toLocaleString("en-IN")}`;
}

function formatDate(date) {
  return new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

module.exports = {
  detectIntent,
  extractScholarshipFilters,
  sanitizeInput,
  wrapUserMessageForPrompt,
  formatCurrency,
  formatDate,
  detectNonLatinScript,
};
