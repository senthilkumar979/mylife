"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const hashRoutes: Record<string, string> = {
  today: "/today",
  routines: "/routines",
  tasks: "/tasks",
  inbox: "/inbox"
};

export default function HomePage() {
  const router = useRouter();
  useEffect(() => {
    const hash = window.location.hash.replace("#", "");
    router.replace(hashRoutes[hash] ?? "/today");
  }, [router]);
  return <main className="main-content"><div className="panel panel-pad">Opening MyLife…</div></main>;
}
