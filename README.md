# SoulMeet

**Video-call your AI agent.** A self-owned, open replacement for the sunset PikaStream
`pikastream-video-meeting` skill: your agent gets a 3D avatar with expressions driven by
its SOUL file, you talk to it by voice, it runs its real skills in the background, and it
answers you out loud.

No vendor cloud. No per-minute billing. No API that can be discontinued out from under you.

---

## What it does (mapped to the PikaStream feature set)

| # | Requirement | Status |
|---|-------------|--------|
| 1 | Connect your agents to the tool | ✅ Any OpenAI-compatible endpoint — OpenRouter/Anthropic-proxy directly, or your **real Hermes agent** via the bundled relay (`relay/hermes_relay.py`) |
| 2 | 3D avatar per agent | ✅ Ready Player Me avatars rendered by the MIT-licensed [TalkingHead](https://github.com/met4citizen/TalkingHead) engine (Three.js) |
| 3 | Uses *your* API token | ✅ Keys are entered by you, stored only in your browser, sent only to the endpoint you configure |
| 4 | Expressions drawn from the agent's SOUL file | ✅ Paste/upload `SOUL.md`; traits map to the avatar's base mood, and per-reply sentiment drives momentary expressions and gestures |
| 5 | Talk to the agent over Google Meet | ⚠️ Partially — see **[docs/google-meet.md](docs/google-meet.md)**. The avatar call itself runs in the browser (equivalent to PikaStream's hosted room). To put it *inside* a Google Meet, two supported routes are documented (tab-present with audio, or OBS virtual camera). A true *separate bot participant* requires headless-browser meeting-bot infrastructure that no self-contained repo can provide — that was PikaStream's paid cloud, and it's documented honestly as a roadmap item. |
| 6 | Audio in → STT → agent runs skills in background → audio reply | ✅ Web Speech API → your agent endpoint (long-running requests supported — a Hermes `-z` run with tool use can take minutes; the ring shows "working") → TTS reply with lip-sync |

**A thing PikaStream never gave you:** with the Hermes relay, the entity on the call is
your *actual agent* — its skills, terminal tool, memory, and delegation — not a look-alike
chatbot fed your SOUL text. You can say *"run today's research loop"* and it actually runs.

---

## Quickstart

### 1. Serve the web app

Any static server works. From the repo root:

```bash
cd web
python3 -m http.server 8080
```

Open **http://localhost:8080** in **Chrome or Edge** (Web Speech API needed for the mic).
Mic access requires `localhost` or HTTPS.

### 2. Point it at a brain

Open the **Setup** drawer and fill in:

- **Endpoint base URL** — e.g. `https://openrouter.ai/api/v1` (quick start) or
  `http://localhost:8130/v1` (the Hermes relay — see below)
- **API key** — your own token (OpenRouter `sk-or-...`, or the relay token you chose)
- **Model** — e.g. `deepseek/deepseek-chat` on OpenRouter, or `hermes/chief` on the relay
- **SOUL file** — paste or upload the agent's `SOUL.md`
- **Avatar URL** — a Ready Player Me `.glb` (make one free at https://readyplayer.me —
  copy the avatar URL and append `?morphTargets=ARKit,Oculus%20Visemes`)
- **TTS** — browser voice (free, approximate mouth movement) or an OpenAI-compatible
  `/audio/speech` endpoint + key for proper lip-sync

Click **Start call**, hold the talk button (or spacebar), speak, release.

### 3. (The real thing) Bridge to your live Hermes agent

On the machine that runs Hermes:

```bash
python3 relay/hermes_relay.py --port 8130 --token pick-a-secret \
  --hermes /opt/venv/bin/hermes --profile chief --mode chat
```

The relay exposes `POST /v1/chat/completions` (OpenAI-compatible) and turns each request
into a real agent run (`hermes chat -p chief -q "<your words>"`). Long tool-using runs are
fine — timeout is 15 minutes.

If Hermes lives on a remote VPS, tunnel the port to your laptop:

```bash
ssh -L 8130:127.0.0.1:8130 you@your-vps
```

Then use `http://localhost:8130/v1` as the endpoint in the web app.

> **Restricted shells (lshell):** the relay is a single stdlib-only Python file — no pip
> installs. Start it with `nohup python3 relay/hermes_relay.py ... > /data/relay.log 2>&1 &`.

---

## How a turn works

```
you speak ──▶ Web Speech STT ──▶ POST /chat/completions ──▶ your agent
   ▲                                   (runs skills, tools,          │
   │                                    delegation — minutes OK)     │
   └── TTS + lip-synced avatar ◀── reply text ◀──────────────────────┘
```

The **state ring** around the avatar shows where the loop is:
**green pulse** listening · **amber** thinking · **violet orbit** working (long agent run)
· **cyan** speaking.

---

## SOUL → expressions

`web/js/soul.js` reads the SOUL text and:

- derives a **base mood** from trait keywords (e.g. *bold, playful* → bright; *reserved,
  precise* → calm; *warm, caring* → soft), which sets the avatar's resting expression;
- injects the full SOUL as the system prompt (persona fidelity);
- per reply, maps sentiment cues (exclamations, apologies, wins, questions) to momentary
  expressions and small gestures, then returns to base mood.

---

## What this is not (read once, honestly)

- **Not a Google Meet bot-participant.** Joining a Meet as its *own* participant requires
  a headless Chrome fleet with virtual camera/microphone devices — that's the
  infrastructure PikaStream ran in their cloud (and what failed when their workers died).
  [docs/google-meet.md](docs/google-meet.md) covers the two working ways to bring the
  avatar into a Meet today and the honest roadmap for a real bot.
- **Not using Pika's assets or code.** Their repo is archived and proprietary, and the
  avatars were runtime-generated by their (now dead) API — there was nothing reusable to
  take. Everything here is MIT/open pieces you own.

## Repo layout

```
web/            the call app (static — no build step)
  js/app.js     orchestration loop + state ring
  js/avatar.js  TalkingHead wrapper (3D avatar, moods, visemes)
  js/stt.js     Web Speech push-to-talk / hands-free
  js/tts.js     OpenAI-compatible TTS with estimated word timings, or browser fallback
  js/agent.js   OpenAI-compatible chat client (long-run friendly)
  js/soul.js    SOUL.md → base mood + system prompt + reply expressions
  js/config.js  settings persistence (your browser only)
relay/hermes_relay.py   stdlib-only bridge: /v1/chat/completions → `hermes` CLI
souls/priya.example.md  example SOUL
docs/google-meet.md     the Meet routes, honestly
```

## License

MIT. TalkingHead (MIT) and Three.js (MIT) are loaded from CDNs; Ready Player Me avatars
are subject to their own terms (free for personal use).
