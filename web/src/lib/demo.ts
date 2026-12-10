import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Public demo accounts so the split-screen demo opens without a login screen.
const DEMO_PASSWORD = "CheckInDemo2026!";

export const DEMO_ACCOUNTS = {
  grandma: "grandma.kim@checkinlight.demo",
  daughter: "jiwon@checkinlight.demo",
} as const;

export type DemoRole = keyof typeof DEMO_ACCOUNTS;

const clients: Partial<Record<DemoRole, SupabaseClient>> = {};

/** One client per role, each with its own session storage, so both phones can be signed in at once. */
export function demoClient(role: DemoRole) {
  clients[role] ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { storageKey: `dolbom-demo-${role}` },
  });
  return clients[role];
}

export async function demoSignIn(role: DemoRole) {
  const client = demoClient(role);
  const { data } = await client.auth.getSession();
  if (data.session) return { client, userId: data.session.user.id };
  const { data: signedIn, error } = await client.auth.signInWithPassword({
    email: DEMO_ACCOUNTS[role],
    password: DEMO_PASSWORD,
  });
  if (error) throw error;
  return { client, userId: signedIn.user.id };
}

export type DemoEvent = { id: number; text: string; to: "grandma" | "daughter" };

export const SONGS = [
  { id: "0tuDgxKHEyg", label: "Lim Young-woong 🎤" },
  { id: "q3zDNBcdmVU", label: "7080 Classics 📻" },
  { id: "9wnyJ-NxMiA", label: "Party Trot 🎉" },
];

export const thumbnail = (videoId: string) => `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;

/** Jiwon sends Grandma a trot video as a chat message. */
export async function sendTrotSong(videoId = SONGS[Math.floor(Math.random() * SONGS.length)].id) {
  const { client, userId } = await demoSignIn("daughter");
  const { data: link, error: linkError } = await client
    .from("guardianships")
    .select("senior_id")
    .eq("guardian_id", userId)
    .limit(1)
    .single();
  if (linkError) throw linkError;
  const { error } = await client.from("messages").insert({
    senior_id: link.senior_id,
    sender_id: userId,
    body: "🎵 A trot song for you, Mom!",
    video_id: videoId,
  });
  if (error) throw error;
}
