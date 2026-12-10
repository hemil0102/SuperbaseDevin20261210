"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export function Header({ name, role }: { name?: string; role?: string }) {
  const router = useRouter();
  return (
    <header className="flex items-center justify-between border-b border-neutral-200 bg-white px-6 py-4">
      <Link href="/" className="flex items-center gap-2 text-lg font-bold">
        <span className="flex gap-0.5">
          <span className="h-3 w-3 rounded-full bg-red-500" />
          <span className="h-3 w-3 rounded-full bg-yellow-400" />
          <span className="h-3 w-3 rounded-full bg-green-500" />
        </span>
        CheckIn Light
      </Link>
      {name !== undefined && (
        <div className="flex items-center gap-4 text-sm">
          <span className="text-neutral-600">
            {name || "Unnamed"} <span className="rounded bg-neutral-100 px-2 py-0.5 capitalize">{role}</span>
          </span>
          <button
            className="rounded-lg border border-neutral-300 px-3 py-1.5 hover:bg-neutral-100"
            onClick={async () => {
              await supabase.auth.signOut();
              router.replace("/login");
            }}
          >
            Sign out
          </button>
        </div>
      )}
    </header>
  );
}
