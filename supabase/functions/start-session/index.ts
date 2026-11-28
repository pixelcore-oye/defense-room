import { generateQuestion, json, options, requestUserId, sha256, supabaseAdmin } from "../_shared/engine.ts";

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return options();
  if (request.method !== "POST") return json({ error: "Use POST to start a practice session." }, 405);
  try {
    const body = await request.json();
    const title = String(body.title ?? "").trim().slice(0, 180);
    const department = String(body.department ?? "").trim().slice(0, 120);
    const institution = String(body.institution ?? "").trim().slice(0, 180);
    const projectText = String(body.projectText ?? "").trim().slice(0, 30000);
    const sessionId = String(body.sessionId ?? "");
    const accessToken = String(body.accessToken ?? "");
    if (!title || !department || projectText.length < 100) return json({ error: "Add a project title, department, and readable project text." }, 400);
    if (!/^[0-9a-f-]{36}$/i.test(sessionId) || accessToken.length < 32) return json({ error: "The session could not be created. Please start again." }, 400);
    const examinerContext = `Project title: ${title}\nDepartment or course: ${department}\nInstitution: ${institution || "Not provided"}\n\nProject report:\n${projectText}`;
    const firstQuestion = await generateQuestion(examinerContext, [], 1, false);
    const admin = supabaseAdmin();
    const userId = await requestUserId(request);
    const accessTokenHash = await sha256(accessToken);
    const { error: createError } = await admin.from("sessions").insert({ id: sessionId, title, department, institution, user_id: userId, project_text: projectText, pdf_text: projectText, status: "in_progress", round: 1, access_token_hash: accessTokenHash, weak_topics: [] });
    if (createError) throw createError;
    const { error: messageError } = await admin.from("messages").insert({ session_id: sessionId, role: "assistant", examiner: firstQuestion.examiner, round: firstQuestion.round, content: firstQuestion.question, idempotency_key: `${sessionId}:question:1` });
    if (messageError) throw messageError;
    return json({ sessionId, question: firstQuestion });
  } catch (error) {
    console.error("start-session failed", error);
    const message = error instanceof Error && error.message === "The examiner is unavailable, please try again" ? error.message : "We could not start your session. Please try again.";
    return json({ error: message }, 500);
  }
});

