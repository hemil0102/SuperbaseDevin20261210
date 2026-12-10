import type { Profile } from "./types";

export function deadlines(p: Pick<Profile, "last_check_in_at" | "checkin_interval_minutes" | "escalation_minutes">) {
  const last = new Date(p.last_check_in_at).getTime();
  const yellowAt = last + p.checkin_interval_minutes * 60_000;
  const redAt = yellowAt + p.escalation_minutes * 60_000;
  return { last, yellowAt, redAt };
}

export function formatDuration(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

export function timeAgo(iso: string, now: number) {
  return `${formatDuration(now - new Date(iso).getTime())} ago`;
}
