# SoulMeet: repository instructions

## What this repo is
A browser app for voice-calling an AI agent shown as a 3D avatar, plus an optional Python relay
that exposes a Hermes agent as an OpenAI-compatible endpoint.

## Layout
- `web/index.html`, `web/style.css`: UI and import map
- `web/js/app.js`: UI state and call loop
- `web/js/agent.js`: chat completions client
- `web/js/soul.js`: system prompt, moods and expressions from the SOUL file
- `web/js/avatar.js`: TalkingHead wrapper
- `web/js/stt.js`, `web/js/tts.js`: speech in and out
- `web/js/config.js`: settings in browser localStorage
- `relay/hermes_relay.py`: HTTP to Hermes CLI bridge
- `souls/`: example SOUL file
- `docs/google-meet.md`: Google Meet options

## Constraints
- Plain HTML, CSS and ES modules. No framework, bundler or build step unless a story asks for it.
- The relay uses only the Python standard library.
- Keep agent requests free of short client timeouts, as agent runs can take minutes.

## Security
The relay runs a real agent with tools, so treat changes to it as high risk.
- Keep the default bind address `127.0.0.1` and require the bearer token on agent runs.
- Pass subprocess arguments as a list. Never use `shell=True`.
- Render user and model text with `textContent`, never `innerHTML`.
- API keys are in localStorage, so do not add third-party scripts. Pin versions of existing CDN imports.
- Never commit keys, tokens, real SOUL files or logs.

## Run
- Web: `cd web && python3 -m http.server 8080`, then open http://localhost:8080 in Chrome or Edge.
- Relay: `python3 relay/hermes_relay.py --token <secret> --hermes <path> --profile <name>`

## Testing
There is no test suite.
- Python: run `python3 -m compileall relay`, and add `unittest` tests that mock `subprocess.run`.
- JavaScript: state the manual browser checks needed. Never claim they passed unless someone ran them.

## Pull requests
Keep changes small. Update `README.md` when setup or behaviour changes.
