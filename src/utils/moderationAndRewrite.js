import {
  MODERATION_DICTIONARY,
  MODERATION_DISCLAIMER,
} from '../config/moderationDictionary.js';

const STOPWORDS_ONLY = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'but', 'by', 'for', 'from',
  'i', 'in', 'is', 'it', 'me', 'my', 'of', 'on', 'or', 'our', 'so', 'that',
  'the', 'their', 'them', 'they', 'this', 'to', 'us', 'we', 'with', 'you', 'your',
]);

function hasMeaningfulContent(text, wasModerated) {
  if (!text) return false;
  if (!wasModerated) return true;
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const meaningful = words.filter((w) => !STOPWORDS_ONLY.has(w) && w.length > 1);
  return meaningful.length >= 1;
}
function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeSpacingAndPunctuation(text) {
  return text
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([,.;!?])/g, '$1')
    .replace(/([,.;!?]){2,}/g, '$1')
    .replace(/^[,\s;:-]+/, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Local pre-AI moderation using the configurable dictionary.
 * Never logs or persists raw abusive input.
 */
export function moderateComplaint(rawText, dictionary = MODERATION_DICTIONARY) {
  if (!rawText || !rawText.trim()) {
    return {
      sanitizedText: '',
      hadModerationAction: false,
      detectedCategories: [],
      flaggedCount: 0,
      sessionFlaggedTerms: [],
      isEmpty: true,
      disclaimer: MODERATION_DISCLAIMER,
    };
  }

  let working = rawText;
  const categorySet = new Set();
  const termSet = new Set();
  let flaggedCount = 0;

  // 1. Multi-word phrases (threats and inappropriate phrases first)
  const phraseGroups = [
    { category: 'threat', items: dictionary.threats || [] },
    { category: 'inappropriate', items: dictionary.inappropriatePhrases || [] },
  ];

  for (const { category, items } of phraseGroups) {
    // Sort longest-first so multi-word phrases match before shorter substrings
    const sorted = [...items].sort((a, b) => b.length - a.length);
    for (const phrase of sorted) {
      const regex = new RegExp(`\\b${escapeRegex(phrase)}\\b`, 'gi');
      working = working.replace(regex, (match) => {
        categorySet.add(category);
        termSet.add(match.toLowerCase());
        flaggedCount += 1;
        return dictionary.phraseReplacements?.[phrase.toLowerCase()] || '';
      });
    }
  }

  // 2. Obfuscated / leetspeak profanity
  for (const { category, label, regex } of dictionary.obfuscatedPatterns || []) {
    working = working.replace(regex, (match) => {
      categorySet.add(category);
      termSet.add(match.includes('*') || /[!@#$0-9]/.test(match) ? match.toLowerCase() : label);
      flaggedCount += 1;
      return '';
    });
  }

  // 3. Single-word profanity and insults
  const wordGroups = [
    { category: 'profanity', items: dictionary.profanity || [] },
    { category: 'insult', items: dictionary.insults || [] },
  ];

  for (const { category, items } of wordGroups) {
    for (const word of items) {
      const regex = new RegExp(`\\b${escapeRegex(word)}\\b`, 'gi');
      working = working.replace(regex, (match) => {
        categorySet.add(category);
        termSet.add(match.toLowerCase());
        flaggedCount += 1;
        return '';
      });
    }
  }

  const sanitizedText = normalizeSpacingAndPunctuation(working);
  const meaningful = hasMeaningfulContent(sanitizedText, flaggedCount > 0);

  return {
    sanitizedText: meaningful ? sanitizedText : '',
    hadModerationAction: flaggedCount > 0,
    detectedCategories: Array.from(categorySet),
    flaggedCount,
    sessionFlaggedTerms: Array.from(termSet),
    isEmpty: !meaningful,
    disclaimer: MODERATION_DISCLAIMER,
  };
}

/**
 * Compatibility helper used for live form hints without persisting raw terms.
 */
export function detectAndRemoveAbuse(rawText) {
  const res = moderateComplaint(rawText);
  return {
    cleanedText: res.sanitizedText,
    flaggedTerms: res.sessionFlaggedTerms,
    hadAbuse: res.hadModerationAction,
    removedCount: res.flaggedCount,
    detectedCategories: res.detectedCategories,
  };
}

const CATEGORY_KEYWORDS = {
  Electrical: [
    'light', 'lights', 'bulb', 'tube', 'fan', 'ceiling fan', 'ac', 'air conditioner',
    'switch', 'socket', 'outlet', 'power', 'wiring', 'wire', 'short circuit', 'spark',
    'flicker', 'flickering', 'projector', 'voltage', 'electricity', 'blackout',
  ],
  Plumbing: [
    'tap', 'faucet', 'sink', 'pipe', 'leak', 'leaking', 'water', 'cooler', 'drain',
    'clog', 'clogged', 'flush', 'toilet', 'washroom', 'restroom', 'bathroom', 'sewage',
    'overflow', 'flood', 'wet', 'puddle', 'drip', 'dripping',
  ],
  Furniture: [
    'chair', 'desk', 'table', 'bench', 'door', 'hinge', 'lock', 'window', 'locker',
    'cupboard', 'cabinet', 'board', 'whiteboard', 'blackboard', 'podium', 'seat', 'bed',
  ],
  Cleanliness: [
    'clean', 'dirty', 'filthy', 'dust', 'trash', 'bin', 'bins', 'waste', 'garbage',
    'litter', 'smell', 'odor', 'stink', 'sanitize', 'housekeeping', 'sweeping', 'mop',
    'pest', 'cockroach', 'mosquito', 'stain',
  ],
  Infrastructure: [
    'wall', 'ceiling', 'roof', 'floor', 'tile', 'tiles', 'crack', 'cracked', 'stair',
    'stairs', 'railing', 'ramp', 'lift', 'elevator', 'wifi', 'wi-fi', 'internet',
    'network', 'paint', 'plaster', 'road', 'walkway', 'glass', 'gate',
  ],
};

export function suggestCategory(text, fallbackCategory = 'Other') {
  const lower = (text || '').toLowerCase();
  if (!lower.trim()) return fallbackCategory;

  let bestCategory = fallbackCategory;
  let bestScore = 0;

  for (const [cat, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    let score = 0;
    for (const kw of keywords) {
      const regex = new RegExp(`\\b${escapeRegex(kw)}(?:s|es)?\\b`, 'i');
      if (regex.test(lower)) {
        score += kw.includes(' ') ? 2 : 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestCategory = cat;
    }
  }

  return bestCategory;
}

export function evaluateClarity(rawOrSanitizedText, locationDetails = {}, moderation = null) {
  const feedback = [];
  const text = (rawOrSanitizedText || '').trim();

  if (!text) {
    return ['Please enter a brief description of the campus issue before checking or rewriting.'];
  }

  if (moderation?.hadModerationAction) {
    feedback.push(
      `Removed ${moderation.flaggedCount} inappropriate term(s) (${moderation.detectedCategories.join(', ')}) locally before rewriting.`
    );
  }

  if (text.length < 25) {
    feedback.push('Description is brief; adding duration or impact helps maintenance prioritize.');
  }

  if (!locationDetails?.building?.trim()) {
    feedback.push('Building name is missing — specifying Building, Floor, and Room speeds up dispatch.');
  } else if (!locationDetails?.room?.trim()) {
    feedback.push('Consider adding a specific room or nearby landmark for faster technician routing.');
  }

  if (/\b(plz|pls|u|ur|wtf|idk|tbh)\b/i.test(text)) {
    feedback.push('Informal abbreviations were normalized to formal campus request wording.');
  }

  if (/\b(annoying|frustrating|nobody ever fixes|nobody cares|always broken|sick of)\b/i.test(text)) {
    feedback.push('Emotional commentary was separated so the ticket focuses on the physical issue.');
  }

  if (feedback.length === 0) {
    feedback.push('Clear, specific, and respectful — ready for maintenance review.');
  }

  return feedback;
}

const EMOTIONAL_FILLER_SENTENCES = [
  /^this is (?:so |really |very )?(?:annoying|frustrating|ridiculous|unacceptable|pathetic)\.?$/i,
  /^(?:nobody|no one) (?:ever )?(?:fixes|cares|does|checks) anything\.?$/i,
  /^(?:nothing|no one) ever (?:gets fixed|works here)\.?$/i,
  /^(?:i am|we are) (?:so )?(?:sick|tired) of this\.?$/i,
  /^fix this(?: right now| immediately| asap)?\.?$/i,
  /^(?:total|complete) waste of time\.?$/i,
];

function stripEmotionalSentences(text) {
  const rawSentences = text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const kept = rawSentences.filter(
    (s) => !EMOTIONAL_FILLER_SENTENCES.some((rx) => rx.test(s))
  );

  // If every sentence was filtered as filler, fall back to original sanitized text
  return (kept.length > 0 ? kept : rawSentences).join(' ');
}

function cleanSentenceFlow(text) {
  if (!text) return '';
  let result = stripEmotionalSentences(text);

  result = result
    .replace(/\b(plz|pls)\b/gi, 'please')
    .replace(/\bu\b/gi, 'you')
    .replace(/\bur\b/gi, 'your')
    .replace(/\binfo\b/gi, 'information')
    .replace(/\bclassroom fan\b/gi, 'ceiling fan in the classroom')
    .replace(/\bis not working\b/gi, 'is not functioning')
    .replace(/\bnot working at all\b/gi, 'not functioning')
    .replace(/\bnot working\b/gi, 'is not functioning')
    .replace(/\bbroken down\b/gi, 'is out of order')
    .replace(/\bleaking badly and (?:the )?floor is always wet\b/gi, 'leaking, causing water accumulation on the floor')
    .replace(/\bleaking badly\b/gi, 'leaking')
    .replace(/\bfloor is always wet\b/gi, 'causing water accumulation on the floor')
    .replace(/\b(is|are|was|were)\s+\1\b/gi, '$1')
    .replace(/\bi\b/g, 'I')
    .replace(/!+/g, '.');

  const ACRONYMS = new Set(['LED', 'CCTV', 'HVAC', 'WIFI', 'UPS', 'USB', 'HDMI', 'AC']);
  result = result.replace(/\b[A-Z]{3,}\b/g, (word) =>
    ACRONYMS.has(word) ? word : word.toLowerCase()
  );

  result = normalizeSpacingAndPunctuation(result);

  const sentences = result
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const cleaned = s.replace(/^[a-z]/, (c) => c.toUpperCase());
      return /[.!?]$/.test(cleaned) ? cleaned : `${cleaned}.`;
    });

  return sentences.join(' ');
}

const CLOSINGS_BY_TONE = {
  professional: [
    'Kindly arrange an inspection and repair.',
    'Maintenance assistance is requested.',
    'Please schedule the appropriate campus team to inspect and resolve this issue.',
  ],
  urgent: [
    'Prompt maintenance attention is requested to prevent disruption or safety hazards.',
    'Kindly prioritize inspection and repair at the earliest opportunity.',
  ],
  concise: [
    'Please inspect and repair.',
    'Maintenance assistance requested.',
  ],
};

function deriveTitle(cleanedText, category, location) {
  const snippet = cleanedText
    .replace(/[.!?].*$/, '')
    .trim()
    .slice(0, 60);
  if (snippet.length >= 12) {
    const formatted = snippet.charAt(0).toUpperCase() + snippet.slice(1);
    return snippet.length === 60 ? `${formatted}...` : formatted;
  }
  return `${category} issue${location ? ` at ${location}` : ''}`;
}

/**
 * Deterministic rewriting fallback when external Gemini AI is unavailable.
 * Operates strictly on locally sanitized text.
 */
export function deterministicRewrite({
  sanitizedText,
  category = 'Other',
  location = '',
  locationDetails = {},
  tone = 'professional',
  variationIndex = 0,
}) {
  const coreIssue = cleanSentenceFlow(sanitizedText);
  const inferredCategory = suggestCategory(sanitizedText, category);

  if (!coreIssue) {
    return {
      improvedText: '',
      suggestedCategory: inferredCategory,
      suggestedTitle: '',
      clarityFeedback: evaluateClarity('', locationDetails),
    };
  }

  const closings = CLOSINGS_BY_TONE[tone] || CLOSINGS_BY_TONE.professional;
  const closing = closings[variationIndex % closings.length];
  const trimmedLocation = location.trim();

  let improvedText = '';
  if (tone === 'concise') {
    const locPrefix = trimmedLocation ? `[${trimmedLocation}] ` : '';
    improvedText = `${locPrefix}${coreIssue} ${closing}`;
  } else if (tone === 'urgent') {
    const locPhrase = trimmedLocation ? ` at ${trimmedLocation}` : '';
    improvedText = `Urgent ${inferredCategory} Notice${locPhrase}: ${coreIssue} ${closing}`;
  } else {
    // Clean, concise maintenance request matching CampusCare style
    const alreadyMentionsLocation =
      trimmedLocation &&
      locationDetails?.building &&
      coreIssue.toLowerCase().includes(locationDetails.building.trim().toLowerCase());

    if (trimmedLocation && !alreadyMentionsLocation && variationIndex % 2 === 1) {
      const article = /^[aeiou]/i.test(inferredCategory) ? 'an' : 'a';
      improvedText = `Reporting ${article} ${inferredCategory.toLowerCase()} issue at ${trimmedLocation}. ${coreIssue} ${closing}`;
    } else if (trimmedLocation && !alreadyMentionsLocation) {
      improvedText = `${coreIssue} (Location: ${trimmedLocation}.) ${closing}`.replace('.)', ')');
    } else {
      improvedText = `${coreIssue} ${closing}`;
    }
  }

  return {
    improvedText: improvedText.trim(),
    suggestedCategory: inferredCategory,
    suggestedTitle: deriveTitle(coreIssue, inferredCategory, trimmedLocation),
    clarityFeedback: evaluateClarity(sanitizedText, locationDetails),
  };
}
