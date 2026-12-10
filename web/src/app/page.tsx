import Link from "next/link";
import { Header } from "@/components/Header";
import { TrafficLight } from "@/components/TrafficLight";

const STEPS = [
  {
    light: "green" as const,
    title: "One tap a day",
    body: "The senior presses a single big \"I'm OK\" button. The light stays green.",
  },
  {
    light: "yellow" as const,
    title: "Missed check-in",
    body: "No tap within the check-in window? The light turns yellow and family is alerted instantly.",
  },
  {
    light: "red" as const,
    title: "Neighbors step in",
    body: "Still silent? It turns red and volunteer neighbors nearby are asked to knock on the door.",
  },
];

export default function Home() {
  return (
    <>
      <Header />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-16 px-6 py-16">
        <section className="flex flex-col items-center gap-6 text-center">
          <h1 className="max-w-3xl text-5xl font-bold tracking-tight">
            No one living alone should go unnoticed.
          </h1>
          <p className="max-w-2xl text-lg text-neutral-600">
            CheckIn Light turns a daily one-tap check-in into a safety net. When a senior goes silent, their family
            and nearby neighbors know within minutes, not weeks.
          </p>
          <div className="flex gap-3">
            <Link href="/login?mode=signup" className="rounded-xl bg-neutral-900 px-6 py-3 font-semibold text-white">
              Get started
            </Link>
            <Link href="/login" className="rounded-xl border border-neutral-300 bg-white px-6 py-3 font-semibold">
              Sign in
            </Link>
          </div>
        </section>
        <section className="grid gap-6 md:grid-cols-3">
          {STEPS.map((s) => (
            <div key={s.title} className="flex gap-4 rounded-2xl border border-neutral-200 bg-white p-6">
              <TrafficLight status={s.light} size="sm" />
              <div>
                <h2 className="font-semibold">{s.title}</h2>
                <p className="mt-1 text-sm text-neutral-600">{s.body}</p>
              </div>
            </div>
          ))}
        </section>
      </main>
    </>
  );
}
