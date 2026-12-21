import { generateLlmText } from './provider.js';

export interface ModerationResult {
  allowed: boolean;
  reason?: string;
}

const ABUSIVE_PATTERNS: RegExp[] = [
  /\b(fuck|fucking|fucker|shit|bitch|asshole|bastard|dick|cunt)\b/i,
  /\b(idiot|moron|loser|scumbag|trash\s+human)\b/i,
  /\b(kill\s+yourself|kys|die\s+you|hate\s+you\s+all)\b/i,
  /\b(slur|chutiya|madarchod|bhenchod|harami|kamina|bc|mc)\b/i,
];

function checkLocalBlocklist(text: string): ModerationResult {
  const normalized = text.toLowerCase().replace(/[@$!*_.-]+/g, '');
  for (const pattern of ABUSIVE_PATTERNS) {
    if (pattern.test(text) || pattern.test(normalized)) {
      return {
        allowed: false,
        reason: 'Message contains abusive or offensive language.',
      };
    }
  }
  return { allowed: true };
}

export async function moderateChatMessage(text: string): Promise<ModerationResult> {
  // Stage 1: fast deterministic filter (zero latency, works offline/no API key)
  const local = checkLocalBlocklist(text);
  if (!local.allowed) return local;

  // Stage 2: LLM moderation classifier (when GEMINI_API_KEY is configured)
  const raw = await generateLlmText({
    systemPrompt:
      'You are a strict chat moderator for a live cricket fan chat. Respond ONLY with JSON: {"allowed": boolean, "reason": string}. Block hate speech, harassment, slurs, profanity, threats, and personal attacks. Allow friendly sports banter and excitement.',
    userPrompt: `Moderate this chat message:\n"${text.replace(/"/g, '\\"')}"`,
    timeoutMs: 2500,
    maxTokens: 80,
    temperature: 0,
    jsonMode: true,
  });

  if (!raw) {
    return { allowed: true };
  }

  try {
    const parsed = JSON.parse(raw) as { allowed?: boolean; reason?: string };
    if (parsed.allowed === false) {
      return {
        allowed: false,
        reason: parsed.reason || 'Message flagged as abusive by moderation.',
      };
    }
  } catch {
    // Fail open if LLM returned malformed JSON after passing local filter
  }

  return { allowed: true };
}
