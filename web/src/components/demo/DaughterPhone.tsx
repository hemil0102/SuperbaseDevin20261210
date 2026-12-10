"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { TrafficLight } from "@/components/TrafficLight";
import { useNow } from "@/lib/hooks";
import { demoSignIn, sendTrotSong, thumbnail, type DemoEvent } from "@/lib/demo";
import { timeAgo } from "@/lib/time";
import type { Alert, CheckIn, Message, Profile } from "@/lib/types";

type AlertRow = { alert: Alert & { acker: { full_name: string } | null } };

const QUICK = ["Did you eat? 🍚", "Love you, Mom ❤️", "I'll call tonight 📞"];
const DAY_MS = 24 * 60 * 60_000;

const HERO: Record<Profile["status"], { emoji: string; bg: string }> = {
  green: { emoji: "😊", bg: "from-green-400 to-emerald-500" },
  yellow: { emoji: "😟", bg: "from-yellow-300 to-amber-500" },
  red: { emoji: "🚨", bg: "from-red-500 to-rose-600" },
};

const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const startOfDay = (t: number) => new Date(new Date(t).setHours(0, 0, 0, 0)).getTime();

export function DaughterPhone({ onEvent }: { onEvent: (e: Omit<DemoEvent, "id">) => void }) {
  const now = useNow();
  const [client, setClient] = useState<SupabaseClient | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const [mom, setMom] = useState<Profile | null>(null);
  const [checkIns, setCheckIns] = useState<CheckIn[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [draft, setDraft] = useState("");
  const [celebrate, setCelebrate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chatBox = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const onEventRef = useRef(onEvent);
  const lastStatus = useRef<Profile["status"] | null>(null);
  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  const loadAlerts = useCallback(async (c: SupabaseClient, uid: string) => {
    const { data } = await c
      .from("alert_recipients")
      .select("alert:alerts(*, acker:profiles!alerts_acknowledged_by_fkey(full_name))")
      .eq("user_id", uid)
      .order("created_at", { ascending: false })
      .limit(10);
    setAlerts(((data as unknown as AlertRow[]) ?? []).filter((r) => r.alert && r.alert.status !== "resolved"));
  }, []);

  useEffect(() => {
    let channel: ReturnType<SupabaseClient["channel"]> | null = null;
    let c: SupabaseClient | null = null;
    let cancelled = false;
    demoSignIn("daughter")
      .then(async ({ client, userId }) => {
        c = client;
        setClient(client);
        setMe(userId);
        const { data: link } = await client
          .from("guardianships")
          .select("senior:profiles!guardianships_senior_id_fkey(*)")
          .eq("guardian_id", userId)
          .limit(1)
          .single();
        const senior = (link as unknown as { senior: Profile } | null)?.senior;
        if (!senior) return setError("Jiwon is not linked to Grandma yet.");
        setMom(senior);
        lastStatus.current = senior.status;
        const weekAgo = new Date(startOfDay(Date.now()) - 6 * DAY_MS).toISOString();
        const [{ data: ci }, { data: msgs }] = await Promise.all([
          client.from("check_ins").select("*").eq("senior_id", senior.id).gte("created_at", weekAgo).order("created_at", { ascending: false }),
          client.from("messages").select("*").eq("senior_id", senior.id).order("created_at", { ascending: false }).limit(50),
        ]);
        setCheckIns((ci as CheckIn[]) ?? []);
        setMessages(((msgs as Message[]) ?? []).reverse());
        await loadAlerts(client, userId);

        if (cancelled) return;
        channel = client
          .channel(`demo-daughter-${userId}-${crypto.randomUUID()}`)
          .on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${senior.id}` }, (payload) => {
            const next = payload.new as Profile;
            if (lastStatus.current !== next.status && next.status !== "green") {
              onEventRef.current({ text: `${next.status === "red" ? "🔴" : "🟡"} Light turned ${next.status}`, to: "daughter" });
            }
            lastStatus.current = next.status;
            setMom((prev) => (prev ? { ...prev, ...next } : prev));
          })
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "check_ins", filter: `senior_id=eq.${senior.id}` }, (payload) => {
            const ci = payload.new as CheckIn;
            setCheckIns((list) => [ci, ...list]);
            if (ci.note === "trot") {
              setCelebrate(true);
              setTimeout(() => setCelebrate(false), 7000);
              root.current?.parentElement?.scrollTo({ top: 0, behavior: "smooth" });
            }
          })
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `senior_id=eq.${senior.id}` }, (payload) =>
            setMessages((list) => (list.some((x) => x.id === payload.new.id) ? list : [...list, payload.new as Message])),
          )
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "alert_recipients", filter: `user_id=eq.${userId}` }, () => {
            loadAlerts(client, userId);
            onEventRef.current({ text: "🚨 Alert sent to Jiwon", to: "daughter" });
          })
          .on("postgres_changes", { event: "UPDATE", schema: "public", table: "alerts" }, () => loadAlerts(client, userId))
          .subscribe();
      })
      .catch((e) => setError(e.message));
    return () => {
      cancelled = true;
      if (c && channel) c.removeChannel(channel);
    };
  }, [loadAlerts]);

  useEffect(() => {
    const box = chatBox.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [messages.length]);

  if (error) return <p className="p-6 pt-12 text-red-600">{error}</p>;
  if (!client || !mom || !me) return <p className="p-6 pt-12 text-neutral-500">Opening Jiwon&apos;s phone...</p>;

  async function send(body: string) {
    if (!body.trim()) return;
    const { data, error } = await client!
      .from("messages")
      .insert({ senior_id: mom!.id, sender_id: me, body: body.trim() })
      .select()
      .single<Message>();
    if (error) return setError(error.message);
    setMessages((list) => [...list, data]);
    setDraft("");
    onEvent({ text: `💌 Jiwon: "${body.trim()}"`, to: "grandma" });
  }

  async function acknowledge(id: number) {
    const { error } = await client!.rpc("acknowledge_alert", { p_alert: id });
    if (error) return setError(error.message);
    await loadAlerts(client!, me!);
    onEvent({ text: "🏃 Jiwon is checking on Grandma", to: "grandma" });
  }

  const today = startOfDay(now);
  const todays = checkIns.filter((c) => new Date(c.created_at).getTime() >= today);
  const okToday = todays.find((c) => c.note !== "trot") ?? todays[0];
  const week = Array.from({ length: 7 }, (_, i) => {
    const day = today - (6 - i) * DAY_MS;
    const done = checkIns.some((c) => {
      const t = new Date(c.created_at).getTime();
      return t >= day && t < day + DAY_MS;
    });
    return { day, done, label: new Date(day).toLocaleDateString("en-US", { weekday: "narrow" }) };
  });
  const daysDone = week.filter((d) => d.done).length;
  const hero = HERO[mom.status];
  const openAlert = alerts[0]?.alert;

  return (
    <div ref={root} className="flex flex-col gap-4 bg-gradient-to-b from-sky-50 to-white px-5 pb-6 pt-12">
      {celebrate && (
        <div className="sticky top-8 z-20 -mb-2 animate-[pop_0.4s_ease-out] rounded-3xl bg-green-500 p-4 text-center text-white shadow-2xl ring-4 ring-green-200">
          <p className="text-4xl">✅🎵💚</p>
          <p className="text-2xl font-black">Mom is OK!</p>
          <p className="text-sm font-semibold">She&apos;s watching the trot song you sent. Checked in automatically.</p>
        </div>
      )}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-neutral-500">Hi Jiwon 👋</p>
          <p className="text-xl font-extrabold">How&apos;s Mom today?</p>
        </div>
        <TrafficLight status={mom.status} size="sm" />
      </div>

      <div className={`rounded-3xl bg-gradient-to-br ${hero.bg} p-5 text-white shadow-lg`}>
        <div className="flex items-center gap-3">
          <span className="text-5xl">{hero.emoji}</span>
          <div>
            <p className="text-lg font-extrabold leading-tight">
              {mom.status === "red"
                ? "Mom isn't responding"
                : mom.status === "yellow"
                  ? "Mom missed her check-in"
                  : okToday
                    ? "Mom checked in today ✅"
                    : "Waiting for today's check-in ⏳"}
            </p>
            <p className="text-sm opacity-90">
              {okToday ? `at ${clock(okToday.created_at)} · ` : ""}last activity {now ? timeAgo(mom.last_check_in_at, now) : ""}
            </p>
          </div>
        </div>
      </div>

      {openAlert && (
        <div className={`rounded-3xl border-2 p-4 ${openAlert.level === "red" ? "border-red-500 bg-red-50" : "border-yellow-400 bg-yellow-50"}`}>
          <p className="font-extrabold">
            {openAlert.level === "red" ? "🚨 Neighbors have been alerted too" : "⚠️ Mom hasn't tapped I'm OK"}
          </p>
          {openAlert.status === "acknowledged" ? (
            <p className="mt-1 text-sm font-semibold">🏃 {openAlert.acker?.full_name ?? "Someone"} is checking on her</p>
          ) : (
            <button onClick={() => acknowledge(openAlert.id)} className="mt-2 w-full rounded-2xl bg-neutral-900 py-2.5 font-bold text-white">
              I&apos;ll check on her
            </button>
          )}
        </div>
      )}

      <div className="rounded-3xl border border-sky-100 bg-white p-4">
        <div className="flex items-center justify-between">
          <p className="font-extrabold">📅 This week</p>
          <p className="text-sm font-semibold text-green-700">{daysDone}/7 days</p>
        </div>
        <div className="mt-3 flex justify-between">
          {week.map((d, i) => (
            <div key={d.day} className="flex flex-col items-center gap-1">
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-full text-sm ${
                  d.done ? "bg-green-500 text-white" : i === 6 ? "border-2 border-dashed border-neutral-300" : "bg-neutral-100 text-neutral-400"
                }`}
              >
                {d.done ? "✓" : ""}
              </span>
              <span className={`text-xs ${i === 6 ? "font-bold" : "text-neutral-500"}`}>{i === 6 ? "Today" : d.label}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-3xl border border-sky-100 bg-white p-4">
        <p className="font-extrabold">🕒 Today&apos;s activity</p>
        <ul className="mt-2 flex flex-col gap-2">
          {todays.length === 0 && <li className="text-sm text-neutral-500">Nothing yet today.</li>}
          {todays.slice(0, 5).map((c) => (
            <li key={c.id} className="flex items-center gap-3 text-sm">
              <span className={`flex h-8 w-8 items-center justify-center rounded-full ${c.note === "trot" ? "bg-fuchsia-100" : "bg-green-100"}`}>
                {c.note === "trot" ? "🎵" : "✅"}
              </span>
              <span className="flex-1 font-medium">{c.note === "trot" ? "Watched trot · auto OK" : "Tapped I'm OK"}</span>
              <span className="text-neutral-500">{clock(c.created_at)}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-3xl border border-sky-100 bg-white p-4">
        <p className="font-extrabold">💬 Chat with Mom</p>
        <div ref={chatBox} className="mt-2 flex max-h-44 flex-col gap-2 overflow-y-auto">
          {messages.map((m) => {
            const mine = m.sender_id === me;
            return (
              <div key={m.id} className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${mine ? "self-end bg-sky-500 text-white" : "self-start bg-amber-100"}`}>
                {!mine && <span className="block text-xs font-bold text-amber-700">Mom 👵</span>}
                {m.body}
                {m.video_id && (
                  // eslint-disable-next-line @next/next/no-img-element -- YouTube thumbnail
                  <img src={thumbnail(m.video_id)} alt="Trot video" className="mt-1 w-full rounded-xl" />
                )}
              </div>
            );
          })}
        </div>
        <button
          onClick={async () => {
            try {
              await sendTrotSong();
              onEvent({ text: "🎵 Jiwon sent Mom a trot song", to: "grandma" });
            } catch (e) {
              setError((e as Error).message);
            }
          }}
          className="mt-2 w-full rounded-2xl bg-gradient-to-r from-fuchsia-500 to-orange-400 py-2.5 text-sm font-extrabold text-white"
        >
          🎵 Send Mom a trot song
        </button>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {QUICK.map((q) => (
            <button key={q} onClick={() => send(q)} className="rounded-full bg-sky-100 px-2.5 py-1 text-xs font-semibold text-sky-800">
              {q}
            </button>
          ))}
        </div>
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send(draft);
          }}
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={500}
            placeholder="Message Mom..."
            className="min-w-0 flex-1 rounded-full border border-neutral-300 px-3 py-2 text-sm"
          />
          <button className="rounded-full bg-sky-500 px-4 text-sm font-bold text-white">Send</button>
        </form>
      </div>
    </div>
  );
}
