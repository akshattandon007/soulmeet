// Minimal OpenAI-compatible chat client.
// Works with OpenRouter, LiteLLM, the bundled Hermes relay, or any /v1 endpoint.
// Deliberately no client timeout: a real agent run (skills, tools, delegation)
// can take minutes; the UI shows "working" while we wait.

export class AgentClient {
  constructor(cfg, systemPrompt) {
    this.base = cfg.base.replace(/\/$/, "");
    this.key = cfg.key;
    this.model = cfg.model;
    this.history = [{ role: "system", content: systemPrompt }];
  }

  async send(userText) {
    this.history.push({ role: "user", content: userText });
    const res = await fetch(`${this.base}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${this.key}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages: this.history,
        temperature: 0.7,
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Agent endpoint ${res.status}: ${body.slice(0, 300)}`);
    }
    const data = await res.json();
    const reply = data?.choices?.[0]?.message?.content?.trim();
    if (!reply) throw new Error("Agent endpoint returned an empty reply.");
    this.history.push({ role: "assistant", content: reply });
    // Keep the call context bounded: system + last 20 turns.
    if (this.history.length > 41) {
      this.history = [this.history[0], ...this.history.slice(-40)];
    }
    return reply;
  }
}
