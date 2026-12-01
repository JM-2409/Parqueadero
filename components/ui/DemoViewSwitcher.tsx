"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

const views = [
  { label: "Vista Operario", path: "/employee" },
  { label: "Vista Administrador", path: "/admin" },
  { label: "Vista Dueño", path: "/demo-owner" },
];

export function DemoViewSwitcher({
  expiresAt,
}: {
  expiresAt?: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [active, setActive] = useState(true);

  useEffect(() => {
    if (!expiresAt) return;

    const checkExpiry = () => {
      if (new Date(expiresAt).getTime() <= Date.now()) {
        setActive(false);
        router.replace("/employee");
      }
    };

    checkExpiry();
    const intervalId = window.setInterval(checkExpiry, 30_000);
    return () => window.clearInterval(intervalId);
  }, [expiresAt, router]);

  if (!active) return null;

  return (
    <label className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
      <span>Modo demo</span>
      <select
        aria-label="Cambiar vista de demostración"
        value={views.some((view) => view.path === pathname) ? pathname : "/employee"}
        onChange={(event) => router.replace(event.target.value)}
        className="max-w-48 rounded-lg border border-amber-200 bg-white px-2 py-1 text-slate-800"
      >
        {views.map((view) => (
          <option key={view.path} value={view.path}>
            {view.label}
          </option>
        ))}
      </select>
    </label>
  );
}
