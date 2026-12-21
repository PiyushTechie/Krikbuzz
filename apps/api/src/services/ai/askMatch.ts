import {
  computePlayerStats,
  computeScorecard,
  type Ball,
  type BatterStats,
  type BowlerStats,
  type MatchSummary,
  type OverSummary,
  type Scorecard,
} from '@krikbuzz/shared';
import { generateLlmText } from './provider.js';

export interface MatchFactSheet {
  matchTitle: string;
  teamA: string;
  teamB: string;
  status: MatchSummary['status'];
  scorecard: Scorecard;
  batters: BatterStats[];
  bowlers: BowlerStats[];
  overs: OverSummary[];
  fallOfWickets: Array<{ innings: number; over: string; batter: string; wicketType: string }>;
  topScorer: BatterStats | null;
  topWicketTaker: BowlerStats | null;
  highestOver: OverSummary | null;
  totalBallsRecorded: number;
}

export function buildMatchFactSheet(
  match: MatchSummary,
  balls: Ball[]
): MatchFactSheet {
  const scorecard = computeScorecard(
    match.id,
    balls,
    match.teamA,
    match.teamB,
    match.currentInnings
  );
  const { batters, bowlers, overs } = computePlayerStats(balls);

  const fallOfWickets = balls
    .filter((b) => b.isWicket)
    .map((b) => ({
      innings: b.innings,
      over: `${b.over}.${b.ballInOver}`,
      batter: b.striker,
      wicketType: b.wicketType ?? 'out',
    }));

  const topScorer = batters.length > 0 ? batters[0] : null;
  const topWicketTaker =
    bowlers.length > 0 && bowlers[0].wickets > 0 ? bowlers[0] : null;
  const highestOver =
    overs.length > 0
      ? [...overs].sort((a, b) => b.runs - a.runs)[0]
      : null;

  return {
    matchTitle: match.title,
    teamA: match.teamA,
    teamB: match.teamB,
    status: match.status,
    scorecard,
    batters,
    bowlers,
    overs,
    fallOfWickets,
    topScorer,
    topWicketTaker,
    highestOver,
    totalBallsRecorded: balls.length,
  };
}

/**
 * Post-generation numeric anti-hallucination guardrail.
 * Extracts numeric tokens from the LLM answer and checks that each one
 * actually appears in the serialized Match Fact Sheet (allowing 0, 1, 2, 3
 * for harmless phrasing like "1st innings" or "top 3").
 */
export function verifyNumbersGrounded(answer: string, factSheet: MatchFactSheet): boolean {
  const serialized = JSON.stringify(factSheet);
  const allowedTokens = new Set<string>(serialized.match(/\d+(?:\.\d+)?/g) ?? []);
  // Also permit over display strings like 1-based over numbers (over + 1)
  for (const ov of factSheet.overs) {
    allowedTokens.add(String(ov.over + 1));
  }

  const answerNumbers = answer.match(/\d+(?:\.\d+)?/g) ?? [];
  for (const num of answerNumbers) {
    if (num === '0' || num === '1' || num === '2' || num === '3') continue;
    if (!allowedTokens.has(num)) {
      return false;
    }
  }
  return true;
}

const UNANSWERABLE_PATTERN =
  /\b(weather|rain|temperature|pitch report|stadium capacity|career|icc ranking|salary|contract|jersey|wife|age|birthday|who will win|predict|next match|toss)\b/i;

const REFUSAL_TEXT =
  "I can only answer questions using the live match data recorded so far. I don't have data to answer that question.";

