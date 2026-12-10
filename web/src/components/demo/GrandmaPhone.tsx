"use client";

import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { TrafficLight } from "@/components/TrafficLight";
import { useNow } from "@/lib/hooks";
import { demoSignIn, type DemoEvent } from "@/lib/demo";
import { formatDuration } from "@/lib/time";
import type { Message, Profile } from "@/lib/types";

const SONGS = [
  { id: "0tuDgxKHEyg", label: "Lim Young-woong 🎤" },
  { id: "q3zDNBcdmVU", label: "7080 Classics 📻" },
  { id: "9wnyJ-NxMiA", label: "Party Trot 🎉" },
];

const QUICK_REPLIES = ["❤️ I love you", "🍚 I ate well", "😊 Feeling great", "🏠 Come visit soon"];

const MOOD: Record<Profile["status"], { text: string; bg: string }> = {
  green: { text: "Your family knows you're OK 💚", bg: "bg-green-50 text-green-800" },
  yellow: { text: "Jiwon is worried. Tap I'm OK!", bg: "bg-yellow-50 text-yellow-800" },
  red: { text: "Help is coming. Tap I'm OK!", bg: "bg-red-50 text-red-800" },
};

/** Minutes until today's trot time, negative while it is playing time (first hour after). */
function trotCountdown(musicTime: string, now: number) {
  const [h, m] = musicTime.split(":").map(Number);
  const start = new Date(now);
  start.setHours(h, m, 0, 0);
  let diff = start.getTime() - now;
  if (diff < -60 * 60_000) diff += 24 * 60 * 60_000;
  return diff;
}

