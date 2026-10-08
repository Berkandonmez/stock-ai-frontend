import { useEffect, useState } from "react";
import { API_BASE_URL } from "../config";
import { readPreference, writePreference } from "../preferences/storage";
const listeners = new Set<() => void>();

export async function saveDisplayName(userId: number, name: string) {
  if (!Number.isSafeInteger(userId) || userId <= 0) throw new Error("Geçerli bir hesap gerekli.");
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 60) throw new Error("İsim 2–60 karakter olmalı.");
  await writePreference(`stock_ai_profile_${userId}`, JSON.stringify({ baseUrl: API_BASE_URL, name: trimmed }));
  listeners.forEach(listener => listener());
}
export function useProfile(userId?: number) {
  const [profile, setProfile] = useState<{ userId?: number; name: string }>({ name: "" });
  useEffect(() => {
    let active = true;
    let request = 0;
    if (!userId) return;
    const reload = () => { const current = ++request; void readPreference(`stock_ai_profile_${userId}`).then((value) => {
      let name = "";
      try {
        const stored = value ? JSON.parse(value) : null;
        if (stored?.baseUrl === API_BASE_URL && typeof stored.name === "string") name = stored.name.slice(0, 60);
      } catch {}
      if (active && current === request) setProfile({ userId, name });
    }).catch(() => { if (active && current === request) setProfile({ userId, name: "" }); }); };
    reload();
    listeners.add(reload);
    return () => { active = false; listeners.delete(reload); };
  }, [userId]);
  async function updateName(name: string) {
    if (!userId) throw new Error("İsim kaydetmek için giriş yapmalısın.");
    await saveDisplayName(userId, name);
    setProfile({ userId, name: name.trim() });
  }
  return { name: profile.userId === userId ? profile.name : "", updateName };
}
