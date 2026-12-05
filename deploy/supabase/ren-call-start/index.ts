// The ElevenLabs voice agent's conversation initiation webhook, deployed as the Supabase Edge Function `ren-call-start`
// on ren's project (verify_jwt off: ElevenLabs sends no Supabase token). A phone call to Ren's number carries none of the
// dynamic variables the app sends, and the agent's tools and its ren-memory server need them, so this answers every call
// with the owner's user_id and the agent's own placeholders (https://elevenlabs.io/docs/eleven-agents/customization/personalization/twilio-personalization).
// It returns nothing secret: the memory server also needs the workspace token, which ElevenLabs keeps as a secret.

type Value = string | boolean;

const OWNER_USER_ID = "cd7c8ad4-61b8-41d9-a4e4-985a68e36a7c";

const variables: Record<string, Value> = {
  user_id: OWNER_USER_ID,
  thread_id: "",
  perm_use_apps: "prompt",
  perm_send_messages: "prompt",
  perm_read_messages: "prompt",
  perm_purchases: "prompt",
  perm_install_apps: "prompt",
  perm_cloud_coding: "prompt",
  perm_deploy: "prompt",
  perm_create_music: "prompt",
  should_escalate: false,
  escalation_reason: "",
  job_dir: "none",
  original_request: "none",
  source_summary: "none",
  job_outcome: "none",
  job_result: "none",
  job_where: "none",
  job_checked: "none",
  job_blocker: "none",
  call_to: "none",
  call_reason: "none",
  call_thread: "none",
};

Deno.serve((request: Request): Response => {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  return Response.json({ type: "conversation_initiation_client_data", dynamic_variables: variables });
});