function formatClock(musicTime: string) {
  const [h, m] = musicTime.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

export function GrandmaPhone({ onEvent }: { onEvent: (e: Omit<DemoEvent, "id">) => void }) {
  const now = useNow();
  const [client, setClient] = useState<SupabaseClient | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [song, setSong] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const chatBox = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let channel: ReturnType<SupabaseClient["channel"]> | null = null;
    let c: SupabaseClient | null = null;
    let cancelled = false;
    demoSignIn("grandma")
      .then(async ({ client, userId }) => {
        c = client;
        setClient(client);
        const [{ data: p }, { data: m }] = await Promise.all([
          client.from("profiles").select("*").eq("id", userId).single<Profile>(),
          client.from("messages").select("*").eq("senior_id", userId).order("created_at", { ascending: false }).limit(50),
        ]);
        setProfile(p);
        setMessages(((m as Message[]) ?? []).reverse());
        if (cancelled) return;
        channel = client
          .channel(`demo-grandma-${userId}-${crypto.randomUUID()}`)
          .on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${userId}` }, (payload) =>
            setProfile((prev) => (prev ? { ...prev, ...(payload.new as Profile) } : prev)),
          )
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `senior_id=eq.${userId}` }, (payload) => {
            const msg = payload.new as Message;
            setMessages((list) => (list.some((x) => x.id === msg.id) ? list : [...list, msg]));
            if (msg.sender_id !== userId) {
              setToast(msg.body);
              setTimeout(() => setToast(null), 4000);
            }
          })
          .subscribe();
      })
      .catch((e) => setError(e.message));
    return () => {
      cancelled = true;
      if (c && channel) c.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    const box = chatBox.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [messages.length]);

  if (error) return <p className="p-6 text-red-600">{error}</p>;
  if (!client || !profile) return <p className="p-6 pt-12 text-neutral-500">Waking up Grandma&apos;s phone...</p>;

  async function checkIn(note?: string) {
    const { data, error } = await client!.rpc("check_in", note ? { p_note: note } : {});
    if (error) return setError(error.message);
    setProfile(data as Profile);
  }

  async function tapOk() {
    await checkIn();
    setSent(true);
    setTimeout(() => setSent(false), 2500);
    onEvent({ text: "✅ Grandma tapped I'm OK", to: "daughter" });
  }

  async function playTrot(id: string) {
    setSong(id);
    await checkIn("trot");
    onEvent({ text: "🎵 Grandma is listening to trot", to: "daughter" });
  }

  async function reply(body: string) {
    const { data, error } = await client!
      .from("messages")
      .insert({ senior_id: profile!.id, sender_id: profile!.id, body })
      .select()
      .single<Message>();
    if (error) return setError(error.message);
    setMessages((list) => [...list, data]);
    onEvent({ text: `💌 Grandma: "${body}"`, to: "daughter" });
  }

  const trotIn = now ? trotCountdown(profile.music_time, now) : 1;
  const trotTime = trotIn <= 0;
  const mood = MOOD[profile.status];
  const hour = now ? new Date(now).getHours() : 9;
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <div className="flex flex-col gap-4 bg-gradient-to-b from-amber-50 to-white px-5 pb-6 pt-12">
      {toast && (
        <div className="sticky top-8 z-20 -mb-2 animate-[pop_0.4s_ease-out] rounded-2xl bg-sky-500 px-4 py-3 text-white shadow-xl">
          <p className="text-xs font-bold opacity-90">💌 New message from Jiwon</p>
          <p className="text-lg font-bold">{toast}</p>
        </div>
      )}
      <div>
        <p className="text-2xl font-extrabold leading-tight">
          {greeting},<br />
          Grandma Kim {hour < 18 ? "☀️" : "🌙"}
        </p>
        <div className={`mt-2 flex items-center gap-2 rounded-2xl px-3 py-2 text-base font-semibold ${mood.bg}`}>
          <TrafficLight status={profile.status} size="sm" />
          {mood.text}
        </div>
      </div>

      <button
        onClick={tapOk}
        className={`relative mx-auto flex h-48 w-48 flex-col items-center justify-center rounded-full text-white shadow-xl ring-8 transition active:scale-95 ${
          profile.status === "green" ? "bg-green-500 ring-green-200" : "animate-pulse bg-orange-500 ring-orange-200"
        }`}
      >
        <span className="text-5xl">{sent ? "💚" : "👋"}</span>
        <span className="text-4xl font-black">I&apos;m OK</span>
        <span className="text-sm opacity-90">{sent ? "Sent to Jiwon!" : "Tap once a day"}</span>
      </button>

      <div
        className={`rounded-3xl bg-gradient-to-br from-fuchsia-500 to-orange-400 p-4 text-white shadow-lg ${trotTime ? "ring-4 ring-yellow-300 animate-[pulse_2s_ease-in-out_infinite]" : ""}`}
      >
        <div className="flex items-center justify-between">
          <p className="text-xl font-extrabold">🎵 Trot Time</p>
          <p className="rounded-full bg-white/25 px-3 py-1 text-sm font-bold">{formatClock(profile.music_time)}</p>
        </div>
        <p className="mt-1 text-sm font-medium">
          {trotTime ? "It's trot time! Let's sing along 🎉" : `Your daily music in ${formatDuration(trotIn)}`}
        </p>
        {song ? (
          <div className="mt-3 overflow-hidden rounded-2xl bg-black">
            <iframe
              className="aspect-video w-full"
              src={`https://www.youtube-nocookie.com/embed/${song}?autoplay=1`}
              title="Trot music"
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : null}
        <div className="mt-3 flex flex-wrap gap-2">
          {SONGS.map((s) => (
            <button
              key={s.id}
              onClick={() => playTrot(s.id)}
              className={`rounded-full px-3 py-1.5 text-sm font-bold ${song === s.id ? "bg-white text-fuchsia-600" : "bg-white/25"}`}
            >
              ▶ {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-3xl border border-amber-200 bg-white p-4">
        <p className="text-lg font-extrabold">💌 Messages</p>
        <div ref={chatBox} className="mt-2 flex max-h-48 flex-col gap-2 overflow-y-auto">
          {messages.length === 0 && <p className="text-neutral-500">No messages yet.</p>}
          {messages.map((m) => {
            const mine = m.sender_id === profile.id;
            return (
              <div
                key={m.id}
                className={`max-w-[85%] rounded-2xl px-3 py-2 text-lg ${mine ? "self-end bg-amber-100" : "self-start bg-sky-100"}`}
              >
                {!mine && <span className="block text-xs font-bold text-sky-700">Jiwon 👩</span>}
                {m.body}
              </div>
            );
          })}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {QUICK_REPLIES.map((q) => (
            <button key={q} onClick={() => reply(q)} className="rounded-2xl bg-amber-100 px-2 py-3 text-base font-bold active:scale-95">
              {q}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
