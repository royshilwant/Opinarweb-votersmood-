import * as cheerio from 'cheerio';
import { GoogleGenAI } from '@google/genai';

function getGeminiKeys() {
  return [
    process.env.GEMINI_API_KEY,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY_3,
    process.env.GEMINI_API_KEY_4
  ].filter(Boolean);
}

const MODELS = ['gemini-2.5-flash', 'gemini-3.5-flash-lite'];

export function cleanArticleHtml(html = '') {
  const $ = cheerio.load(html);
  $('script, style, noscript, iframe, svg, nav, footer, header, aside, form, button').remove();

  const title = $('meta[property="og:title"]').attr('content') || $('title').text() || '';
  const blocks = [];

  // Preserve table rows cleanly so candidate lists stay aligned
  $('table tr').each((_, tr) => {
    const cells = $(tr)
      .find('th, td')
      .map((__, el) => $(el).text().replace(/\s+/g, ' ').trim())
      .get()
      .filter(Boolean);
    if (cells.length >= 2) {
      blocks.push(cells.join(' | '));
    }
  });

  // Extract paragraph & list item content
  $('article p, article li, main p, main li, p, li').each((_, el) => {
    const txt = $(el).text().replace(/\s+/g, ' ').trim();
    if (txt.length >= 25 && txt.length <= 1200) {
      blocks.push(txt);
    }
  });

  const deduped = Array.from(new Set(blocks));
  const text = deduped.join('\n').slice(0, 14000);
  return { title: title.trim(), text };
}

function parseJsonArray(rawText = '') {
  const trimmed = String(rawText || '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    const parsed = JSON.parse(candidate);
    return Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.candidates) ? parsed.candidates : []);
  } catch {
    const start = candidate.indexOf('[');
    const end = candidate.lastIndexOf(']');
    if (start !== -1 && end > start) {
      try {
        const parsed = JSON.parse(candidate.slice(start, end + 1));
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
    return [];
  }
}

export async function extractCandidatesFromText({ stateName, title, text, sourceUrl }) {
  const keys = getGeminiKeys();
  if (!keys.length) {
    return { candidates: [], error: 'No GEMINI_API_KEY configured in server/.env' };
  }
  if (!text || text.length < 80) {
    return { candidates: [], error: null };
  }

  const prompt = `You are a strict election data extractor for India's 2027 Assembly elections.
Target State: ${stateName}
Article Title: ${title}
Source URL: ${sourceUrl}

Extract ONLY candidates who are OFFICIALLY ANNOUNCED / DECLARED / NOMINATED for the 2027 ${stateName} Assembly election.
CRITICAL RULES:
- IGNORE speculation, "likely candidate", "may contest", "probable", "sources say", or 2022 past winners unless the article explicitly confirms they are officially re-nominated for 2027.
- If the article contains NO officially declared 2027 candidates for ${stateName}, return [].
- Return ONLY a valid JSON array (no prose). Each item must follow:
{
  "constituency": "Assembly constituency name",
  "party": "Party abbreviation or name (e.g., BJP, INC, SP, AAP, BSP)",
  "candidateName": "Full candidate name",
  "status": "declared" | "nominated" | "withdrawn",
  "evidenceSnippet": "Short verbatim quote (<= 140 chars) confirming the declaration"
}

ARTICLE TEXT:
${text}`;

  let lastError = null;
  for (const apiKey of keys) {
    const ai = new GoogleGenAI({ apiKey });
    for (const model of MODELS) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            temperature: 0
          }
        });
        const rawText = response?.text || '';
        const candidates = parseJsonArray(rawText);
        return { candidates, model, error: null };
      } catch (err) {
        lastError = err?.message || String(err);
      }
    }
  }

  return { candidates: [], error: lastError };
}
