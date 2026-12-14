"use client";

import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { RefreshCw, WifiOff } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";

export function NativeAppGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isOnline = useOnlineStatus();
  const [isNative, setIsNative] = useState(false);

  useEffect(() => {
    const nativePlatform = Capacitor.isNativePlatform();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsNative(nativePlatform);
    document.documentElement.classList.toggle("native-android", nativePlatform);
    document.documentElement.toggleAttribute("data-native-app", nativePlatform);

    return () => {
      document.documentElement.classList.remove("native-android");
      document.documentElement.removeAttribute("data-native-app");
    };
  }, []);

  useEffect(() => {
    if (!isNative || pathname !== "/" || !isOnline) return;

    let active = true;
    void (async () => {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!active) return;

      if (!session) {
        router.replace("/login");
        return;
      }

      const { data: profile, error } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", session.user.id)
        .single();
      if (error) throw error;
      if (!active) return;

      const routeByRole: Record<string, string> = {
        admin: "/admin",
        employee: "/employee",
        superadmin: "/superadmin",
      };
      router.replace(routeByRole[profile.role] || "/login");
    })().catch((error: unknown) => {
      console.error("No se pudo redirigir el inicio nativo:", error);
    });

    return () => {
      active = false;
    };
  }, [isNative, isOnline, pathname, router]);

  if (isNative && !isOnline) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-slate-950 px-5 text-center text-white">
        <section className="w-full max-w-sm rounded-3xl border border-white/10 bg-white/5 p-8 shadow-2xl">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-500/20 text-indigo-300">
            <WifiOff size={32} />
          </div>
          <p className="mb-2 text-sm font-bold uppercase tracking-[0.2em] text-indigo-300">
            NexoPark
          </p>
          <h1 className="text-2xl font-black">Sin conexión</h1>
          <p className="mt-3 text-sm text-slate-300">
            Conéctate a internet para continuar usando el sistema.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-5 py-3 font-bold text-white"
          >
            <RefreshCw size={18} />
            Reintentar
          </button>
        </section>
      </main>
    );
  }

  return children;
}