export function deterministicAnswer(
  question: string,
  factSheet: MatchFactSheet
): string {
  const q = question.toLowerCase();

  if (UNANSWERABLE_PATTERN.test(q)) {
    return REFUSAL_TEXT;
  }

  if (factSheet.totalBallsRecorded === 0) {
    return "No deliveries have been bowled yet in this match cycle, so I can't answer that yet.";
  }

  if (/(top|highest|leading).*(scorer|run|batter|batsman)|most runs/.test(q)) {
    const top = factSheet.topScorer;
    if (!top) return REFUSAL_TEXT;
    return `${top.name} is the top scorer with ${top.runs} runs off ${top.balls} balls (SR ${top.strikeRate}, ${top.fours} fours, ${top.sixes} sixes).`;
  }

  if (/(top|best|leading).*(bowler|wicket)|most wickets/.test(q)) {
    const top = factSheet.topWicketTaker;
    if (!top) return 'No wickets have fallen yet in this match cycle.';
    return `${top.name} leads the wickets with ${top.wickets} wicket${top.wickets === 1 ? '' : 's'} for ${top.runs} runs in ${top.overs} overs (economy ${top.economy}).`;
  }

  if (/(run rate|crr|economy)/.test(q)) {
    return `The current run rate is ${factSheet.scorecard.runRate} at ${factSheet.scorecard.runs}/${factSheet.scorecard.wickets} in ${factSheet.scorecard.overs} overs.`;
  }

  if (/(score|total|target|overs|status)/.test(q)) {
    const targetBit =
      factSheet.scorecard.target !== null
        ? ` Target is ${factSheet.scorecard.target}.`
        : '';
    return `Current score is ${factSheet.scorecard.runs}/${factSheet.scorecard.wickets} in ${factSheet.scorecard.overs} overs (RR ${factSheet.scorecard.runRate}).${targetBit}`;
  }

  if (/(biggest|highest|most expensive).*over/.test(q)) {
    const ov = factSheet.highestOver;
    if (!ov) return REFUSAL_TEXT;
    return `The highest-scoring over so far is innings ${ov.innings}, over ${ov.over + 1} with ${ov.runs} runs and ${ov.wickets} wicket${ov.wickets === 1 ? '' : 's'}.`;
  }

  if (/(wicket|out|dismiss)/.test(q)) {
    if (factSheet.fallOfWickets.length === 0) {
      return 'No wickets have fallen yet in this match cycle.';
    }
    const list = factSheet.fallOfWickets
      .map((w) => `${w.batter} (${w.wicketType} at ${w.over})`)
      .join(', ');
    return `Fall of wickets: ${list}.`;
  }

  return `Current score is ${factSheet.scorecard.runs}/${factSheet.scorecard.wickets} in ${factSheet.scorecard.overs} overs. Top scorer: ${factSheet.topScorer?.name ?? 'N/A'} (${factSheet.topScorer?.runs ?? 0}). I can only answer stats present in the live match data.`;
}

export async function answerMatchQuestion(
  question: string,
  factSheet: MatchFactSheet
): Promise<string> {
  if (UNANSWERABLE_PATTERN.test(question)) {
    return REFUSAL_TEXT;
  }

  const aiAnswer = await generateLlmText({
    systemPrompt: [
      'You are Krikbuzz Live Q&A assistant.',
      'Answer strictly and concisely using ONLY the JSON match fact sheet provided.',
      'NEVER invent, estimate, or extrapolate any statistic, name, or number.',
      'If the fact sheet cannot answer the question, reply verbatim:',
      `"${REFUSAL_TEXT}"`,
    ].join(' '),
    userPrompt: `Question: ${question}\n\nMatch Fact Sheet JSON:\n${JSON.stringify(factSheet)}`,
    timeoutMs: 4000,
    maxTokens: 150,
    temperature: 0,
  });

  if (!aiAnswer) {
    return deterministicAnswer(question, factSheet);
  }

  // Hard anti-hallucination guardrail: verify every number appears in the fact sheet
  if (!verifyNumbersGrounded(aiAnswer, factSheet)) {
    console.warn('[askMatch] guardrail caught ungrounded number in LLM reply; falling back');
    return deterministicAnswer(question, factSheet);
  }

  return aiAnswer;
}
