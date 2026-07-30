// Web Speech API wrapper. Chrome/Edge only (webkitSpeechRecognition).
// Two modes: push-to-talk (start/stop around a held button) and hands-free
// (continuous; each final result fires onFinal).

export function sttSupported() {
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export class Mic {
  constructor({ onFinal, onError }) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.rec = new SR();
    this.rec.lang = "en-US";
    this.rec.interimResults = false;
    this.rec.maxAlternatives = 1;
    this.active = false;
    this.handsFree = false;

    this.rec.onresult = (e) => {
      const last = e.results[e.results.length - 1];
      const text = last?.[0]?.transcript?.trim();
      if (text) onFinal(text);
    };
    this.rec.onerror = (e) => {
      if (e.error !== "no-speech" && e.error !== "aborted") onError?.(e.error);
    };
    this.rec.onend = () => {
      // In hands-free mode the engine stops itself after silence; restart.
      if (this.active && this.handsFree) {
        try { this.rec.start(); } catch { /* already starting */ }
      } else {
        this.active = false;
      }
    };
  }

  start(handsFree = false) {
    this.handsFree = handsFree;
    this.rec.continuous = handsFree;
    if (this.active) return;
    this.active = true;
    try { this.rec.start(); } catch { /* double start */ }
  }

  stop() {
    this.active = false;
    this.handsFree = false;
    try { this.rec.stop(); } catch { /* not running */ }
  }
}
