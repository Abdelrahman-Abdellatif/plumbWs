/**
 * Optional AI. Two providers:
 *  - Ollama: runs models locally on this computer (free, offline). https://ollama.com
 *  - Claude: Anthropic's API with the user's own API key (online, paid per use).
 * Settings are stored only in this browser/app.
 */
import Anthropic from "@anthropic-ai/sdk";
import { EXAMPLES, SYNTAX_HELP, renderDiagram } from "../dsl";
import type { DiagramType } from "./db";

export interface AISettings {
  provider: "off" | "ollama" | "claude";
  ollamaUrl: string;
  ollamaModel: string;
  claudeKey: string;
  claudeModel: string;
}

const KEY = "plumb-ai";
export const CLAUDE_MODELS = [
  { id: "claude-opus-5-5", label: "Claude Opus 5.5 (best)" },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5 (faster, cheaper)" },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5 (fastest, cheapest)" },
];

export function loadAI(): AISettings {
  const d: AISettings = { provider: "off", ollamaUrl: "http://127.0.0.1:11434", ollamaModel: "", claudeKey: "", claudeModel: "claude-opus-5-5" };
  try {
    return { ...d, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return d;
  }
}
export function saveAI(s: AISettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
}
export const aiReady = (s = loadAI()) => (s.provider === "ollama" && !!s.ollamaModel) || (s.provider === "claude" && !!s.claudeKey);

/** Lists the models installed in Ollama. */
export async function ollamaModels(url: string): Promise<string[]> {
  const r = await fetch(url.replace(/\/$/, "") + "/api/tags");
  if (!r.ok) throw new Error(`Ollama answered ${r.status}`);
  const j = await r.json();
  return (j.models ?? []).map((m: any) => m.name);
}

/** Sends one request and returns the text answer. */
export async function aiComplete(system: string, prompt: string, s = loadAI()): Promise<string> {
  if (s.provider === "ollama") {
    let r: Response;
    try {
      r = await fetch(s.ollamaUrl.replace(/\/$/, "") + "/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: s.ollamaModel,
          stream: false,
          messages: [
            { role: "system", content: system },
            { role: "user", content: prompt },
          ],
        }),
      });
    } catch {
      throw new Error("Could not reach Ollama. Is it running? (open a terminal and run: ollama serve)");
    }
    if (!r.ok) throw new Error(`Ollama error ${r.status}: ${await r.text()}`);
    const j = await r.json();
    return j.message?.content ?? "";
  }
  if (s.provider === "claude") {
    const client = new Anthropic({ apiKey: s.claudeKey, dangerouslyAllowBrowser: true });
    const withFallback = s.claudeModel === "claude-opus-5-5" || s.claudeModel === "claude-sonnet-5-5";
    try {
      const res = await client.beta.messages.create({
        model: s.claudeModel,
        max_tokens: 16000,
        output_config: { effort: "low" },
        ...(withFallback ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as any } : {}),
        system,
        messages: [{ role: "user", content: prompt }],
      });
      if (res.stop_reason === "refusal") throw new Error("Claude declined this request.");
      return res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) throw new Error("Your Claude API key was not accepted. Check it in AI settings.");
      if (e instanceof Anthropic.RateLimitError) throw new Error("Claude is busy (rate limit). Try again in a moment.");
      if (e instanceof Anthropic.APIConnectionError) throw new Error("Could not reach Claude. Are you online?");
      if (e instanceof Anthropic.APIError) throw new Error(`Claude error ${e.status}: ${e.message}`);
      throw e;
    }
  }
  throw new Error("AI is turned off. Open AI settings to choose Ollama or Claude.");
}

const stripFences = (t: string) => {
  const m = t.match(/```[a-zA-Z-]*\n([\s\S]*?)```/);
  return (m ? m[1] : t).trim() + "\n";
};

/** Writes diagram code from a description; retries once if the code has an error. */
export async function aiDiagram(type: DiagramType, description: string): Promise<string> {
  const system = `You write diagrams in a small text language. Reply with ONLY the diagram code, no explanation, no markdown fences.
Diagram type: ${type}.
Syntax reference:
${SYNTAX_HELP[type]}

Example of valid code:
${EXAMPLES[type]}

Rules: one statement per line; use // for comments; give nodes helpful icons and colors; keep labels short.`;
  let code = stripFences(await aiComplete(system, description));
  const r = renderDiagram(type, code);
  if (r.error) {
    const fixed = await aiComplete(
      system,
      `${description}\n\nYour previous code had an error${r.error.line ? ` on line ${r.error.line}` : ""}: ${r.error.message}\nPrevious code:\n${code}\nReturn corrected code only.`
    );
    code = stripFences(fixed);
  }
  return code;
}

export type DocAction = "summarize" | "flashcards" | "explain" | "continue" | "outline";

export const DOC_ACTIONS: { id: DocAction; label: string; hint: string }[] = [
  { id: "summarize", label: "Summarize", hint: "A short summary in bullet points" },
  { id: "flashcards", label: "Make flashcards", hint: "Question :: Answer lines for the Study page" },
  { id: "explain", label: "Explain simply", hint: "Explain the text like a good teacher" },
  { id: "outline", label: "Make a study plan", hint: "Steps and milestones to learn or build this" },
  { id: "continue", label: "Continue writing", hint: "Write the next paragraph" },
];

export async function aiDocAction(action: DocAction, text: string): Promise<string> {
  const base = "You help a student and project planner inside a notes app. Write plain text (you may use '- ' bullets). Never use markdown headings or bold.";
  const prompts: Record<DocAction, string> = {
    summarize: "Summarize the following in 3-7 short bullet points:",
    flashcards:
      "Create 5-12 flashcards from the following. Output one per line in exactly this format: question :: answer. No numbering, no extra text:",
    explain: "Explain the following simply and clearly, with a small example if useful:",
    outline: "Turn the following into a practical step-by-step plan with milestones (bullets):",
    continue: "Continue the following text with one or two natural paragraphs in the same style. Output only the new text:",
  };
  return (await aiComplete(base, `${prompts[action]}\n\n${text.slice(0, 20000)}`)).trim();
}
