"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, RefreshCw, ShieldCheck } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { DemoViewSwitcher } from "@/components/ui/DemoViewSwitcher";

type DemoParkingLot = {
  id: string;
  name: string;
  capacity: number;
  allowed_vehicles: string[] | null;
  is_demo: boolean;
};

type DemoProfile = {
  role: string;
  parking_lot_id: string | null;
  test_mode_enabled: boolean;
  test_mode_expires_at: string | null;
  parking_lots: DemoParkingLot | null;
};

type DemoProfileResult = Omit<DemoProfile, "parking_lots"> & {
  parking_lots: DemoParkingLot | DemoParkingLot[] | null;
};

type SessionSummary = {
  id: string;
  entry_time: string;
  exit_time: string | null;
  status: string;
  fee: number | null;
  total_charged: number | null;
};

export default function DemoOwnerPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<DemoProfile | null>(null);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [openSessionCount, setOpenSessionCount] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const loadDemoData = useCallback(async () => {
    setLoading(true);
    setError("");

    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    if (!session) {
      router.replace("/login");
      return;
    }

    const { data, error: profileError } = await supabase
      .from("profiles")
      .select(
        "role, parking_lot_id, test_mode_enabled, test_mode_expires_at, parking_lots(id, name, capacity, allowed_vehicles, is_demo)",
      )
      .eq("id", session.user.id)
      .single();
    if (profileError) throw profileError;

    const profileResult = data as DemoProfileResult;
    const joinedParkingLot = Array.isArray(profileResult.parking_lots)
      ? profileResult.parking_lots[0] || null
      : profileResult.parking_lots;
    const demoProfile: DemoProfile = {
      ...profileResult,
      parking_lots: joinedParkingLot,
    };
    const enabled =
      demoProfile.role === "employee" &&
      demoProfile.test_mode_enabled &&
      demoProfile.parking_lots?.is_demo === true &&
      (!demoProfile.test_mode_expires_at ||
        new Date(demoProfile.test_mode_expires_at).getTime() > Date.now());

    if (!enabled || !demoProfile.parking_lot_id) {
      router.replace("/employee");
      return;
    }

    const [
      { data: sessionRows, error: sessionsError },
      { count, error: countError },
    ] = await Promise.all([
      supabase
        .from("parking_sessions")
        .select("id, entry_time, exit_time, status, fee, total_charged")
        .eq("parking_lot_id", demoProfile.parking_lot_id)
        .order("entry_time", { ascending: false })
        .limit(10),
      supabase
        .from("parking_sessions")
        .select("id", { count: "exact", head: true })
        .eq("parking_lot_id", demoProfile.parking_lot_id)
        .is("exit_time", null),
    ]);
    if (sessionsError) throw sessionsError;
    if (countError) throw countError;

    setProfile(demoProfile);
    setSessions((sessionRows || []) as SessionSummary[]);
    setOpenSessionCount(count || 0);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadDemoData().catch((loadError: unknown) => {
      console.error("Error cargando el resumen del parqueadero demo:", loadError);
      setError("No se pudo cargar el resumen de demostración.");
      setLoading(false);
    });
  }, [loadDemoData]);

  const handleLogout = async () => {
    const { error: logoutError } = await supabase.auth.signOut();
    if (logoutError) {
      console.error("Error cerrando sesión de demostración:", logoutError);
      setError("No se pudo cerrar la sesión.");
      return;
    }
    router.replace("/login");
  };

  const revenue = sessions.reduce(
    (total, row) => total + Number(row.total_charged ?? row.fee ?? 0),
    0,
  );
  const currency = new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  });

  return (
    <main className="min-h-dvh bg-slate-100 px-4 py-8 text-slate-900">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <ShieldCheck className="text-indigo-700" size={30} />
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                Vista Dueño · Demostración
              </p>
              <h1 className="text-xl font-black">
                {profile?.parking_lots?.name || "NexoPark"}
              </h1>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {profile?.test_mode_enabled && (
              <DemoViewSwitcher expiresAt={profile.test_mode_expires_at} />
            )}
            <button
              type="button"
              onClick={() => void loadDemoData().catch((loadError: unknown) => {
                console.error("Error actualizando resumen demo:", loadError);
                setError("No se pudo actualizar el resumen.");
                setLoading(false);
              })}
              className="rounded-xl border border-slate-200 p-2 text-slate-700"
              aria-label="Actualizar resumen"
            >
              <RefreshCw size={18} />
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white"
            >
              <LogOut size={16} />
              Salir
            </button>
          </div>
        </header>

        {error && (
          <p role="alert" className="rounded-2xl bg-red-50 p-4 text-red-700">
            {error}
          </p>
        )}

        {loading ? (
          <div className="rounded-3xl bg-white p-10 text-center">Cargando resumen…</div>
        ) : (
          <>
            <section className="grid gap-4 sm:grid-cols-3">
              <article className="rounded-3xl bg-white p-6 shadow-sm">
                <p className="text-sm text-slate-500">Cupos configurados</p>
                <p className="mt-2 text-3xl font-black">
                  {profile?.parking_lots?.capacity ?? 0}
                </p>
              </article>
              <article className="rounded-3xl bg-white p-6 shadow-sm">
                <p className="text-sm text-slate-500">Vehículos en el registro reciente</p>
                <p className="mt-2 text-3xl font-black">{openSessionCount}</p>
              </article>
              <article className="rounded-3xl bg-white p-6 shadow-sm">
                <p className="text-sm text-slate-500">Recaudo de los últimos registros</p>
                <p className="mt-2 text-3xl font-black">{currency.format(revenue)}</p>
              </article>
            </section>

            <section className="rounded-3xl bg-white p-6 shadow-sm">
              <h2 className="mb-4 text-lg font-black">Actividad reciente</h2>
              {sessions.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Aún no hay registros en esta demostración.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead className="text-xs uppercase text-slate-500">
                      <tr>
                        <th className="pb-3">Ingreso</th>
                        <th className="pb-3">Estado</th>
                        <th className="pb-3 text-right">Cobro</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sessions.map((row) => (
                        <tr key={row.id} className="border-t border-slate-100">
                          <td className="py-3">
                            {new Date(row.entry_time).toLocaleString("es-CO")}
                          </td>
                          <td className="py-3">{row.exit_time ? "Cerrado" : "Abierto"}</td>
                          <td className="py-3 text-right">
                            {currency.format(Number(row.total_charged ?? row.fee ?? 0))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
