// Thin wrapper around the MIT-licensed TalkingHead engine
// (https://github.com/met4citizen/TalkingHead). Renders a Ready Player Me .glb,
// exposes mood/gesture/speech in the small surface the app needs.

import { TalkingHead } from "talkinghead";

export class Avatar {
  constructor(mountEl) {
    this.head = new TalkingHead(mountEl, {
      // We never use the built-in TTS endpoint (we feed audio ourselves via
      // speakAudio), but the constructor expects a value.
      ttsEndpoint: "none",
      lipsyncModules: ["en"],
      cameraView: "upper",
      cameraRotateEnable: false,
      lightAmbientIntensity: 2.2,
      lightDirectIntensity: 22,
    });
    this.baseMood = "neutral";
  }

  async load(url, baseMood = "neutral") {
    this.baseMood = baseMood;
    await this.head.showAvatar({
      url,
      body: "F",
      avatarMood: baseMood,
      lipsyncLang: "en",
    });
  }

  setMood(mood) {
    try { this.head.setMood(mood || this.baseMood); } catch { /* mood unknown */ }
  }

  resetMood() { this.setMood(this.baseMood); }

  gesture(name) {
    try { this.head.playGesture(name, 2); } catch { /* gesture unknown */ }
  }

  // Speak pre-synthesized audio with estimated word timings → visemes.
  async speakAudio({ audio, words, wtimes, wdurations }) {
    return new Promise((resolve) => {
      try {
        this.head.speakAudio(
          { audio, words, wtimes, wdurations },
          { lipsyncLang: "en" },
          null,
        );
        // TalkingHead has no reliable end-callback for speakAudio across
        // versions; resolve on the audio duration plus a small tail.
        setTimeout(resolve, audio.duration * 1000 + 300);
      } catch (e) {
        console.warn("speakAudio failed:", e);
        resolve();
      }
    });
  }

  lookAtCamera() {
    try { this.head.lookAtCamera(2); } catch { /* older versions */ }
  }
}
