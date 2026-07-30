import { loadConfig, saveConfig, configReady } from "./config.js";
import { buildSystemPrompt, deriveBaseMood, describeDerivation, replyExpression } from "./soul.js";
import { AgentClient } from "./agent.js";
import { Mic, sttSupported } from "./stt.js";
import { synthOpenAI, speakBrowser, resumeAudio } from "./tts.js";
import { Avatar } from "./avatar.js";

// ---------- elements ----------
const $ = (id) => document.getElementById(id);
const ring = $("stateRing"), dot = $("stateDot"), label = $("stateLabel");
const feed = $("feed"), stage = document.querySelector(".stage");
const btnCall = $("btnCall"), btnTalk = $("btnTalk"), btnSetup = $("btnSetup");
const drawer = $("drawer");

let cfg = loadConfig();
let avatar = null, agent = null, mic = null;
let onCall = false, busy = false;

// ---------- state ring ----------
function setState(state, text) {
  ring.dataset.state = state;
  dot.dataset.state = state;
  label.textContent = text;
}

// ---------- transcript ----------
function logTurn(who, text, cls) {
  const hint = feed.querySelector(".feed-hint");
  if (hint) hint.remove();
  const div = document.createElement("div");
  div.className = `turn ${cls}`;
  div.innerHTML = `<span class="who"></span><p></p>`;
  div.querySelector(".who").textContent = who;
  div.querySelector("p").textContent = text;
  feed.appendChild(div);
  feed.scrollTop = feed.scrollHeight;
}

// ---------- setup drawer ----------
const fields = {
  base: $("cfgBase"), key: $("cfgKey"), model: $("cfgModel"),
  name: $("cfgName"), soul: $("cfgSoul"), avatar: $("cfgAvatar"),
  ttsBase: $("cfgTtsBase"), ttsKey: $("cfgTtsKey"),
  ttsModel: $("cfgTtsModel"), ttsVoice: $("cfgTtsVoice"),
};

function fillForm() {
  for (const [k, el] of Object.entries(fields)) el.value = cfg[k] || "";
  document.querySelector(`input[name=tts][value=${cfg.tts}]`).checked = true;
  $("ttsOpenAI").hidden = cfg.tts !== "openai";
  $("soulDerived").textContent = describeDerivation(cfg.soul);
}

function readForm() {
  for (const [k, el] of Object.entries(fields)) cfg[k] = el.value.trim();
  cfg.tts = document.querySelector("input[name=tts]:checked").value;
}

btnSetup.onclick = () => { fillForm(); drawer.hidden = false; };
$("btnCloseSetup").onclick = () => { drawer.hidden = true; };
drawer.onclick = (e) => { if (e.target === drawer) drawer.hidden = true; };

document.querySelectorAll("input[name=tts]").forEach((r) => {
  r.onchange = () => { $("ttsOpenAI").hidden = r.value !== "openai"; };
});

fields.soul.oninput = () => { $("soulDerived").textContent = describeDerivation(fields.soul.value); };
$("cfgSoulFile").onchange = async (e) => {
  const f = e.target.files[0];
  if (f) { fields.soul.value = await f.text(); fields.soul.dispatchEvent(new Event("input")); }
};

$("btnSave").onclick = () => {
  readForm();
  saveConfig(cfg);
  drawer.hidden = true;
  refreshReadiness();
};

function refreshReadiness() {
  $("agentName").textContent = cfg.name ? `calling: ${cfg.name}` : "no agent loaded";
  btnCall.disabled = !configReady(cfg);
  if (!configReady(cfg)) setState("idle", "Idle — open Setup to connect an agent");
  else if (!onCall) setState("idle", "Ready — press Start call");
}

