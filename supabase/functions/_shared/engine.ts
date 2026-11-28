import { createClient } from "npm:@supabase/supabase-js@2.119.2";

export const EXAMINERS = ["Methodology Examiner", "Evidence Examiner", "Impact Examiner"] as const;
export type Examiner = typeof EXAMINERS[number];
export type Question = { type: "question"; round: number; examiner: Examiner; question: string };
export type Scorecard = {
  type: "result";
  score: number;
  summary: string;
  scores: { clarity: number; depth: number; evidence: number; confidence: number };
  weak_topics: { topic: string; why: string; revise: string }[];
};
type HistoryMessage = { role: string; examiner: string | null; round: number | null; content: string };

const NVIDIA_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const REQUEST_TIMEOUT_MS = 20_000;

export const isDemoMode = () => !Deno.env.get("NVIDIA_API_KEY");

export const supabaseAdmin = () => {
  const url = Deno.env.get("SUPABASE_URL");
  const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
  const key = (secretKeys ? JSON.parse(secretKeys).default : undefined) ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Server database access is not configured.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
};

export async function requestUserId(request: Request): Promise<string | null> {
  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  try {
    const { data, error } = await supabaseAdmin().auth.getUser(token);
    return error ? null : data.user?.id ?? null;
  } catch {
    return null;
  }
}

export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  },
});

export const options = () => new Response("ok", {
  headers: {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  },
});

export const sha256 = async (value: string) => Array.from(
  new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))),
).map((byte) => byte.toString(16).padStart(2, "0")).join("");

export async function authorizeSession(sessionId: string, accessToken: string) {
  if (!/^[0-9a-f-]{36}$/i.test(sessionId) || accessToken.length < 32) {
    throw new Error("This session link is invalid. Start a new defence.");
  }
  const admin = supabaseAdmin();
  const { data, error } = await admin.from("sessions").select("id,access_token_hash").eq("id", sessionId).single();
  if (error || !data?.access_token_hash) throw new Error("We could not find that practice session.");
  if (await sha256(accessToken) !== data.access_token_hash) {
    throw new Error("This session is private. Open it from the device where you started it.");
  }
  return admin;
}

const DEMO_QUESTIONS = [
  "What specific gap in existing work led you to this project, and how did you confirm that the gap still matters in your department?",
  "Why was your chosen research design the best fit for answering your research question?",
  "How did you select your sample, and what does that choice mean for how far your findings can be applied?",
  "Which tool or instrument did you use to collect your data, and how did you check that it measured what you intended?",
  "Walk us through one key result and the evidence that supports your interpretation.",
  "What alternative explanation could account for your findings, and how did you consider it?",
  "What is the most important limitation of this work, and how would you address it in a follow-up study?",
  "If your department adopted your recommendation, what would change first and how would you know it worked?",
];

export function demoQuestion(round: number): Question {
  return { type: "question", round, examiner: EXAMINERS[(round - 1) % 3], question: DEMO_QUESTIONS[round - 1] };
}

export function demoResult(): Scorecard {
  return {
    type: "result",
    score: 78,
    summary: "You explain the purpose of your work clearly and connect your findings to a practical need. Strengthen the way you justify your sampling choices and show how your evidence supports each conclusion.",
    scores: { clarity: 21, depth: 19, evidence: 17, confidence: 21 },
    weak_topics: [
      { topic: "Sampling strategy", why: "Your justification could connect the selection criteria more directly to the research question.", revise: "Review purposive and stratified sampling, then prepare one sentence on why your chosen method fits your study." },
      { topic: "Evidence and interpretation", why: "The panel needed a clearer link between a result and the conclusion drawn from it.", revise: "Practise citing one specific result before explaining what it means and what it cannot prove." },
    ],
  };
}

function stripMarkdownFences(text: string) {
  return text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
}

function readJson(text: string): unknown {
  const cleaned = stripMarkdownFences(text);
  try {
    return JSON.parse(cleaned);
  } catch {
    throw new Error("The examiner returned invalid JSON.");
  }
}

function parseQuestion(value: unknown, expectedRound: number): Question {
  if (!value || typeof value !== "object") throw new Error("The examiner returned an invalid question shape.");
  const data = value as Record<string, unknown>;
  const expectedExaminer = EXAMINERS[(expectedRound - 1) % 3];
  if (
    data.type !== "question" ||
    data.round !== expectedRound ||
    data.examiner !== expectedExaminer ||
    typeof data.question !== "string" ||
    !data.question.trim()
  ) {
    throw new Error("The examiner returned an invalid question shape.");
  }
  const question = data.question.trim();
  const sentenceCount = question.split(/[.!?]+/).filter((sentence) => sentence.trim().length > 0).length;
  if (sentenceCount > 2) throw new Error("The examiner returned more than two sentences.");
  return { type: "question", round: expectedRound, examiner: expectedExaminer, question: question.slice(0, 700) };
}

