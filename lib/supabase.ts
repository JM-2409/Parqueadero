import { createClient } from "@supabase/supabase-js";
import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";

let supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
if (supabaseUrl === "undefined" || supabaseUrl === "null") supabaseUrl = "";

let supabaseAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim();
if (supabaseAnonKey === "undefined" || supabaseAnonKey === "null") supabaseAnonKey = "";

// Ensure URL has protocol
if (supabaseUrl && !supabaseUrl.startsWith('http')) {
  supabaseUrl = `https://${supabaseUrl}`;
}

export const isSupabaseConfigured =
  supabaseUrl.length > 0 &&
  supabaseUrl !== "https://placeholder.supabase.co" &&
  supabaseAnonKey.length > 0 &&
  supabaseAnonKey !== "placeholder_key";

const nativeAuthStorage = Capacitor.isNativePlatform()
  ? {
      getItem: async (key: string) => {
        const { value } = await Preferences.get({ key });
        return value;
      },
      setItem: async (key: string, value: string) => {
        await Preferences.set({ key, value });
      },
      removeItem: async (key: string) => {
        await Preferences.remove({ key });
      },
    }
  : undefined;

const resolvedSupabaseUrl = supabaseUrl || "https://placeholder.supabase.co";
const resolvedSupabaseAnonKey = supabaseAnonKey || "placeholder_key";

export const supabase = nativeAuthStorage
  ? createClient(resolvedSupabaseUrl, resolvedSupabaseAnonKey, {
      auth: {
        storage: nativeAuthStorage,
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : createClient(resolvedSupabaseUrl, resolvedSupabaseAnonKey);
