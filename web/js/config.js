// Settings live in this browser only (localStorage). Nothing leaves the machine
// except requests to the endpoints the user configured.
const KEY = "soulmeet.config.v1";

export const DEFAULTS = {
  base: "", key: "", model: "",
  name: "", soul: "",
  avatar: "",
  tts: "browser", ttsBase: "https://api.openai.com/v1", ttsKey: "", ttsModel: "tts-1", ttsVoice: "nova",
};

export function loadConfig() {
  try { return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; }
  catch { return { ...DEFAULTS }; }
}

export function saveConfig(cfg) {
  localStorage.setItem(KEY, JSON.stringify(cfg));
}

export function configReady(cfg) {
  return Boolean(cfg.base && cfg.key && cfg.model && cfg.avatar);
}
