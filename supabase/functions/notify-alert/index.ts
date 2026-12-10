// Sends an email to each alert recipient. Called by the alert_recipients insert trigger via pg_net.
// Without RESEND_API_KEY it only logs, so the in-app realtime alert still works on its own.
import { createClient } from "npm:@supabase/supabase-js@2";

type Payload = { alert_id: number; user_id: string; reason: "family" | "neighbor" | "volunteer" };

const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const appUrl = Deno.env.get("APP_URL") ?? "http://localhost:3000";

Deno.serve(async (req) => {
  // The gateway has already verified the JWT signature; only the service role (the DB trigger) may call this.
  const jwt = req.headers.get("Authorization")?.replace("Bearer ", "") ?? "";
  const role = (() => {
    try {
      return JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role;
    } catch {
      return null;
    }
  })();
  if (role !== "service_role") {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  const { alert_id, user_id, reason } = (await req.json()) as Payload;

  const { data: alert, error } = await supabase
    .from("alerts")
    .select("level, senior:profiles!alerts_senior_id_fkey(full_name)")
    .eq("id", alert_id)
    .single();
  if (error) return Response.json({ error: error.message }, { status: 400 });

  const { data: user } = await supabase.auth.admin.getUserById(user_id);
  const seniorName = (alert.senior as unknown as { full_name: string } | null)?.full_name ?? "A senior";
  const urgent = alert.level === "red";
  const subject = urgent
    ? `URGENT: ${seniorName} is not responding`
    : `Heads up: ${seniorName} missed a check-in`;
  const body = urgent
    ? `${seniorName} has not checked in and is not responding. You were notified as ${reason === "volunteer" ? "a nearby volunteer" : `their ${reason}`}. Please check on them and let others know: ${appUrl}/guardian`
    : `${seniorName} missed their check-in. If they don't respond soon, nearby neighbors will be alerted. ${appUrl}/guardian`;

  const email = user?.user?.email;
  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!email || !resendKey) {
    console.log(JSON.stringify({ alert_id, to: email, subject, sent: false }));
    return Response.json({ sent: false, subject });
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: Deno.env.get("ALERT_FROM_EMAIL") ?? "CheckIn Light <onboarding@resend.dev>",
      to: email,
      subject,
      text: body,
    }),
  });
  return Response.json({ sent: res.ok, subject }, { status: res.ok ? 200 : 502 });
});
