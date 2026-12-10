"use client";

import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { TrafficLight } from "@/components/TrafficLight";
import { useNow } from "@/lib/hooks";
import { demoSignIn, SONGS, thumbnail, type DemoEvent } from "@/lib/demo";
import { formatDuration } from "@/lib/time";
import type { Message, Profile } from "@/lib/types";

const QUICK_REPLIES = ["❤️ I love you", "🍚 I ate well", "😊 Feeling great", "🏠 Come visit soon"];
const WATCH_SECONDS = 8;

const MOOD: Record<Profile["status"], { text: string; bg: string }> = {
  green: { text: "Your family knows you're OK 💚", bg: "bg-green-50 text-green-800" },
  yellow: { text: "Jiwon is worried. Tap I'm OK!", bg: "bg-yellow-50 text-yellow-800" },
  red: { text: "Help is coming. Tap I'm OK!", bg: "bg-red-50 text-red-800" },
};

type Gift = { videoId: string; stage: "notify" | "watching" | "done" };

/** Milliseconds until today's trot time, negative during the hour after it starts. */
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
  const [gift, setGift] = useState<Gift | null>(null);
  const [sent, setSent] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const chatBox = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);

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
            if (msg.sender_id === userId) return;
            if (msg.video_id) {
              setGift({ videoId: msg.video_id, stage: "notify" });
              root.current?.parentElement?.scrollTo({ top: 0, behavior: "smooth" });
            } else {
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

  // Watching the song Jiwon sent counts as today's check-in.
  useEffect(() => {
    if (gift?.stage !== "watching" || !client) return;
    const timer = setTimeout(async () => {
      const { data, error } = await client.rpc("check_in", { p_note: "trot" });
      if (error) return setError(error.message);
      setProfile(data as Profile);
      setGift((g) => (g ? { ...g, stage: "done" } : g));
      onEvent({ text: "✅ Auto OK: Grandma watched the song", to: "daughter" });
    }, WATCH_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [gift?.stage, client, onEvent]);

  if (error) return <p className="p-6 pt-12 text-red-600">{error}</p>;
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

  function watchGift(videoId: string) {
    setGift({ videoId, stage: "watching" });
    root.current?.parentElement?.scrollTo({ top: 0 });
    onEvent({ text: "▶️ Grandma opened Jiwon's song", to: "daughter" });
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
    <div ref={root} className={`relative flex min-h-full flex-col gap-4 bg-gradient-to-b from-amber-50 to-white px-5 pb-6 pt-12 ${gift ? "h-[720px] overflow-hidden" : ""}`}>
      {gift && <GiftOverlay gift={gift} onWatch={() => watchGift(gift.videoId)} onClose={() => setGift(null)} />}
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
        className={`rounded-3xl bg-gradient-to-br from-fuchsia-500 to-orange-400 p-4 text-white shadow-lg ${trotTime ? "animate-[pulse_2s_ease-in-out_infinite] ring-4 ring-yellow-300" : ""}`}
      >
        <div className="flex items-center justify-between">
          <p className="text-xl font-extrabold">🎵 Trot Time</p>
          <p className="rounded-full bg-white/25 px-3 py-1 text-sm font-bold">{formatClock(profile.music_time)}</p>
        </div>
        <p className="mt-1 text-sm font-medium">
          {trotTime ? "It's trot time! Let's sing along 🎉" : `Your daily music in ${formatDuration(trotIn)}`}
        </p>
        {song && (
          <div className="mt-3 overflow-hidden rounded-2xl bg-black">
            <iframe
              className="aspect-video w-full"
              src={`https://www.youtube-nocookie.com/embed/${song}?autoplay=1`}
              title="Trot music"
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
            />
          </div>
        )}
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
        <div ref={chatBox} className="mt-2 flex max-h-56 flex-col gap-2 overflow-y-auto">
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
                {m.video_id && (
                  <button onClick={() => watchGift(m.video_id!)} className="mt-1 block overflow-hidden rounded-xl">
                    {/* eslint-disable-next-line @next/next/no-img-element -- YouTube thumbnail */}
                    <img src={thumbnail(m.video_id)} alt="Trot video" className="w-full" />
                  </button>
                )}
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

function GiftOverlay({ gift, onWatch, onClose }: { gift: Gift; onWatch: () => void; onClose: () => void }) {
  if (gift.stage === "notify") {
    return (
      <div className="absolute inset-0 z-30 flex flex-col items-center bg-gradient-to-b from-indigo-900 via-fuchsia-800 to-rose-600 px-5 pt-16 text-white">
        <p className="text-6xl font-light">🔔</p>
        <p className="mt-2 text-sm opacity-80">New message</p>
        <button
          onClick={onWatch}
          className="mt-6 w-full animate-[pop_0.5s_ease-out] rounded-3xl bg-white/95 p-4 text-left text-neutral-900 shadow-2xl"
        >
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-100 text-xl">👩</span>
            <div>
              <p className="text-sm font-extrabold">Jiwon (daughter)</p>
              <p className="text-xs text-neutral-500">just now</p>
            </div>
          </div>
          <p className="mt-2 text-xl font-extrabold">🎵 A trot song for you, Mom!</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- YouTube thumbnail */}
          <img src={thumbnail(gift.videoId)} alt="Trot video" className="mt-2 w-full rounded-2xl" />
          <p className="mt-3 animate-pulse rounded-2xl bg-fuchsia-500 py-3 text-center text-xl font-black text-white">▶ Tap to watch</p>
        </button>
        <button onClick={onClose} className="mt-4 rounded-2xl bg-white/20 px-6 py-2 text-base font-bold">
          Later
        </button>
      </div>
    );
  }
  return (
    <div className="absolute inset-0 z-30 flex flex-col gap-4 bg-neutral-950 px-4 pt-12 text-white">
      <p className="text-lg font-extrabold">🎵 From Jiwon, with love</p>
      <div className="overflow-hidden rounded-2xl bg-black">
        <iframe
          className="aspect-video w-full"
          src={`https://www.youtube-nocookie.com/embed/${gift.videoId}?autoplay=1`}
          title="Trot song from Jiwon"
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
        />
      </div>
      {gift.stage === "watching" ? (
        <div className="rounded-2xl bg-white/10 p-4">
          <p className="font-bold">Enjoy the song! 🎶</p>
          <p className="text-sm opacity-80">Jiwon will know you&apos;re OK while you watch.</p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/20">
            <div className="h-full animate-[fill_8s_linear_forwards] rounded-full bg-green-400" />
          </div>
        </div>
      ) : (
        <div className="animate-[pop_0.4s_ease-out] rounded-2xl bg-green-500 p-4 text-center">
          <p className="text-4xl">💚</p>
          <p className="text-xl font-black">Jiwon got your OK!</p>
          <p className="text-sm">No button needed today.</p>
        </div>
      )}
      <button onClick={onClose} className="mt-auto mb-8 rounded-2xl bg-white/15 py-3 text-lg font-bold">
        Back to home
      </button>
    </div>
  );
}
