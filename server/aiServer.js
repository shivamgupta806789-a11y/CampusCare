import http from 'node:http';
import { moderateComplaint, suggestCategory } from '../src/utils/moderationAndRewrite.js';

const PORT = Number(process.env.PORT || 3001);
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const ALLOWED_CATEGORIES = [
  'Electrical',
  'Plumbing',
  'Furniture',
  'Cleanliness',
  'Infrastructure',
  'Other',
];

function sendJson(res, statusCode, body) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function readJsonBody(req, maxBytes = 32 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        resolve(parsed);
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

async function callGemini({ sanitizedText, selectedCategory, location, tone, variationIndex }) {
  const prompt = [
    'You are CampusCare, a college campus facility maintenance assistant.',
    'Rewrite the sanitized student issue report into a polite, clear, professional maintenance request.',
    `Tone requested: ${tone || 'professional'} (variation #${Number(variationIndex || 0) + 1}).`,
    `Location provided: ${location || 'Not specified'}.`,
    `Currently selected category: ${selectedCategory || 'Other'}.`,
    `Allowed categories: ${ALLOWED_CATEGORIES.join(', ')}.`,
    'Return valid JSON with exact keys:',
    '- "improvedText": string (concise, actionable, respectful maintenance request)',
    '- "suggestedCategory": string (must be one of the allowed categories)',
    '- "suggestedTitle": string (short 4-9 word title)',
    '- "clarityFeedback": array of 1-3 short strings giving constructive clarity notes',
    '',
    `Sanitized complaint text: "${sanitizedText}"`,
  ].join('\n');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    GEMINI_MODEL
  )}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;

  const apiResponse = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.35,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!apiResponse.ok) {
    throw new Error(`Gemini API returned HTTP ${apiResponse.status}`);
  }

  const result = await apiResponse.json();
  const rawContent = result?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const parsed = JSON.parse(rawContent);

  const suggestedCategory = ALLOWED_CATEGORIES.includes(parsed.suggestedCategory)
    ? parsed.suggestedCategory
    : suggestCategory(sanitizedText, selectedCategory);

  return {
    improvedText: String(parsed.improvedText || '').trim(),
    suggestedCategory,
    suggestedTitle: String(parsed.suggestedTitle || '').trim(),
    clarityFeedback: Array.isArray(parsed.clarityFeedback)
      ? parsed.clarityFeedback.map(String).slice(0, 3)
      : [],
  };
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/api/health') {
    sendJson(res, 200, {
      ok: true,
      geminiConfigured: Boolean(GEMINI_API_KEY),
    });
    return;
  }

  if (req.method === 'POST' && req.url === '/api/ai/rewrite') {
    if (!GEMINI_API_KEY) {
      sendJson(res, 200, {
        available: false,
        source: 'fallback',
        reason: 'GEMINI_API_KEY is not configured on the server. Using deterministic fallback.',
      });
      return;
    }

    try {
      const body = await readJsonBody(req);
      // Defense-in-depth: locally sanitize again before calling Gemini; never log input text.
      const moderation = moderateComplaint(String(body.sanitizedText || ''));
      if (moderation.isEmpty) {
        sendJson(res, 400, {
          available: false,
          reason: 'Input is empty after local moderation.',
        });
        return;
      }

      const aiData = await callGemini({
        sanitizedText: moderation.sanitizedText,
        selectedCategory: body.selectedCategory,
        location: body.location,
        tone: body.tone,
        variationIndex: body.variationIndex,
      });

      sendJson(res, 200, {
        available: true,
        source: 'gemini',
        ...aiData,
      });
    } catch {
      sendJson(res, 502, {
        available: false,
        reason: 'Gemini service request failed. Falling back to deterministic rewriter.',
      });
    }
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, () => {
  // Never log API keys or complaint contents
  console.log(`CampusCare AI proxy listening on http://localhost:${PORT} (Gemini configured: ${Boolean(GEMINI_API_KEY)})`);
});
