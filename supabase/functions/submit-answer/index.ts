import { authorizeSession, generateQuestion, generateResult, getHistory, json, options } from "../_shared/engine.ts";

const isWeak = (answer: string) => answer.trim().split(/\s+/).length < 16 || /\bi don't know\b|\bnot sure\b|\bno idea\b/i.test(answer);

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return options();
  if (request.method !== "POST") return json({ error: "Use POST to submit an answer." }, 405);
  try {
    const body = await request.json();
    const sessionId = String(body.sessionId ?? "");
    const accessToken = String(body.accessToken ?? "");
    const answer = String(body.answer ?? "").trim().slice(0, 10000);
    const turnId = String(body.turnId ?? "");
    if (!answer || answer.length < 2) return json({ error: "Write a little more before sending your answer." }, 400);
    if (!/^[0-9a-f-]{36}$/i.test(turnId)) return json({ error: "Your answer could not be sent. Please try again." }, 400);
    const admin = await authorizeSession(sessionId, accessToken);
    const { data: session, error: sessionError } = await admin.from("sessions").select("id,title,department,institution,project_text,pdf_text,round,status").eq("id", sessionId).single();
    if (sessionError || !session) throw new Error("We could not find that practice session.");
    if (session.status === "complete") return json({ error: "This defence is complete. Open your report to see the results." }, 409);
    const round = Math.max(1, Math.min(8, Number(session.round) || 1));
    const idempotencyKey = `${sessionId}:answer:${turnId}`;
    const { error: answerError } = await admin.from("messages").upsert({ session_id: sessionId, role: "user", examiner: null, round, content: answer, idempotency_key: idempotencyKey }, { onConflict: "idempotency_key", ignoreDuplicates: true });
    if (answerError) throw answerError;
    const history = await getHistory(admin, sessionId);
    const reportText = `Project title: ${session.title ?? ""}\nDepartment or course: ${session.department ?? ""}\nInstitution: ${session.institution || "Not provided"}\n\nProject report:\n${session.project_text ?? session.pdf_text ?? ""}`;
    const assistantThisRound = history.filter((message) => message.role === "assistant" && message.round === round);
    const hasFollowup = assistantThisRound.length >= 2;
    const followup = isWeak(answer) && !hasFollowup;
    if (round === 8 && !followup) {
      const result = await generateResult(reportText, history);
      const { error: updateError } = await admin.from("sessions").update({ status: "complete", score: result.score, summary: result.summary, weak_topics: result.weak_topics, scorecard: result }).eq("id", sessionId);
      if (updateError) throw updateError;
      const { error: closingError } = await admin.from("messages").upsert({ session_id: sessionId, role: "assistant", examiner: "Impact Examiner", round: 8, content: "Thank you. The panel has finished reviewing your defence.", idempotency_key: `${sessionId}:closing` }, { onConflict: "idempotency_key", ignoreDuplicates: true });
      if (closingError) throw closingError;
      return json({ result, complete: true });
    }
    const nextRound = followup ? round : Math.min(8, round + 1);
    const question = await generateQuestion(reportText, history, nextRound, followup);
    const key = followup ? `${sessionId}:followup:${round}` : `${sessionId}:question:${nextRound}`;
    const { error: questionError } = await admin.from("messages").upsert({ session_id: sessionId, role: "assistant", examiner: question.examiner, round: question.round, content: question.question, idempotency_key: key }, { onConflict: "idempotency_key", ignoreDuplicates: true });
    if (questionError) throw questionError;
    const { error: updateError } = await admin.from("sessions").update({ round: nextRound, status: "in_progress" }).eq("id", sessionId);
    if (updateError) throw updateError;
    return json({ question });
  } catch (error) {
    console.error("submit-answer failed", error);
    const message = error instanceof Error && error.message === "The examiner is unavailable, please try again" ? error.message : "The panel could not finish that question. Your answer is still here—please retry.";
    return json({ error: message, retryable: true }, 500);
  }
});

