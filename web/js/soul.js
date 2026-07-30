// SOUL.md → (1) system prompt, (2) avatar base mood, (3) per-reply expression cues.
// TalkingHead moods: neutral | happy | angry | sad | fear | disgust | love | sleep

const TRAIT_MOODS = [
  { mood: "happy",   words: ["bold","playful","energetic","fun","witty","sarcastic","enthusiastic","cheerful","confident"] },
  { mood: "love",    words: ["warm","caring","kind","supportive","empathetic","gentle","nurturing"] },
  { mood: "neutral", words: ["reserved","precise","calm","measured","structured","diligent","pragmatic","methodical","professional"] },
];

export function deriveBaseMood(soulText) {
  const t = (soulText || "").toLowerCase();
  let best = { mood: "neutral", score: 0 };
  for (const { mood, words } of TRAIT_MOODS) {
    const score = words.reduce((n, w) => n + (t.includes(w) ? 1 : 0), 0);
    if (score > best.score) best = { mood, score };
  }
  return best.mood;
}

export function describeDerivation(soulText) {
  if (!soulText?.trim()) return "";
  const mood = deriveBaseMood(soulText);
  return `derived base mood: ${mood}`;
}

export function buildSystemPrompt(cfg) {
  const name = cfg.name || "the agent";
  const soul = cfg.soul?.trim()
    ? cfg.soul.trim()
    : `You are ${name}, a helpful AI colleague.`;
  return [
    soul,
    "",
    "You are on a live voice call. Rules for this channel:",
    "- Replies are spoken aloud: keep them conversational and reasonably short.",
    "- No markdown, no bullet lists, no code blocks — plain spoken sentences.",
    "- If you performed actions or ran tasks, summarize the outcome in one or two sentences.",
    "- Stay fully in character as defined above.",
  ].join("\n");
}

// Momentary expression for a reply: returns { mood, gesture } or null to stay on base.
export function replyExpression(text) {
  const t = (text || "").toLowerCase();
  if (/\b(sorry|apolog|failed|couldn't|unable|error)\b/.test(t)) return { mood: "sad" };
  if (/\b(done|shipped|committed|complete|success|great news|finished)\b/.test(t)) return { mood: "happy", gesture: "thumbup" };
  if ((text.match(/!/g) || []).length >= 2) return { mood: "happy" };
  if (/\?\s*$/.test(text.trim())) return { gesture: "side" };
  return null;
}
