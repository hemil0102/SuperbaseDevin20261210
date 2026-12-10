"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import type { Profile } from "./types";

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, intervalMs);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [intervalMs]);
  return now;
}

/** Loads the signed-in user's profile and redirects if they are on the wrong page. */
export function useProfile(expectedRole?: Profile["role"]) {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(async ({ data }) => {
      if (cancelled) return;
      if (!data.session) {
        router.replace("/login");
        return;
      }
      setSession(data.session);
      const { data: p } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", data.session.user.id)
        .single<Profile>();
      if (cancelled) return;
      if (p && expectedRole && p.role !== expectedRole) {
        router.replace(`/${p.role}`);
        return;
      }
      setProfile(p);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [router, expectedRole]);

  return { session, profile, setProfile, loading };
}