function parseResult(value: unknown): Scorecard {
  if (!value || typeof value !== "object") throw new Error("The examiner returned an invalid result shape.");
  const data = value as Record<string, unknown>;
  const raw = data.scores as Record<string, unknown> | null;
  const fields = [raw?.clarity, raw?.depth, raw?.evidence, raw?.confidence];
  if (
    data.type !== "result" ||
    !Number.isInteger(data.score) || Number(data.score) < 0 || Number(data.score) > 100 ||
    typeof data.summary !== "string" || !data.summary.trim() ||
    !raw || fields.some((score) => !Number.isInteger(score) || Number(score) < 0 || Number(score) > 25) ||
    !Array.isArray(data.weak_topics) || data.weak_topics.length > 4
  ) {
    throw new Error("The examiner returned an invalid result shape.");
  }

  const scores = {
    clarity: Number(raw.clarity),
    depth: Number(raw.depth),
    evidence: Number(raw.evidence),
    confidence: Number(raw.confidence),
  };
  const weak_topics = data.weak_topics.map((item) => {
    if (!item || typeof item !== "object") throw new Error("The examiner returned an invalid topic shape.");
    const topic = item as Record<string, unknown>;
    if ([topic.topic, topic.why, topic.revise].some((field) => typeof field !== "string" || !field.trim())) {
      throw new Error("The examiner returned an invalid topic shape.");
    }
    return {
      topic: String(topic.topic).trim().slice(0, 100),
      why: String(topic.why).trim().slice(0, 300),
      revise: String(topic.revise).trim().slice(0, 300),
    };
  });
  const score = scores.clarity + scores.depth + scores.evidence + scores.confidence;
  return { type: "result", score, summary: data.summary.trim().slice(0, 1200), scores, weak_topics };
}

async function requestNvidia(model: string, system: string, user: string): Promise<unknown> {
  const key = Deno.env.get("NVIDIA_API_KEY");
  if (!key) throw new Error("NVIDIA_API_KEY is not configured.");
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(NVIDIA_URL, {
      method: "POST",
      signal: controller.signal,
      headers: { "Authorization": `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
      }),
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 500);
      throw new Error(`NVIDIA returned ${response.status}: ${detail}`);
    }
    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string") throw new Error("NVIDIA returned no response text.");
    return readJson(content);
  } catch (error) {
    if (controller.signal.aborted) throw new Error("NVIDIA request timed out after 20 seconds.");
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function requestValidated<T>(model: string, system: string, user: string, validate: (value: unknown) => T, retries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return validate(await requestNvidia(model, system, user));
    } catch (error) {
      lastError = error;
      console.error(`NVIDIA model ${model} attempt ${attempt + 1} failed`, error);
    }
  }
  throw lastError instanceof Error ? lastError : new Error("NVIDIA request failed.");
}

async function withNvidiaFallback<T>(primaryModel: string, backupModel: string, system: string, user: string, validate: (value: unknown) => T): Promise<T> {
  if (!primaryModel) throw new Error("The NVIDIA primary model is not configured.");
  try {
    return await requestValidated(primaryModel, system, user, validate, 1);
  } catch (primaryError) {
    if (!backupModel || backupModel === primaryModel) throw primaryError;
    console.error(`Falling back from ${primaryModel} to ${backupModel}`, primaryError);
    return await requestValidated(backupModel, system, user, validate, 0);
  }
}

export async function generateQuestion(project: string, history: HistoryMessage[], round: number, followup: boolean): Promise<Question> {
  if (isDemoMode()) return demoQuestion(round);
  const model = Deno.env.get("NVIDIA_MODEL_QUESTION") ?? "";
  const backupModel = Deno.env.get("NVIDIA_MODEL_BACKUP") ?? "";
  const examiner = EXAMINERS[(round - 1) % 3];
  const system = `You are the ${examiner}, a strict but fair final-year project defence examiner. Ask exactly one question at a time, no more than two sentences. Ground it in THIS student's report and target a real weakness in methodology, sample size, data, tools, results, or limitations. ${followup ? "This is the one allowed pushback follow-up for a weak answer. Ask for one concrete detail, then move on." : "This is the next main question in an eight-round defence."} Never reveal scores during the interview. Output ONLY JSON in this exact shape: {"type":"question","round":${round},"examiner":"${examiner}","question":"..."}.`;
  const user = JSON.stringify({ projectText: project.slice(0, 30000), recentConversation: history.slice(-16), round });
  return withNvidiaFallback(model, backupModel, system, user, (value) => parseQuestion(value, round));
}

export async function generateResult(project: string, history: HistoryMessage[]): Promise<Scorecard> {
  if (isDemoMode()) return demoResult();
  const model = Deno.env.get("NVIDIA_MODEL_SCORING") ?? "";
  const backupModel = Deno.env.get("NVIDIA_MODEL_BACKUP") ?? "";
  const system = "You are a strict but fair final-year project defence panel. Review this student's project report and all eight interview rounds. Do not invent evidence. Do not disclose scores until the interview has ended. Output ONLY JSON in this shape: {\"type\":\"result\",\"score\":72,\"summary\":\"...\",\"scores\":{\"clarity\":19,\"depth\":17,\"evidence\":15,\"confidence\":21},\"weak_topics\":[{\"topic\":\"...\",\"why\":\"...\",\"revise\":\"...\"}]}. Give integer subscores from 0 to 25 and a score from 0 to 100. Keep feedback specific to the report and answers. Include up to four real topics to revise.";
  const user = JSON.stringify({ projectText: project.slice(0, 30000), interview: history.slice(-40) });
  return withNvidiaFallback(model, backupModel, system, user, parseResult);
}

export async function getHistory(admin: ReturnType<typeof supabaseAdmin>, sessionId: string) {
  const { data, error } = await admin.from("messages").select("role,examiner,round,content,created_at,idempotency_key").eq("session_id", sessionId).order("created_at", { ascending: true }).order("id", { ascending: true });
  if (error) throw error;
  return data ?? [];
}
