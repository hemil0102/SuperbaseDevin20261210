"use client";

import { useEffect, useState } from "react";
import { Header } from "@/components/Header";
import { STATUS_TEXT, TrafficLight } from "@/components/TrafficLight";
import { useNow, useProfile } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";
import { deadlines, formatDuration, timeAgo } from "@/lib/time";
import type { Profile } from "@/lib/types";

const PRESETS = [
  { label: "Daily (24h + 1h grace)", interval: 1440, escalation: 60 },
  { label: "Demo (1 min + 1 min)", interval: 1, escalation: 1 },
];

type Guardian = { relation: string; profiles: { full_name: string } | null };

export default function SeniorPage() {
  const { profile, setProfile, loading } = useProfile("senior");
  const now = useNow();
  const [busy, setBusy] = useState(false);
  const [guardians, setGuardians] = useState<Guardian[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    supabase
      .from("guardianships")
      .select("relation, profiles!guardianships_guardian_id_fkey(full_name)")
      .eq("senior_id", profile.id)
      .then(({ data }) => setGuardians((data as unknown as Guardian[]) ?? []));

    const channel = supabase
      .channel(`senior-${profile.id}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${profile.id}` },
        (payload) => setProfile((p) => (p ? { ...p, ...(payload.new as Profile) } : p)),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading || !profile) return <Loading />;

  const { yellowAt, redAt } = deadlines(profile);
  const nextDeadline = profile.status === "green" ? yellowAt : redAt;

  async function checkIn() {
    setBusy(true);
    const { data, error } = await supabase.rpc("check_in");
    setBusy(false);
    if (error) return setMessage(error.message);
    setProfile(data as Profile);
    setMessage("Thank you! Your family can see you're OK.");
  }

  async function applyPreset(interval: number, escalation: number) {
    const { data, error } = await supabase
      .from("profiles")
      .update({ checkin_interval_minutes: interval, escalation_minutes: escalation })
      .eq("id", profile!.id)
      .select()
      .single<Profile>();
    if (error) return setMessage(error.message);
    setProfile(data);
  }

  function shareLocation() {
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { error } = await supabase.rpc("set_my_location", {
          p_lat: pos.coords.latitude,
          p_lng: pos.coords.longitude,
        });
        setMessage(error ? error.message : "Location saved. Nearby volunteers can be alerted if needed.");
        if (!error) setProfile({ ...profile!, location: true });
      },
      (err) => setMessage(err.message),
    );
  }

  return (
    <>
      <Header name={profile.full_name} role="senior" />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center gap-8 px-6 py-10">
        <div className="flex items-center gap-6">
          <TrafficLight status={profile.status} size="lg" />
          <div>
            <p className="text-3xl font-bold">{STATUS_TEXT[profile.status]}</p>
            <p className="text-neutral-600">Last check-in {timeAgo(profile.last_check_in_at, now)}</p>
            <p className="text-neutral-600">
              {profile.status === "red"
                ? "Help is on the way. Tap the button to let everyone know you're OK."
                : `${profile.status === "green" ? "Next check-in due" : "Neighbors will be alerted"} in ${formatDuration(nextDeadline - now)}`}
            </p>
          </div>
        </div>

        <button
          onClick={checkIn}
          disabled={busy}
          className="flex h-64 w-64 items-center justify-center rounded-full bg-green-500 text-4xl font-black text-white shadow-2xl ring-8 ring-green-200 transition active:scale-95 disabled:opacity-60"
        >
          {busy ? "..." : "I'm OK"}
        </button>
        {message && <p className="text-lg text-neutral-700">{message}</p>}

        <section className="grid w-full gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-neutral-200 bg-white p-5">
            <h2 className="font-semibold">Invite your family</h2>
            <p className="mt-1 text-sm text-neutral-600">Share this code so they can look out for you.</p>
            <p className="mt-3 font-mono text-3xl font-bold tracking-widest">{profile.invite_code}</p>
            <ul className="mt-3 text-sm text-neutral-600">
              {guardians.length === 0 && <li>No one linked yet.</li>}
              {guardians.map((g, i) => (
                <li key={i}>
                  {g.profiles?.full_name} <span className="capitalize text-neutral-400">({g.relation})</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white p-5">
            <h2 className="font-semibold">Settings</h2>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => {
                const active =
                  profile.checkin_interval_minutes === p.interval && profile.escalation_minutes === p.escalation;
                return (
                  <button
                    key={p.label}
                    onClick={() => applyPreset(p.interval, p.escalation)}
                    className={`rounded-lg border px-3 py-1.5 text-sm ${active ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300"}`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
            <button onClick={shareLocation} className="rounded-lg border border-neutral-300 px-3 py-1.5 text-sm">
              {profile.location ? "Update my location" : "Share my location (for nearby volunteers)"}
            </button>
          </div>
        </section>
      </main>
    </>
  );
}

function Loading() {
  return <div className="flex flex-1 items-center justify-center text-neutral-500">Loading...</div>;
}
