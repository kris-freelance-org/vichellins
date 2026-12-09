import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { supabaseConfigured, supabaseEnv } from "./supabase/env";

export const STORE_CONTACT_TAG = "store-contact";
const SETTINGS_KEY = "store.contact";

export type StoreContact = {
  whatsapp: string;
  phone: string;
  email: string;
};

export function fallbackStoreContact(): StoreContact {
  return {
    whatsapp: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "2340000000000",
    email: process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "hello@vichellinsnation.com",
    phone: process.env.NEXT_PUBLIC_PHONE_DISPLAY ?? "+234 000 000 0000",
  };
}

function normalize(value: unknown): StoreContact {
  const fallback = fallbackStoreContact();
  if (!value || typeof value !== "object") return fallback;
  const v = value as Record<string, unknown>;
  const str = (x: unknown) => (typeof x === "string" ? x.trim() : "");
  return {
    whatsapp: str(v.whatsapp) || fallback.whatsapp,
    phone: str(v.phone) || fallback.phone,
    email: str(v.email) || fallback.email,
  };
}

const loadStoreContact = unstable_cache(
  async (): Promise<StoreContact> => {
    const { url, anonKey } = supabaseEnv();
    const supabase = createSupabaseClient(url, anonKey, { auth: { persistSession: false } });
    const { data, error } = await supabase.from("settings").select("value").eq("key", SETTINGS_KEY).maybeSingle();
    if (error) throw new Error("Couldn't load store contact details.");
    return normalize(data?.value);
  },
  // Discard fallback values cached before public contact reads were permitted.
  ["store-contact-v2"],
  { tags: [STORE_CONTACT_TAG], revalidate: 300 },
);

export const getStoreContact = cache(async (): Promise<StoreContact> => {
  if (!supabaseConfigured) return fallbackStoreContact();
  try {
    return await loadStoreContact();
  } catch {
    return fallbackStoreContact();
  }
});
