import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { store } from "./config";
import { SOCIAL_PLATFORMS, validSocialUrl, type SocialLinks } from "./social-links";
import { supabaseConfigured, supabaseEnv } from "./supabase/env";

export const STORE_SOCIAL_TAG = "store-social";
const loadSocial = unstable_cache(async () => {
  const { url, anonKey } = supabaseEnv();
  const db = createSupabaseClient(url, anonKey, { auth: { persistSession: false } });
  const { data, error } = await db.from("settings").select("value").eq("key", "store.social").maybeSingle();
  if (error) throw new Error("Couldn't load social links.");
  return data?.value ?? null;
}, ["store-social"], { tags: [STORE_SOCIAL_TAG], revalidate: 300 });

export const getStoreSocial = cache(async (): Promise<SocialLinks> => {
  let value: Record<string, unknown> = store.social;
  if (supabaseConfigured) {
    try {
      const saved = await loadSocial();
      if (saved && typeof saved === "object") value = saved;
    } catch { /* Keep environment defaults available during outages. */ }
  }
  return Object.fromEntries(SOCIAL_PLATFORMS.map(({ key }) => {
    const url = typeof value[key] === "string" ? value[key].trim() : "";
    return [key, validSocialUrl(url, key) ? url : ""];
  })) as SocialLinks;
});
