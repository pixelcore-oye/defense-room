import { createClient } from "npm:@supabase/supabase-js@2.119.2";

export const EXAMINERS = ["Methodology Examiner", "Evidence Examiner", "Impact Examiner"] as const;
export type Examiner = typeof EXAMINERS[number];
export type Question = { type: "question"; round: number; examiner: Examiner; question: string };
export type Scorecard = { type: "result"; score: number; summary: string; scores: { clarity: number; depth: number; evidence: number; confidence: number }; weak_topics: { topic: string; why: string; revise: string }[] };

export const supabaseAdmin = () => {
  const url = Deno.env.get("SUPABASE_URL");
  const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
  const key = (secretKeys ? JSON.parse(secretKeys).default : undefined) ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Server database access is not configured.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
};

export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" },
});

export const options = () => new Response("ok", { headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" } });
export const sha256 = async (value: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)))).map((byte) => byte.toString(16).padStart(2, "0")).join("");

export async function authorizeSession(sessionId: string, accessToken: string) {
  if (!/^[0-9a-f-]{36}$/i.test(sessionId) || accessToken.length < 32) throw new Error("This session link is invalid. Start a new defence.");
  const admin = supabaseAdmin();
  const { data, error } = await admin.from("sessions").select("id,access_token_hash").eq("id", sessionId).single();
  if (error || !data?.access_token_hash) throw new Error("We could not find that practice session.");
  const tokenHash = await sha256(accessToken);
  if (tokenHash !== data.access_token_hash) throw new Error("This session is private. Open it from the device where you started it.");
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
  return { type: "result", score: 78, summary: "You explain the purpose of your work clearly and connect your findings to a practical need. Strengthen the way you justify your sampling choices and show how your evidence supports each conclusion.", scores: { clarity: 21, depth: 19, evidence: 17, confidence: 21 }, weak_topics: [{ topic: "Sampling strategy", why: "Your justification could connect the selection criteria more directly to the research question.", revise: "Review purposive and stratified sampling, then prepare one sentence on why your chosen method fits your study." }, { topic: "Evidence and interpretation", why: "The panel needed a clearer link between a result and the conclusion drawn from it.", revise: "Practise citing one specific result before explaining what it means and what it cannot prove." }] };
}

function readJson(text: string): unknown {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { return JSON.parse(cleaned); } catch { const start = cleaned.indexOf("{"); const end = cleaned.lastIndexOf("}"); if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1)); throw new Error("The examiner returned an invalid response."); }
}

