import { authorizeSession, json, options, supabaseAdmin } from "../_shared/engine.ts";

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return options();
  if (request.method !== "POST") return json({ error: "Use POST to prepare a private upload." }, 405);
  try {
    const body = await request.json();
    const sessionId = String(body.sessionId ?? "");
    const accessToken = String(body.accessToken ?? "");
    const fileName = String(body.fileName ?? "");
    const fileSize = Number(body.fileSize ?? 0);
    const mimeType = String(body.mimeType ?? "application/pdf");
    if (!fileName.toLowerCase().endsWith(".pdf") || mimeType !== "application/pdf" || fileSize > 10 * 1024 * 1024) return json({ error: "Only PDF files up to 10 MB can be stored." }, 400);
    await authorizeSession(sessionId, accessToken);
    const admin = supabaseAdmin();
    const path = `${sessionId}/${crypto.randomUUID()}.pdf`;
    const { data, error } = await admin.storage.from("projects").createSignedUploadUrl(path);
    if (error || !data?.token) throw error ?? new Error("Could not prepare a private upload.");
    const { error: updateError } = await admin.from("sessions").update({ project_file_path: path, pdf_path: path }).eq("id", sessionId);
    if (updateError) throw updateError;
    return json({ path, token: data.token });
  } catch (error) {
    console.error("create-upload-url failed", error);
    const message = error instanceof Error ? error.message : "We could not prepare a private file upload.";
    return json({ error: message }, 500);
  }
});

