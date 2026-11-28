import { authorizeSession, getHistory, json, options } from "../_shared/engine.ts";

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return options();
  if (request.method !== "POST") return json({ error: "Use POST to load a report." }, 405);
  try {
    const body = await request.json();
    const sessionId = String(body.sessionId ?? "");
    const accessToken = String(body.accessToken ?? "");
    const admin = await authorizeSession(sessionId, accessToken);
    const { data: session, error } = await admin.from("sessions").select("id,title,department,project_text,status,round,score,summary,weak_topics,scorecard,created_at").eq("id", sessionId).single();
    if (error || !session) throw new Error("We could not find that practice session.");
    const messages = await getHistory(admin, sessionId);
    return json({ session, messages, demo: Deno.env.get("DEMO_MODE") !== "false" });
  } catch (error) {
    console.error("get-session failed", error);
    const message = error instanceof Error ? error.message : "We could not load this session. Please try again.";
    return json({ error: message }, 404);
  }
});