async function openAICompatible(baseUrl: string, key: string, model: string, system: string, user: string) {
  const response = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, { method: "POST", headers: { "Authorization": `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ model, temperature: 0.45, response_format: { type: "json_object" }, messages: [{ role: "system", content: system }, { role: "user", content: user }] }) });
  if (!response.ok) throw new Error(`Provider returned ${response.status}`);
  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string") throw new Error("Provider returned no response text.");
  return readJson(content);
}

async function gemini(key: string, model: string, system: string, user: string) {
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text: user }] }], generationConfig: { responseMimeType: "application/json", temperature: 0.45 } }) });
  if (!response.ok) throw new Error(`Gemini returned ${response.status}`);
  const data = await response.json();
  const content = data?.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text ?? "").join("");
  if (typeof content !== "string" || !content) throw new Error("Gemini returned no response text.");
  return readJson(content);
}

async function tryProvider(label: string, callback: () => Promise<unknown>) {
  let last: unknown;
  for (let attempt = 0; attempt < 2; attempt++) { try { return await callback(); } catch (error) { last = error; } }
  console.error(`${label} failed after retry`, last);
  throw last instanceof Error ? last : new Error(`${label} failed.`);
}

function parseQuestion(value: unknown, round: number): Question {
  const data = value as Record<string, unknown>;
  if (data?.type !== "question" || typeof data.question !== "string" || !data.question.trim()) throw new Error("Invalid question response.");
  const safeRound = Number(data.round) === round ? round : round;
  const examiner = EXAMINERS.includes(data.examiner as Examiner) ? data.examiner as Examiner : EXAMINERS[(round - 1) % 3];
  return { type: "question", round: safeRound, examiner, question: data.question.trim().slice(0, 700) };
}

function parseResult(value: unknown): Scorecard {
  const data = value as Record<string, unknown>;
  if (data?.type !== "result" || typeof data.summary !== "string" || !Array.isArray(data.weak_topics)) throw new Error("Invalid scorecard response.");
  const raw = data.scores as Record<string, unknown>;
  const scores = { clarity: clamp(raw?.clarity), depth: clamp(raw?.depth), evidence: clamp(raw?.evidence), confidence: clamp(raw?.confidence) };
  const weak_topics = data.weak_topics.slice(0, 4).map((item) => { const topic = item as Record<string, unknown>; return { topic: String(topic.topic ?? "Review topic").slice(0, 100), why: String(topic.why ?? "Revisit this part of your defence.").slice(0, 300), revise: String(topic.revise ?? "Review your report and practise a clear explanation.").slice(0, 300) }; });
  return { type: "result", score: Object.values(scores).reduce((sum, current) => sum + current, 0), summary: data.summary.slice(0, 1200), scores, weak_topics };
}
function clamp(value: unknown) { return Math.max(0, Math.min(25, Math.round(Number(value) || 0))); }

export async function generateQuestion(project: string, history: { role: string; examiner: string | null; round: number | null; content: string }[], round: number, followup: boolean): Promise<Question> {
  const examiner = EXAMINERS[(round - 1) % 3];
  if (Deno.env.get("DEMO_MODE") !== "false") return demoQuestion(round);
  const system = `You are the ${examiner}, a strict but fair final-year project defence examiner. Ask exactly one question at a time, no more than two sentences. Ground it in the actual report and target a real weakness in methodology, sample size, data, tools, results, or limitations. ${followup ? "This is the one allowed pushback follow-up for the student's weak answer; ask for one concrete detail, then stop." : "This is the next main question in an eight-round defence."} Never reveal scores. Output ONLY valid JSON: {"type":"question","round":${round},"examiner":"${examiner}","question":"..."}.`;
  const user = JSON.stringify({ projectText: project.slice(0, 30000), recentConversation: history.slice(-16), round, task: followup ? "Ask one concise pushback follow-up, then move to the next question." : "Ask the next concise main question." });
  const adaptionBase = Deno.env.get("ADAPTION_BASE_URL"), adaptionKey = Deno.env.get("ADAPTION_API_KEY"), adaptionModel = Deno.env.get("ADAPTION_MODEL");
  const geminiKey = Deno.env.get("GEMINI_API_KEY"), geminiModel = Deno.env.get("GEMINI_MODEL") ?? "gemini-2.5-flash";
  const nvidiaKey = Deno.env.get("NVIDIA_API_KEY"), nvidiaModel = Deno.env.get("NVIDIA_MODEL");
  if (adaptionBase && adaptionKey && adaptionModel) { try { return parseQuestion(await tryProvider("Adaption", () => openAICompatible(adaptionBase, adaptionKey, adaptionModel, system, user)), round); } catch { /* Try next configured provider. */ } }
  if (geminiKey) { try { return parseQuestion(await tryProvider("Gemini", () => gemini(geminiKey, geminiModel, system, user)), round); } catch { /* Try next configured provider. */ } }
  if (nvidiaKey && nvidiaModel) { try { return parseQuestion(await tryProvider("NVIDIA", () => openAICompatible("https://integrate.api.nvidia.com/v1", nvidiaKey, nvidiaModel, system, user)), round); } catch { /* Report no provider available. */ } }
  throw new Error("No examiner model is configured. The demo can continue without model keys.");
}

export async function generateResult(project: string, history: { role: string; examiner: string | null; round: number | null; content: string }[]): Promise<Scorecard> {
  if (Deno.env.get("DEMO_MODE") !== "false") return demoResult();
  const system = "You are a strict but fair final-year project defence panel. Review the project and entire interview. Output ONLY valid JSON: {\"type\":\"result\",\"score\":72,\"summary\":\"...\",\"scores\":{\"clarity\":19,\"depth\":17,\"evidence\":15,\"confidence\":21},\"weak_topics\":[{\"topic\":\"...\",\"why\":\"...\",\"revise\":\"...\"}]}. Give four integer subscores from 0 to 25. Keep summary practical and specific. Include 2 to 4 real weak topics from the project and answers. Never inflate scores.";
  const user = JSON.stringify({ projectText: project.slice(0, 30000), interview: history.slice(-40) });
  const adaptionBase = Deno.env.get("ADAPTION_BASE_URL"), adaptionKey = Deno.env.get("ADAPTION_API_KEY"), adaptionModel = Deno.env.get("ADAPTION_MODEL");
  const geminiKey = Deno.env.get("GEMINI_API_KEY"), geminiModel = Deno.env.get("GEMINI_MODEL") ?? "gemini-2.5-flash";
  const nvidiaKey = Deno.env.get("NVIDIA_API_KEY"), nvidiaModel = Deno.env.get("NVIDIA_MODEL");
  if (adaptionBase && adaptionKey && adaptionModel) { try { return parseResult(await tryProvider("Adaption", () => openAICompatible(adaptionBase, adaptionKey, adaptionModel, system, user))); } catch { /* Try next configured provider. */ } }
  if (geminiKey) { try { return parseResult(await tryProvider("Gemini", () => gemini(geminiKey, geminiModel, system, user))); } catch { /* Try next configured provider. */ } }
  if (nvidiaKey && nvidiaModel) { try { return parseResult(await tryProvider("NVIDIA", () => openAICompatible("https://integrate.api.nvidia.com/v1", nvidiaKey, nvidiaModel, system, user))); } catch { /* Try next configured provider. */ } }
  throw new Error("No examiner model is configured. The demo can continue without model keys.");
}

export async function getHistory(admin: ReturnType<typeof supabaseAdmin>, sessionId: string) {
  const { data, error } = await admin.from("messages").select("role,examiner,round,content,created_at,idempotency_key").eq("session_id", sessionId).order("created_at", { ascending: true }).order("id", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

