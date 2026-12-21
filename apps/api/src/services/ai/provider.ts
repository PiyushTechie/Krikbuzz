import { config } from '../../config.js';

export interface LlmOptions {
  systemPrompt?: string;
  userPrompt: string;
  timeoutMs?: number;
  maxTokens?: number;
  temperature?: number;
  jsonMode?: boolean;
}

export function isLlmConfigured(): boolean {
  return config.GEMINI_API_KEY.trim().length > 0;
}

/**
 * Provider-agnostic LLM text generator (uses Gemini REST API when configured).
 * Returns null cleanly if no API key is present or on timeout/error so callers
 * can apply deterministic fallbacks without ever crashing or blocking the feed.
 */
export async function generateLlmText(options: LlmOptions): Promise<string | null> {
  if (!isLlmConfigured()) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 4000);

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      config.GEMINI_MODEL
    )}:generateContent?key=${encodeURIComponent(config.GEMINI_API_KEY)}`;

    const body: Record<string, unknown> = {
      contents: [{ role: 'user', parts: [{ text: options.userPrompt }] }],
      generationConfig: {
        maxOutputTokens: options.maxTokens ?? 256,
        temperature: options.temperature ?? 0.3,
        ...(options.jsonMode ? { responseMimeType: 'application/json' } : {}),
      },
    };

    if (options.systemPrompt) {
      body.systemInstruction = {
        parts: [{ text: options.systemPrompt }],
      };
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      return null;
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return text && text.length > 0 ? text : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