// ---------- call lifecycle ----------
btnCall.onclick = async () => {
  if (onCall) return endCall();
  if (!sttSupported()) {
    logTurn("system", "This browser has no Web Speech API. Use Chrome or Edge.", "err");
    return;
  }
  btnCall.disabled = true;
  btnCall.textContent = "Loading avatar…";
  resumeAudio();
  try {
    avatar = new Avatar($("avatar"));
    const mood = deriveBaseMood(cfg.soul);
    await avatar.load(cfg.avatar, mood);
    agent = new AgentClient(cfg, buildSystemPrompt(cfg));
    mic = new Mic({
      onFinal: (text) => handleUtterance(text),
      onError: (err) => logTurn("system", `Mic error: ${err}`, "err"),
    });
    onCall = true;
    stage.classList.add("live");
    btnCall.textContent = "End call";
    btnCall.disabled = false;
    btnTalk.disabled = false;
    setState("idle", `On call with ${cfg.name || "agent"} — hold to talk`);
    logTurn("system", `Call started. Base mood from SOUL: ${mood}.`, "sys");
    if ($("handsFree").checked) startHandsFree();
  } catch (e) {
    logTurn("system", `Could not start the call: ${e.message}`, "err");
    btnCall.textContent = "Start call";
    btnCall.disabled = false;
  }
};

function endCall() {
  mic?.stop();
  speechSynthesis.cancel();
  onCall = false;
  btnTalk.disabled = true;
  btnCall.textContent = "Start call";
  setState("idle", "Call ended");
}

// ---------- talk controls ----------
function startPTT() {
  if (!onCall || busy) return;
  btnTalk.classList.add("recording");
  setState("listening", "Listening…");
  mic.start(false);
}
function stopPTT() {
  btnTalk.classList.remove("recording");
  if (onCall && !busy) setState("idle", "Hold to talk");
  mic?.stop();
}
btnTalk.onmousedown = startPTT;
btnTalk.onmouseup = stopPTT;
btnTalk.onmouseleave = () => { if (btnTalk.classList.contains("recording")) stopPTT(); };
btnTalk.ontouchstart = (e) => { e.preventDefault(); startPTT(); };
btnTalk.ontouchend = (e) => { e.preventDefault(); stopPTT(); };
document.addEventListener("keydown", (e) => {
  if (e.code === "Space" && !e.repeat && onCall && document.activeElement.tagName !== "INPUT"
      && document.activeElement.tagName !== "TEXTAREA") { e.preventDefault(); startPTT(); }
});
document.addEventListener("keyup", (e) => {
  if (e.code === "Space" && onCall) { e.preventDefault(); stopPTT(); }
});

$("handsFree").onchange = (e) => {
  if (!onCall) return;
  if (e.target.checked) startHandsFree();
  else { mic.stop(); setState("idle", "Hold to talk"); }
};
function startHandsFree() {
  setState("listening", "Hands-free — just speak");
  mic.start(true);
}

// ---------- the turn loop ----------
async function handleUtterance(text) {
  if (busy) return;
  busy = true;
  mic.stop();
  btnTalk.classList.remove("recording");
  logTurn("you", text, "you");
  setState("thinking", "Thinking…");

  // Long agent runs: after a few seconds, show "working" so it's clear the
  // agent is off executing skills, not hung.
  const workTimer = setTimeout(() => {
    setState("working", "Working — running skills in the background…");
  }, 4000);

  let reply;
  try {
    reply = await agent.send(text);
  } catch (e) {
    clearTimeout(workTimer);
    logTurn("system", e.message, "err");
    busy = false;
    setState("idle", "Hold to talk");
    return;
  }
  clearTimeout(workTimer);
  logTurn(cfg.name || "agent", reply, "agent");

  // Expression for this reply, then speak.
  const expr = replyExpression(reply);
  if (expr?.mood) avatar.setMood(expr.mood);
  if (expr?.gesture) avatar.gesture(expr.gesture);
  setState("speaking", "Speaking…");
  avatar.lookAtCamera();

  try {
    if (cfg.tts === "openai" && cfg.ttsKey) {
      const speech = await synthOpenAI(cfg, reply);
      await avatar.speakAudio(speech);
    } else {
      await speakBrowser(reply, {});
    }
  } catch (e) {
    logTurn("system", `Voice failed (${e.message}) — reply shown above.`, "err");
  }

  avatar.resetMood();
  busy = false;
  if ($("handsFree").checked && onCall) startHandsFree();
  else setState("idle", "Hold to talk");
}

// ---------- boot ----------
refreshReadiness();
if (!configReady(cfg)) { fillForm(); drawer.hidden = false; }
