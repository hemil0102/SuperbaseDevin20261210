"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { DaughterPhone } from "@/components/demo/DaughterPhone";
import { GrandmaPhone } from "@/components/demo/GrandmaPhone";
import { DaughterArt, GrandmaArt } from "@/components/demo/Illustrations";
import { PhoneFrame } from "@/components/demo/PhoneFrame";
import { demoClient, sendTrotSong, type DemoEvent } from "@/lib/demo";
import { deadlines } from "@/lib/time";
import type { Profile } from "@/lib/types";

export default function DemoPage() {
  const [events, setEvents] = useState<DemoEvent[]>([]);
  const [busy, setBusy] = useState(false);

  const addEvent = useCallback((e: Omit<DemoEvent, "id">) => {
    setEvents((list) => [{ ...e, id: Date.now() + Math.random() }, ...list].slice(0, 8));
  }, []);

  async function sendTrot() {
    setBusy(true);
    try {
      await sendTrotSong();
      addEvent({ text: "🎵 Jiwon sent Mom a trot song", to: "grandma" });
    } catch (e) {
      addEvent({ text: `⚠️ ${(e as Error).message}`, to: "grandma" });
    }
    setBusy(false);
  }

  async function skipTo(level: "yellow" | "red") {
    setBusy(true);
    const client = demoClient("grandma");
    const { data: session } = await client.auth.getSession();
    const { data: p } = await client.from("profiles").select("*").eq("id", session.session?.user.id).single<Profile>();
    if (p) {
      const { yellowAt, redAt } = deadlines(p);
      const minutes = Math.max(1, Math.ceil(((level === "yellow" ? yellowAt : redAt) - Date.now()) / 60_000));
      const { error } = await client.rpc("demo_skip_time", { p_minutes: minutes });
      if (error) {
        addEvent({ text: `⚠️ Time skip failed: ${error.message}`, to: "daughter" });
      } else {
        await client.rpc("evaluate_check_ins");
        addEvent({ text: `⏩ Time skipped ${Math.round(minutes / 60)}h, no check-in`, to: "daughter" });
      }
    }
    setBusy(false);
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-amber-50 via-rose-50 to-sky-100">
      <header className="mx-auto max-w-7xl px-6 pt-8 pb-6">
        <div className="flex items-start justify-between gap-6">
          <div className="flex items-center gap-5">
            <span className="flex h-24 w-24 shrink-0 items-center justify-center rounded-[2rem] bg-gradient-to-br from-rose-400 to-orange-400 text-6xl shadow-xl">
              🏡
            </span>
            <div>
              <h1 className="text-6xl font-black tracking-tight">
                Dolbom <span className="text-4xl font-bold text-rose-400">돌봄</span>
              </h1>
              <p className="mt-1 text-2xl font-semibold text-neutral-700">
                Nobody should be alone when something goes wrong.
              </p>
            </div>
          </div>
          <Link href="/login" className="shrink-0 rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-neutral-50">
            Open the full app →
          </Link>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <WhyCard
            icon="😔"
            title="The problem"
            text="Millions of seniors live alone. When they fall or get sick, days can pass before anyone notices."
            tone="from-slate-100 to-slate-200"
          />
          <WhyCard
            icon="💌"
            title="The idea"
            text="One big “I'm OK” button a day, or simply watching a trot song sent by family, tells loved ones she's fine."
            tone="from-rose-100 to-orange-100"
          />
          <WhyCard
            icon="🚦"
            title="The safety net"
            text="No signal? The light turns yellow and family is alerted, then red and nearby volunteer neighbors are called."
            tone="from-green-100 to-emerald-100"
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-sm">
          <span className="font-bold text-neutral-500">Built with Supabase:</span>
          {["🔐 Auth", "🐘 Postgres + RLS", "⚡ Realtime", "📍 PostGIS", "⏱️ pg_cron", "📨 Edge Functions"].map((b) => (
            <span key={b} className="rounded-full bg-white px-3 py-1 font-semibold shadow-sm">
              {b}
            </span>
          ))}
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl grid-cols-1 items-start gap-6 px-6 pb-10 xl:grid-cols-[1fr_260px_1fr]">
        <section className="flex flex-col gap-4">
          <Persona
            art={<GrandmaArt className="h-28 w-36 shrink-0" />}
            tag="👈 Grandma's phone"
            name="Grandma Kim, 82"
            line="Lives alone in Seoul. One tap a day tells her family she's OK."
            tone="bg-amber-100 text-amber-900"
          />
          <PhoneFrame accent="shadow-amber-300/50">
            <GrandmaPhone onEvent={addEvent} />
          </PhoneFrame>
        </section>

        <LiveWire events={events} />

        <section className="flex flex-col gap-4">
          <Persona
            art={<DaughterArt className="h-28 w-36 shrink-0" />}
            tag="Jiwon's phone 👉"
            name="Jiwon, 45 · her daughter"
            line="Works in Busan, 325 km away. Sees at a glance that Mom is OK."
            tone="bg-sky-100 text-sky-900"
          />
          <PhoneFrame accent="shadow-sky-300/50">
            <DaughterPhone onEvent={addEvent} />
          </PhoneFrame>
        </section>
      </div>

      <footer className="sticky bottom-0 z-40 flex flex-wrap items-center justify-center gap-3 border-t border-neutral-200 bg-white/90 px-6 py-3 backdrop-blur">
        <span className="text-sm font-semibold text-neutral-500">Presenter controls:</span>
        <button
          disabled={busy}
          onClick={sendTrot}
          className="rounded-full bg-gradient-to-r from-fuchsia-500 to-orange-400 px-5 py-2.5 text-base font-extrabold text-white shadow-lg disabled:opacity-50"
        >
          🎵 Jiwon sends Mom a trot song
        </button>
        <button disabled={busy} onClick={() => skipTo("yellow")} className="rounded-full bg-yellow-400 px-4 py-2 text-sm font-bold disabled:opacity-50">
          ⏩ Skip a day with no check-in
        </button>
        <button disabled={busy} onClick={() => skipTo("red")} className="rounded-full bg-red-500 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
          ⏩⏩ Skip to no response
        </button>
        <span className="text-sm text-neutral-500">Grandma taps the alert, watches, and Jiwon gets an automatic OK.</span>
      </footer>
    </main>
  );
}

