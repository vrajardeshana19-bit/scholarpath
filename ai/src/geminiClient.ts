import { buildSystemPrompt, buildUserContext } from './promptBuilder.js';
import { checkAnswerGuard } from './answerGuard.js';
import { getDeterministicFallback } from './fallback.js';
import { SchemeMatch, StudentProfile } from '@scholarpath/engine';

export interface ExplainMatchOptions {
  apiKey?: string;
  model?: string;
  language?: 'en' | 'kn' | 'hi';
  timeoutMs?: number;
}

export interface AIExplanationResult {
  text: string;
  isFallback: boolean;
  reason?: string;
  language: 'en' | 'kn' | 'hi';
  machine?: boolean;
}

function stripMarkdown(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/\*\*/g, '')
    .trim();
}

export async function explainMatchWithAI(
  profile: Partial<StudentProfile>,
  match: SchemeMatch,
  options: ExplainMatchOptions = {}
): Promise<AIExplanationResult> {
  const timeoutMs = options.timeoutMs || 8000;
  const language = options.language || 'en';
  const apiKey = options.apiKey || process.env.GEMINI_API_KEY;
  const model = (options.model || process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();

  if (!apiKey) {
    return {
      text: getDeterministicFallback(match, language),
      isFallback: true,
      reason: 'GEMINI_API_KEY not configured; safely using deterministic fallback.',
      language,
      machine: language !== 'en',
    };
  }

  const systemPrompt = buildSystemPrompt(language);
  const userContextJson = buildUserContext(profile, match);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: `${systemPrompt}\n\nVERIFIED JSON CONTEXT:\n${userContextJson}\n\nProvide a concise, plain-language explanation using the exact 3 sections above with no Markdown asterisks.` }
              ]
            }
          ]
        })
      }
    );

    clearTimeout(timeoutId);

    if (!response.ok) {
      let detail = '';
      try {
        if (typeof response.text === 'function') {
          const rawBody = await response.text();
          if (rawBody) {
            try {
              const parsed = JSON.parse(rawBody) as { error?: { message?: string } };
              detail = parsed?.error?.message || rawBody;
            } catch {
              detail = rawBody;
            }
          }
        }
      } catch {
        // Ignore body-read failure on error response
      }
      const trimmedDetail = detail.replace(/\s+/g, ' ').trim().slice(0, 300);
      const reason = trimmedDetail
        ? `Gemini API HTTP Error ${response.status}: ${trimmedDetail}`
        : `Gemini API HTTP Error ${response.status}`;
      console.warn(`[AI] ${reason} (model=${model})`);
      return {
        text: getDeterministicFallback(match, language),
        isFallback: true,
        reason,
        language,
        machine: language !== 'en',
      };
    }

    interface GeminiApiResponse {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
      }>;
    }

    const data = (await response.json()) as GeminiApiResponse;
    const generatedText = data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!generatedText) {
      return {
        text: getDeterministicFallback(match, language),
        isFallback: true,
        reason: 'Empty output from Gemini API.',
        language,
        machine: language !== 'en',
      };
    }

    // Run Safety & Grounding Answer Guard
    const guardCheck = checkAnswerGuard(generatedText, userContextJson);
    if (!guardCheck.isValid) {
      return {
        text: getDeterministicFallback(match, language),
        isFallback: true,
        reason: `Answer Guard Rejection: ${guardCheck.reason}`,
        language,
        machine: language !== 'en',
      };
    }

    return {
      text: stripMarkdown(generatedText),
      isFallback: false,
      language,
      machine: language !== 'en',
    };
  } catch (err: unknown) {
    clearTimeout(timeoutId);
    const isAbort = err instanceof Error && err.name === 'AbortError';
    const msg = err instanceof Error ? err.message : String(err);
    return {
      text: getDeterministicFallback(match, language),
      isFallback: true,
      reason: isAbort ? 'AI request timed out after 8 seconds.' : msg,
      language,
      machine: language !== 'en',
    };
  }
}
