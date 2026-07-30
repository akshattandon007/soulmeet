// Two voice paths:
//  A) "openai"  — any OpenAI-compatible /audio/speech endpoint. We get raw audio
//     back with no timings, so we estimate per-word timings by character weight
//     across the decoded duration. TalkingHead turns words+timings into visemes,
//     which yields solid lip-sync in practice.
//  B) "browser" — free speechSynthesis. No audio buffer available to the page,
//     so no viseme lip-sync; the avatar stays expressive via mood instead.

const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

export async function synthOpenAI(cfg, text) {
  const base = (cfg.ttsBase || "https://api.openai.com/v1").replace(/\/$/, "");
  const res = await fetch(`${base}/audio/speech`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${cfg.ttsKey}`,
    },
    body: JSON.stringify({
      model: cfg.ttsModel || "tts-1",
      voice: cfg.ttsVoice || "nova",
      input: text,
      response_format: "mp3",
    }),
  });
  if (!res.ok) throw new Error(`TTS endpoint ${res.status}`);
  const buf = await res.arrayBuffer();
  const audio = await audioCtx.decodeAudioData(buf);

  // Estimate word timings: distribute speech time by word length, with a small
  // lead-in and tail so visemes don't run past the audio.
  const words = text.split(/\s+/).filter(Boolean);
  const speakable = audio.duration * 1000 * 0.94;
  const lead = audio.duration * 1000 * 0.03;
  const weights = words.map((w) => Math.max(w.replace(/[^\p{L}\p{N}]/gu, "").length, 1) + 1.5);
  const total = weights.reduce((a, b) => a + b, 0);
  const wtimes = [], wdurations = [];
  let t = lead;
  for (const w of weights) {
    const d = (w / total) * speakable;
    wtimes.push(Math.round(t));
    wdurations.push(Math.round(d));
    t += d;
  }
  return { audio, words, wtimes, wdurations };
}

export function speakBrowser(text, { onstart, onend }) {
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.02;
    u.onstart = () => onstart?.();
    u.onend = () => { onend?.(); resolve(); };
    u.onerror = () => { onend?.(); resolve(); };
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  });
}

export function resumeAudio() {
  // Browsers require a user gesture before audio; call on Start call.
  if (audioCtx.state === "suspended") audioCtx.resume();
}