function WhyCard({ icon, title, text, tone }: { icon: string; title: string; text: string; tone: string }) {
  return (
    <div className={`flex items-start gap-4 rounded-3xl bg-gradient-to-br ${tone} p-5 shadow-sm`}>
      <span className="text-5xl">{icon}</span>
      <div>
        <p className="text-xl font-black">{title}</p>
        <p className="mt-1 text-base leading-snug text-neutral-700">{text}</p>
      </div>
    </div>
  );
}

function Persona({ art, tag, name, line, tone }: { art: React.ReactNode; tag: string; name: string; line: string; tone: string }) {
  return (
    <div className="mx-auto flex w-full max-w-[420px] items-center gap-4 rounded-3xl bg-white/80 p-3 shadow-sm">
      {art}
      <div>
        <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${tone}`}>{tag}</span>
        <p className="mt-1.5 text-lg font-extrabold">{name}</p>
        <p className="text-sm text-neutral-600">{line}</p>
      </div>
    </div>
  );
}

function LiveWire({ events }: { events: DemoEvent[] }) {
  return (
    <aside className="flex flex-col items-center gap-4 xl:pt-40">
      <div className="flex items-center gap-2 text-4xl">
        <span>👵</span>
        <span className="relative flex h-2 w-24 overflow-hidden rounded-full bg-rose-200">
          <span key={events[0]?.id} className={`absolute h-2 w-6 rounded-full bg-rose-500 ${events[0] ? (events[0].to === "daughter" ? "animate-[wire-right_1s_ease-out]" : "animate-[wire-left_1s_ease-out]") : ""}`} />
        </span>
        <span>👩</span>
      </div>
      <div className="w-full rounded-3xl bg-white/90 p-4 shadow-sm">
        <p className="flex items-center gap-2 text-sm font-extrabold">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-green-500" />
          Live via Supabase Realtime
        </p>
        <ul className="mt-3 flex flex-col gap-2">
          {events.length === 0 && <li className="text-sm text-neutral-500">Tap something on either phone...</li>}
          {events.map((e, i) => (
            <li key={e.id} className={`rounded-2xl px-3 py-2 text-sm ${i === 0 ? "animate-[pop_0.4s_ease-out] bg-rose-50 font-semibold" : "text-neutral-600"}`}>
              <span className="mr-1 text-xs text-neutral-400">{e.to === "daughter" ? "→ 👩" : "← 👵"}</span>
              {e.text}
            </li>
          ))}
        </ul>
      </div>
      <div className="w-full rounded-3xl bg-white/70 p-4 text-xs text-neutral-600">
        <p className="mb-1 font-extrabold text-neutral-800">If Grandma goes quiet</p>
        <p>🟢 Checked in today</p>
        <p>🟡 Missed check-in → Jiwon is alerted</p>
        <p>🔴 Still silent → nearby volunteers are alerted (PostGIS)</p>
        <p className="mt-1">⏱️ pg_cron checks every 20 seconds</p>
      </div>
    </aside>
  );
}
