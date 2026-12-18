import {
  deterministicRewrite,
  evaluateClarity,
  moderateComplaint,
  suggestCategory,
} from '../utils/moderationAndRewrite.js';

const AI_ENDPOINT = '/api/ai/rewrite';
const REQUEST_TIMEOUT_MS = 6000;

/**
 * Runs local moderation only (no external network call).
 * Never stores or logs raw abusive text.
 */
export function runLocalModerationCheck(rawText, locationDetails = {}, selectedCategory = 'Other') {
  const moderation = moderateComplaint(rawText);
  const clarityFeedback = evaluateClarity(rawText, locationDetails, moderation);
  const suggestedCategory = suggestCategory(moderation.sanitizedText, selectedCategory);

  return {
    moderation,
    suggestedCategory,
    clarityFeedback,
  };
}

/**
 * Processes a complaint through:
 *   1. Mandatory local moderation & sanitization
 *   2. Server-side Gemini endpoint (sending ONLY locally sanitized text)
 *   3. Deterministic local fallback if AI is unavailable
 */
export async function processComplaintWithAI({
  rawText,
  selectedCategory = 'Other',
  location = '',
  locationDetails = {},
  tone = 'professional',
  variationIndex = 0,
}) {
  // Step 1: Always inspect and sanitize locally BEFORE any external request.
  const moderation = moderateComplaint(rawText);

  if (moderation.isEmpty) {
    return {
      ok: false,
      error: moderation.hadModerationAction
        ? 'Only inappropriate/abusive text was detected. Please describe the campus issue clearly.'
        : 'Please enter a complaint description before requesting AI assistance.',
      source: 'none',
      sourceLabel: 'No Input',
      moderation,
      improvedText: '',
      suggestedCategory: selectedCategory,
      clarityFeedback: ['Please provide factual details about the campus issue.'],
    };
  }

  // Strictly send ONLY locally sanitized text — never rawText.
  const sanitizedPayload = {
    sanitizedText: moderation.sanitizedText,
    selectedCategory,
    location,
    tone,
    variationIndex,
  };

  // Step 2: Attempt server-side Gemini endpoint (no API key in frontend).
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    const response = await fetch(AI_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sanitizedPayload),
      signal: controller.signal,
    });

    clearTimeout(timer);

    if (response.ok) {
      const data = await response.json();
      if (data?.source === 'gemini' && data?.improvedText) {
        // Defense-in-depth: also verify returned text against local moderation
        const outputCheck = moderateComplaint(data.improvedText);
        const clarityFeedback = Array.isArray(data.clarityFeedback) && data.clarityFeedback.length > 0
          ? data.clarityFeedback
          : evaluateClarity(rawText, locationDetails, moderation);

        return {
          ok: true,
          source: 'gemini',
          sourceLabel: 'Gemini AI Generated',
          fallbackReason: null,
          moderation,
          improvedText: outputCheck.sanitizedText,
          suggestedCategory: data.suggestedCategory || suggestCategory(moderation.sanitizedText, selectedCategory),
          suggestedTitle: data.suggestedTitle || '',
          clarityFeedback,
        };
      }
    }

    let reason = 'Server Gemini integration is not configured or unavailable.';
    try {
      const errData = await response.json();
      if (errData?.reason) reason = errData.reason;
    } catch {
      // Ignore JSON parse failure on non-JSON error responses (e.g., Vite proxy 502/404)
    }

    return buildFallbackResult({
      rawText,
      moderation,
      selectedCategory,
      location,
      locationDetails,
      tone,
      variationIndex,
      reason,
    });
  } catch {
    return buildFallbackResult({
      rawText,
      moderation,
      selectedCategory,
      location,
      locationDetails,
      tone,
      variationIndex,
      reason: 'AI backend server is offline — using deterministic rewriting fallback.',
    });
  }
}

function buildFallbackResult({
  rawText,
  moderation,
  selectedCategory,
  location,
  locationDetails,
  tone,
  variationIndex,
  reason,
}) {
  const fallback = deterministicRewrite({
    sanitizedText: moderation.sanitizedText,
    category: selectedCategory,
    location,
    locationDetails,
    tone,
    variationIndex,
  });

  const clarityFeedback = evaluateClarity(rawText, locationDetails, moderation);

  return {
    ok: true,
    source: 'fallback',
    sourceLabel: 'Deterministic Fallback (AI Unavailable)',
    fallbackReason: reason,
    moderation,
    improvedText: fallback.improvedText,
    suggestedCategory: fallback.suggestedCategory,
    suggestedTitle: fallback.suggestedTitle,
    clarityFeedback,
  };
}
