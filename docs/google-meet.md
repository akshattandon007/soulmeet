# Putting the agent in a Google Meet

Three routes, in order of effort. The first two work today with zero code changes;
the third is what PikaStream's paid cloud actually was, documented honestly.

---

## Route A — Present the call tab into the Meet (zero install)

Good for: everyone on the Meet seeing and hearing the agent while you drive it.

1. Start a SoulMeet call in a Chrome tab (avatar live, voice working).
2. In Google Meet: **Present now → A tab → pick the SoulMeet tab → tick "Also share tab audio."**
3. The Meet now shows the avatar and plays its voice to all participants.
4. You keep talking to the agent through your own mic (SoulMeet's push-to-talk).
   Everyone hears both sides.

Limits: the agent appears as a shared screen, not a participant tile, and it hears
only *you* (your mic), not the other participants.

## Route B — Virtual camera: the avatar becomes a camera feed (15 min setup)

Good for: the avatar appearing inside a proper video tile.

1. Install **OBS Studio** (free) on the laptop that joins the Meet.
2. In OBS: **Sources → Window Capture → the SoulMeet browser window** (crop to the stage).
3. Click **Start Virtual Camera**.
4. Audio out: install a loopback device (**VB-Cable** on Windows, **BlackHole** on macOS),
   set the SoulMeet tab's output to it, and select it as the mic in Meet — or skip this
   and use Route A's tab-audio for sound.
5. In Google Meet, pick **OBS Virtual Camera** as the camera.

The avatar now occupies a camera tile. It joins as *the account you signed in with* —
so use a spare Google account (e.g. `priya.agent@...`) on a second browser profile if
you want it to appear under the agent's own name. That second browser joins the Meet
with OBS's camera/mic, and you talk from your own account as usual.

Limits: needs OBS + a loopback audio device; the agent hears the Meet only if you route
Meet audio into SoulMeet's mic input (loopback the other direction), which VB-Cable /
BlackHole also support.

## Route C — True bot participant (the honest roadmap)

What PikaStream's cloud did: a **headless Chrome fleet** that signs into a Google
account, joins the Meet URL as its own participant, injects the rendered avatar as a
fake camera device and TTS audio as a fake microphone, and pipes the Meet's audio out
to STT. Google Meet has **no API** for this; every vendor (Pika, Tavus, Recall.ai,
Vexa) does it with browser automation on servers they run.

Building it self-hosted means roughly:

- a Linux host you control **with Docker** (a locked-down shared container won't do);
- Chromium launched with `--use-fake-device-for-media-stream
  --use-fake-ui-for-media-stream` and a virtual V4L2 camera (`v4l2loopback`) +
  PulseAudio null sink fed by this app's avatar canvas (`canvas.captureStream()`)
  and TTS audio;
- Meet join automation (Playwright) with a dedicated Google account;
- Meet audio captured from the sink → streamed to STT → into the same agent loop
  this repo already has.

The open-source project closest to this is **Vexa** (github.com/Vexa-ai/vexa) — its
bot-manager joins Meets from headless Chrome via Docker Compose. A practical build is:
Vexa for the join/audio plumbing + this repo's avatar canvas as the injected camera.
That is a real project, not an afternoon — which is exactly why PikaStream charged
$0.20/min for it.

---

**Recommendation:** start with Route A (today, zero setup) to get "talking to the agent
inside a Meet." Move to Route B when you want the agent in its own tile under its own
name. Take on Route C only if the separate-participant requirement is worth running a
Docker host for.
