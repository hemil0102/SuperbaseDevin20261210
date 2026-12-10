import type { Light } from "@/lib/types";

const COLORS: Record<Light, string> = {
  green: "bg-green-500 shadow-[0_0_24px_rgba(34,197,94,0.8)]",
  yellow: "bg-yellow-400 shadow-[0_0_24px_rgba(250,204,21,0.8)]",
  red: "bg-red-500 shadow-[0_0_24px_rgba(239,68,68,0.8)] animate-pulse",
};

export function TrafficLight({ status, size = "md" }: { status: Light; size?: "sm" | "md" | "lg" }) {
  const dim = { sm: "h-4 w-4", md: "h-8 w-8", lg: "h-14 w-14" }[size];
  const pad = { sm: "gap-1 p-1.5", md: "gap-2 p-2.5", lg: "gap-3 p-4" }[size];
  return (
    <div
      className={`inline-flex flex-col rounded-2xl bg-neutral-900 ${pad}`}
      role="img"
      aria-label={`Status: ${status}`}
    >
      {(["red", "yellow", "green"] as Light[]).map((c) => (
        <span key={c} className={`${dim} rounded-full ${c === status ? COLORS[c] : "bg-neutral-700"}`} />
      ))}
    </div>
  );
}

export const STATUS_TEXT: Record<Light, string> = {
  green: "All good",
  yellow: "Missed check-in",
  red: "No response - needs a visit",
};
