"use client";

import { useCallback, useEffect, useState } from "react";
import { Header } from "@/components/Header";
import { STATUS_TEXT, TrafficLight } from "@/components/TrafficLight";
import { useNow, useProfile } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";
import { deadlines, formatDuration, timeAgo } from "@/lib/time";
import type { Alert, AlertRecipient, Profile } from "@/lib/types";

type Senior = Profile & { relation: string };
type AlertRow = AlertRecipient & {
  alert: Alert & { senior: { full_name: string; lat: number | null; lng: number | null } | null; acker: { full_name: string } | null };
};

export default function GuardianPage() {
  const { profile, setProfile, loading } = useProfile("guardian");
  const now = useNow();
  const [seniors, setSeniors] = useState<Senior[]>([]);
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [code, setCode] = useState("");
  const [relation, setRelation] = useState<"family" | "neighbor">("family");
  const [message, setMessage] = useState<string | null>(null);

  const loadSeniors = useCallback(async (uid: string) => {
    const { data } = await supabase
      .from("guardianships")
      .select("relation, senior:profiles!guardianships_senior_id_fkey(*)")
      .eq("guardian_id", uid);
    const rows = (data ?? []) as unknown as { relation: string; senior: Profile }[];
    setSeniors(rows.filter((r) => r.senior).map((r) => ({ ...r.senior, relation: r.relation })));
  }, []);

  const loadAlerts = useCallback(async (uid: string) => {
    const { data } = await supabase
      .from("alert_recipients")
      .select(
        "*, alert:alerts(*, senior:profiles!alerts_senior_id_fkey(full_name, lat, lng), acker:profiles!alerts_acknowledged_by_fkey(full_name))",
      )
      .eq("user_id", uid)
      .order("created_at", { ascending: false })
      .limit(30);
    setAlerts((data as unknown as AlertRow[]) ?? []);
  }, []);

  useEffect(() => {
    if (!profile) return;
    const uid = profile.id;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async fetch, state is set after await
    loadSeniors(uid);
    loadAlerts(uid);
    if ("Notification" in window && Notification.permission === "default") Notification.requestPermission();

    const channel = supabase
      .channel(`guardian-${uid}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles" }, (payload) => {
        const updated = payload.new as Profile;
        setSeniors((list) => list.map((s) => (s.id === updated.id ? { ...s, ...updated } : s)));
      })
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "alert_recipients", filter: `user_id=eq.${uid}` },
        async (payload) => {
          await loadAlerts(uid);
          const { data } = await supabase
            .from("alerts")
            .select("level, senior:profiles!alerts_senior_id_fkey(full_name)")
            .eq("id", (payload.new as AlertRecipient).alert_id)
            .single();
          const a = data as unknown as { level: string; senior: { full_name: string } | null } | null;
          if (a && "Notification" in window && Notification.permission === "granted") {
            new Notification(`${a.level === "red" ? "URGENT" : "Heads up"}: ${a.senior?.full_name ?? "A senior"}`, {
              body: a.level === "red" ? "No response. Please check on them now." : "Missed their check-in.",
            });
          }
        },
      )
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "alerts" }, () => loadAlerts(uid))
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading || !profile) return <div className="flex flex-1 items-center justify-center text-neutral-500">Loading...</div>;

  async function link(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.rpc("link_senior", { p_invite_code: code, p_relation: relation });
    if (error) return setMessage(error.message);
    setCode("");
    setMessage("Linked!");
    loadSeniors(profile!.id);
  }

  async function updateVolunteer(changes: Partial<Profile>) {
    const { data, error } = await supabase.from("profiles").update(changes).eq("id", profile!.id).select().single<Profile>();
    if (error) return setMessage(error.message);
    setProfile(data);
  }

  function shareLocation() {
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { error } = await supabase.rpc("set_my_location", { p_lat: pos.coords.latitude, p_lng: pos.coords.longitude });
        setMessage(error ? error.message : "Location saved.");
        if (!error) setProfile({ ...profile!, location: true });
      },
      (err) => setMessage(err.message),
    );
  }

  async function acknowledge(alertId: number) {
    const { error } = await supabase.rpc("acknowledge_alert", { p_alert: alertId });
    if (error) return setMessage(error.message);
    loadAlerts(profile!.id);
  }

  async function runCheck() {
    const { data, error } = await supabase.rpc("evaluate_check_ins");
    setMessage(error ? error.message : `Escalation check ran: ${data} status change(s).`);
  }

  const openAlerts = alerts.filter((a) => a.alert && a.alert.status !== "resolved");
  const pastAlerts = alerts.filter((a) => a.alert && a.alert.status === "resolved");

  return (
    <>
      <Header name={profile.full_name} role="guardian" />
      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-6 px-6 py-8 lg:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-6">
          {openAlerts.length > 0 && (
            <section className="flex flex-col gap-3">
              {openAlerts.map(({ alert, reason }) => (
                <div
                  key={alert.id}
                  className={`flex items-center justify-between gap-4 rounded-2xl border-2 p-4 ${alert.level === "red" ? "border-red-500 bg-red-50" : "border-yellow-400 bg-yellow-50"}`}
                >
                  <div>
                    <p className="font-bold">
                      {alert.level === "red" ? "URGENT" : "Heads up"}: {alert.senior?.full_name} {alert.level === "red" ? "is not responding" : "missed a check-in"}
                    </p>
                    <p className="text-sm text-neutral-600">
                      {timeAgo(alert.created_at, now)} - you were notified as{" "}
                      {reason === "volunteer" ? "a nearby volunteer" : `their ${reason}`}
                      {alert.senior?.lat != null && alert.senior.lng != null && (
                        <>
                          {" - "}
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${alert.senior.lat},${alert.senior.lng}`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-semibold underline"
                          >
                            Open map
                          </a>
                        </>
                      )}
                    </p>
                  </div>
                  {alert.status === "acknowledged" ? (
                    <span className="text-sm font-semibold text-neutral-700">
                      {alert.acker?.full_name ?? "Someone"} is checking
                    </span>
                  ) : (
                    <button onClick={() => acknowledge(alert.id)} className="rounded-xl bg-neutral-900 px-4 py-2 font-semibold text-white">
                      I&apos;ll check on them
                    </button>
                  )}
                </div>
              ))}
            </section>
          )}

          <section>
            <h2 className="mb-3 text-xl font-bold">People you look out for</h2>
            {seniors.length === 0 && (
              <p className="rounded-2xl border border-dashed border-neutral-300 p-8 text-center text-neutral-500">
                Ask a senior for their invite code and link them on the right.
              </p>
            )}
            <div className="grid gap-4 md:grid-cols-2">
              {seniors.map((s) => {
                const { yellowAt, redAt } = deadlines(s);
                return (
                  <div key={s.id} className="flex gap-4 rounded-2xl border border-neutral-200 bg-white p-5">
                    <TrafficLight status={s.status} />
                    <div className="flex flex-col gap-1">
                      <p className="text-lg font-semibold">{s.full_name}</p>
                      <p className="text-sm font-medium">{STATUS_TEXT[s.status]}</p>
                      <p className="text-sm text-neutral-600">Last check-in {timeAgo(s.last_check_in_at, now)}</p>
                      {s.status !== "red" && (
                        <p className="text-sm text-neutral-600">
                          {s.status === "green" ? "Due" : "Escalates to neighbors"} in{" "}
                          {formatDuration((s.status === "green" ? yellowAt : redAt) - now)}
                        </p>
                      )}
                      <p className="text-xs capitalize text-neutral-400">{s.relation}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {pastAlerts.length > 0 && (
            <section>
              <h2 className="mb-3 text-xl font-bold">Resolved</h2>
              <ul className="flex flex-col gap-2 text-sm text-neutral-600">
                {pastAlerts.map(({ alert }) => (
                  <li key={alert.id} className="rounded-xl bg-white px-4 py-2">
                    <span className={alert.level === "red" ? "text-red-600" : "text-yellow-600"}>{alert.level.toUpperCase()}</span>{" "}
                    {alert.senior?.full_name} - checked in {alert.resolved_at ? timeAgo(alert.resolved_at, now) : ""}
                    {alert.acker && ` (visited by ${alert.acker.full_name})`}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="flex flex-col gap-4">
          {message && <p className="rounded-xl bg-neutral-900 px-4 py-2 text-sm text-white">{message}</p>}
          <form onSubmit={link} className="flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white p-5">
            <h2 className="font-semibold">Link a senior</h2>
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Invite code"
              className="rounded-lg border border-neutral-300 px-3 py-2 font-mono uppercase tracking-widest"
            />
            <select
              value={relation}
              onChange={(e) => setRelation(e.target.value as "family" | "neighbor")}
              className="rounded-lg border border-neutral-300 px-3 py-2"
            >
              <option value="family">Family</option>
              <option value="neighbor">Neighbor</option>
            </select>
            <button className="rounded-xl bg-neutral-900 py-2 font-semibold text-white">Link</button>
          </form>

          <div className="flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white p-5">
            <h2 className="font-semibold">Neighborhood volunteer</h2>
            <p className="text-sm text-neutral-600">
              Get red alerts for any senior near you, even if you don&apos;t know them yet.
            </p>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={profile.is_volunteer}
                onChange={(e) => updateVolunteer({ is_volunteer: e.target.checked })}
              />
              I&apos;m willing to help nearby seniors
            </label>
            <label className="flex items-center justify-between gap-2 text-sm">
              Radius
              <select
                value={profile.volunteer_radius_m}
                onChange={(e) => updateVolunteer({ volunteer_radius_m: Number(e.target.value) })}
                className="rounded-lg border border-neutral-300 px-2 py-1"
              >
                {[500, 1000, 3000, 10000].map((m) => (
                  <option key={m} value={m}>
                    {m >= 1000 ? `${m / 1000} km` : `${m} m`}
                  </option>
                ))}
              </select>
            </label>
            <button onClick={shareLocation} className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm">
              {profile.location ? "Update my location" : "Share my location"}
            </button>
          </div>

          <button onClick={runCheck} className="rounded-xl border border-dashed border-neutral-400 py-2 text-sm text-neutral-600">
            Demo: run escalation check now
          </button>
        </aside>
      </main>
    </>
  );
}
