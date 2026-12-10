"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Header } from "@/components/Header";
import { supabase } from "@/lib/supabase";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [mode, setMode] = useState<"signin" | "signup">(params.get("mode") === "signup" ? "signup" : "signin");
  const [role, setRole] = useState<"senior" | "guardian">("senior");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function goToHome(userId: string) {
    const { data } = await supabase.from("profiles").select("role").eq("id", userId).single();
    router.replace(`/${data?.role ?? "guardian"}`);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result =
      mode === "signup"
        ? await supabase.auth.signUp({ email, password, options: { data: { role, full_name: fullName } } })
        : await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (result.error) return setError(result.error.message);
    if (!result.data.session) return setError("Check your inbox to confirm your email, then sign in.");
    await goToHome(result.data.session.user.id);
  }

  return (
    <form onSubmit={onSubmit} className="flex w-full max-w-md flex-col gap-4 rounded-2xl border border-neutral-200 bg-white p-8">
      <h1 className="text-2xl font-bold">{mode === "signup" ? "Create an account" : "Welcome back"}</h1>

      {mode === "signup" && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {(["senior", "guardian"] as const).map((r) => (
              <button
                type="button"
                key={r}
                onClick={() => setRole(r)}
                className={`rounded-xl border p-3 text-left ${role === r ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300"}`}
              >
                <div className="font-semibold">{r === "senior" ? "I live alone" : "I look out for someone"}</div>
                <div className={`text-xs ${role === r ? "text-neutral-300" : "text-neutral-500"}`}>
                  {r === "senior" ? "Senior" : "Family or neighbor"}
                </div>
              </button>
            ))}
          </div>
          <input
            required
            placeholder="Full name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="rounded-lg border border-neutral-300 px-3 py-2"
          />
        </>
      )}
      <input
        required
        type="email"
        placeholder="Email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="rounded-lg border border-neutral-300 px-3 py-2"
      />
      <input
        required
        type="password"
        minLength={6}
        placeholder="Password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="rounded-lg border border-neutral-300 px-3 py-2"
      />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button disabled={busy} className="rounded-xl bg-neutral-900 py-3 font-semibold text-white disabled:opacity-50">
        {busy ? "Please wait..." : mode === "signup" ? "Sign up" : "Sign in"}
      </button>
      <button
        type="button"
        className="text-sm text-neutral-600 underline"
        onClick={() => setMode(mode === "signup" ? "signin" : "signup")}
      >
        {mode === "signup" ? "Already have an account? Sign in" : "New here? Create an account"}
      </button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <>
      <Header />
      <main className="flex flex-1 items-center justify-center p-6">
        <Suspense>
          <LoginForm />
        </Suspense>
      </main>
    </>
  );
}
