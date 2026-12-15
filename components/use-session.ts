"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export type SessionUser = {
  id: string;
  email: string;
  displayName: string;
  role: "STUDENT" | "ADMIN";
  pack: {
    active: boolean;
    status: string | null;
    expiresAt: string | null;
  };
};

let cachedUser: SessionUser | null | undefined = undefined;
let lastFetchedAt = 0;

export function clearSessionCache() {
  cachedUser = undefined;
  lastFetchedAt = 0;
}

export function primeSessionCache(user: SessionUser | null) {
  cachedUser = user;
  lastFetchedAt = Date.now();
}

export function useSession() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(() => (cachedUser !== undefined ? cachedUser : null));
  const [loaded, setLoaded] = useState(() => cachedUser !== undefined);

  useEffect(() => {
    const fresh = cachedUser !== undefined && Date.now() - lastFetchedAt < 30_000;
    if (fresh) return;

    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8_000);
    fetch("/api/auth/session", { cache: "no-store", signal: controller.signal })
      .then((response) => response.json())
      .then((data: { user: SessionUser | null }) => {
        cachedUser = data.user;
        lastFetchedAt = Date.now();
        if (!cancelled) {
          setUser(data.user);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled) setLoaded(true);
      })
      .finally(() => {
        window.clearTimeout(timer);
      });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  const signOut = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    clearSessionCache();
    setUser(null);
    router.push("/login");
  }, [router]);

  return { user, loaded, signOut };
}
