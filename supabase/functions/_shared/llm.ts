type ChatResult = { choices?: { message?: { content?: unknown } }[] };

const CHAT_COMPLETIONS_URL = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_MODELS = [
  "nvidia/nemotron-3-ultra-550b-a55b:free",
  "google/gemma-4-31b-it:free",
  "baidu/ernie-5.5-flash-preview:free",
  "google/gemma-4-26b-a4b-it:free",
  "openrouter/free",
];
const BLOCKED_MODEL_PREFIXES = ["perplexity/pplx-decider-", "antdigital/lingdt-"];
const REQUEST_TIMEOUT_MS = 30_000;
const RATE_LIMIT_DELAY_MS = 700;

function isAllowedModel(model: string) {
  const id = model.trim().toLowerCase();
  return (id === "openrouter/free" || id.endsWith(":free")) &&
    !BLOCKED_MODEL_PREFIXES.some((prefix) => id.startsWith(prefix));
}

function modelChain() {
  const configuredPrimary = Deno.env.get("OPENROUTER_MODEL")?.trim();
  const configuredFallbacks = Deno.env.get("OPENROUTER_FALLBACK_MODELS");
  const primary = configuredPrimary || DEFAULT_MODELS[0];
  const fallbacks = configuredFallbacks === undefined
    ? DEFAULT_MODELS.slice(1)
    : configuredFallbacks.split(",").map((model) => model.trim()).filter(Boolean);
  // Keep the configured chain first, then include known-good free fallbacks.
  // This prevents a stale dashboard override from leaving the panel with no
  // working model when a free provider is temporarily unavailable.
  const chain = [...new Set([primary, ...fallbacks, ...DEFAULT_MODELS])].filter(isAllowedModel);
  if (configuredPrimary && !isAllowedModel(configuredPrimary)) {
    console.warn("OpenRouter primary model ignored; only free chat models are allowed", { model: configuredPrimary });
  }
  for (const model of fallbacks) {
    if (!isAllowedModel(model)) console.warn("OpenRouter fallback model ignored; only free chat models are allowed", { model });
  }
  return chain;
}

function stripResponse(text: string) {
  return text
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
}

function responseText(data: ChatResult) {
  const content = data.choices?.[0]?.message?.content;
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    return content.map((item) => {
      if (item && typeof item === "object" && "text" in item) return String(item.text ?? "");
      return "";
    }).join("\n").trim();
  }
  return "";
}

const delay = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

/** Calls OpenRouter models in order until a valid JSON response passes the caller's shape check. */
export async function requestJson<T>(
  system: string,
  user: string,
  validate: (value: unknown) => T,
  maxTokens = 1100,
  context = "inference",
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<T> {
  const apiKey = Deno.env.get("OPENROUTER_API_KEY");
  if (!apiKey) throw new Error("The examiner is unavailable, please try again");

  const models = modelChain();
  if (models.length === 0) throw new Error("The examiner is unavailable, please try again");

  for (const model of models) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    let status: number | string = "network error";
    try {
      const response = await fetch(CHAT_COMPLETIONS_URL, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": Deno.env.get("APP_URL") || "https://defense-room.vercel.app",
          "X-Title": "Defence Room",
        },
        body: JSON.stringify({
          model,
          temperature: 0.4,
          max_tokens: maxTokens,
          stream: false,
          messages: [{ role: "system", content: system }, { role: "user", content: user }],
        }),
      });
      status = response.status;
      if (!response.ok) {
        console.warn("OpenRouter model failed", { context, model, status });
        if (response.status === 429) await delay(RATE_LIMIT_DELAY_MS);
        if ([404, 410, 429].includes(response.status) || response.status >= 500) continue;
        break;
      }

      const data = await response.json() as ChatResult;
      const content = responseText(data);
      if (!content) {
        console.warn("OpenRouter model failed", { context, model, status, reason: "empty content" });
        continue;
      }

      let result: unknown;
      try {
        result = JSON.parse(stripResponse(content));
      } catch {
        console.warn("OpenRouter model failed", { context, model, status, reason: "invalid JSON" });
        continue;
      }

      try {
        const validated = validate(result);
        console.info("OpenRouter model answered", { context, model, status });
        return validated;
      } catch (error) {
        console.warn("OpenRouter model failed", {
          model,
          context,
          status,
          reason: error instanceof Error ? error.message : "invalid response shape",
        });
      }
    } catch (error) {
      const reason = controller.signal.aborted ? "timeout" : error instanceof Error ? error.name : "network error";
      console.warn("OpenRouter model failed", { context, model, status, reason });
    } finally {
      clearTimeout(timeoutId);
    }
  }

  throw new Error("The examiner is unavailable, please try again");
}
