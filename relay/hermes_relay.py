#!/usr/bin/env python3
"""
SoulMeet Hermes relay — expose a Hermes profile as an OpenAI-compatible endpoint.

Every POST /v1/chat/completions becomes a real agent run:
    hermes chat -p <profile> -q "<last user message>"
so the avatar on the call is your ACTUAL agent — skills, tools, memory and all.
Long runs are fine (default timeout 15 minutes).

Pure Python stdlib: no pip installs, runs under restricted shells (lshell).

Usage (on the machine that runs Hermes):
    python3 hermes_relay.py --port 8130 --token pick-a-secret \
        --hermes /opt/venv/bin/hermes --profile chief --mode chat

    # keep it alive in the background:
    nohup python3 hermes_relay.py --port 8130 --token pick-a-secret \
        --hermes /opt/venv/bin/hermes --profile chief --mode chat > relay.log 2>&1 &

If Hermes is on a remote VPS, tunnel from your laptop:
    ssh -L 8130:127.0.0.1:8130 you@your-vps
then use http://localhost:8130/v1 as the endpoint in the SoulMeet web app,
with your --token value as the API key.

Modes:
    chat  ->  hermes chat -p <profile> -q "<prompt>"   (recommended)
    z     ->  hermes -p <profile> -z "<prompt>"
"""
import argparse
import json
import re
import subprocess
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ANSI = re.compile(r"\x1b\[[0-9;?]*[a-zA-Z]|\x1b\][^\x07]*\x07")

ARGS = None  # filled in main()


def run_agent(prompt: str) -> str:
    if ARGS.mode == "z":
        cmd = [ARGS.hermes, "-p", ARGS.profile, "-z", prompt]
    else:
        cmd = [ARGS.hermes, "chat", "-p", ARGS.profile, "-q", prompt]
    proc = subprocess.run(
        cmd, capture_output=True, text=True, timeout=ARGS.timeout,
    )
    out = ANSI.sub("", (proc.stdout or "").strip())
    err = ANSI.sub("", (proc.stderr or "").strip())
    if not out and err:
        return f"(agent run produced no reply; stderr: {err[:400]})"
    # Drop trailing "Resume this session with ..." footer blocks if present.
    out = re.split(r"\n\s*Resume this session with:", out)[0]
    return clean_reply(out) or "(the agent returned an empty reply)"


# Characters used by Hermes' box-drawing banner / rules.
BOX_CHARS = set("─│╌┄┈╍═╪┤├┼┌┐└┘╭╮╰╯╱╲╳ ⚕•·")


def clean_reply(raw: str) -> str:
    """Strip the Hermes CLI banner and chrome, keeping only spoken reply text.

    The CLI prints a startup banner (a ⚕ Hermes header inside a box of rule
    characters, plus 'Query:'/'Initializing agent...' lines) before the actual
    reply. On a voice call we must not read any of that aloud, so we drop:
      - the echoed 'Query: ...' line,
      - 'Initializing agent...' and similar status lines,
      - any line that is only box-drawing/rule characters,
      - the '⚕ Hermes' banner line itself.
    What remains is the agent's real message.
    """
    kept = []
    for ln in raw.splitlines():
        s = ln.strip()
        if not s:
            continue
        if set(s) <= BOX_CHARS:                       # pure rule / border line
            continue
        if s.startswith(("Query:", "Initializing")):  # echoed prompt + status
            continue
        if s.startswith("⚕") or ("Hermes" in s and set(s) & set("─═")):
            continue                                   # the banner header line
        kept.append(s)
    return "\n".join(kept).strip()


class Handler(BaseHTTPRequestHandler):
    server_version = "SoulMeetRelay/1.0"

    # ---- helpers -------------------------------------------------------
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")

    def _json(self, code: int, payload: dict):
        body = json.dumps(payload).encode()
        self.send_response(code)
        self._cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _authed(self) -> bool:
        auth = self.headers.get("Authorization", "")
        return auth == f"Bearer {ARGS.token}"

    def log_message(self, fmt, *args):  # quieter logs, no client noise
        print(f"[relay] {self.address_string()} {fmt % args}")

    # ---- routes --------------------------------------------------------
    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        if self.path.rstrip("/") == "/v1/models":
            self._json(200, {"object": "list", "data": [
                {"id": f"hermes/{ARGS.profile}", "object": "model", "owned_by": "hermes"}
            ]})
        else:
            self._json(404, {"error": "not found"})

    def do_POST(self):
        if self.path.rstrip("/") != "/v1/chat/completions":
            return self._json(404, {"error": "not found"})
        if not self._authed():
            return self._json(401, {"error": "bad or missing bearer token"})
        try:
            length = int(self.headers.get("Content-Length", 0))
            req = json.loads(self.rfile.read(length) or b"{}")
            user_msgs = [m for m in req.get("messages", []) if m.get("role") == "user"]
            if not user_msgs:
                return self._json(400, {"error": "no user message in request"})
            prompt = str(user_msgs[-1].get("content", "")).strip()
            print(f"[relay] -> hermes ({ARGS.profile}): {prompt[:120]!r}")
            t0 = time.time()
            reply = run_agent(prompt)
            print(f"[relay] <- reply in {time.time() - t0:.1f}s ({len(reply)} chars)")
            self._json(200, {
                "id": f"chatcmpl-{uuid.uuid4().hex[:12]}",
                "object": "chat.completion",
                "created": int(time.time()),
                "model": f"hermes/{ARGS.profile}",
                "choices": [{
                    "index": 0,
                    "message": {"role": "assistant", "content": reply},
                    "finish_reason": "stop",
                }],
            })
        except subprocess.TimeoutExpired:
            self._json(504, {"error": f"agent run exceeded {ARGS.timeout}s"})
        except Exception as e:  # noqa: BLE001 — surface anything to the caller
            self._json(500, {"error": str(e)})


def main():
    global ARGS
    p = argparse.ArgumentParser(description="OpenAI-compatible bridge to the hermes CLI")
    p.add_argument("--host", default="127.0.0.1")
    p.add_argument("--port", type=int, default=8130)
    p.add_argument("--token", required=True, help="bearer token the web app must send")
    p.add_argument("--hermes", default="/opt/venv/bin/hermes", help="full path to hermes")
    p.add_argument("--profile", default="chief")
    p.add_argument("--mode", choices=["chat", "z"], default="chat")
    p.add_argument("--timeout", type=int, default=900, help="seconds per agent run")
    ARGS = p.parse_args()

    srv = ThreadingHTTPServer((ARGS.host, ARGS.port), Handler)
    print(f"[relay] serving hermes profile '{ARGS.profile}' on http://{ARGS.host}:{ARGS.port}/v1")
    print(f"[relay] endpoint for SoulMeet:  http://localhost:{ARGS.port}/v1   model: hermes/{ARGS.profile}")
    srv.serve_forever()


if __name__ == "__main__":
    main()
