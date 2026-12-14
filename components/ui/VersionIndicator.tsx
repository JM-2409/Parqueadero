"use client";

import { usePathname } from "next/navigation";

export function VersionIndicator() {
  const pathname = usePathname();

  // La landing y el login muestran su propia información de versión.
  if (pathname === "/" || pathname === "/login") {
    return null;
  }

  return (
    <div className="native-version-indicator text-xs text-slate-500 text-center py-4 bg-slate-50 border-t border-slate-100 mt-auto">
      <p>NexoPark v{process.env.NEXT_PUBLIC_APP_VERSION || "3.0.0"}</p>
    </div>
  );
}
