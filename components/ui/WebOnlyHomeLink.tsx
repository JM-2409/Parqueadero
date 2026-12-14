"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Capacitor } from "@capacitor/core";
import Link from "next/link";

export function WebOnlyHomeLink({
  children,
  className,
}: {
  children: ReactNode;
  className: string;
}) {
  const [isNative, setIsNative] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsNative(Capacitor.isNativePlatform());
  }, []);

  if (isNative) return null;

  return (
    <Link href="/" className={className}>
      {children}
    </Link>
  );
}
