"use client";

import { useState, useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { Network } from "@capacitor/network";

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState<boolean>(true);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsOnline(navigator.onLine);

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    let removeNativeListener: (() => void) | undefined;

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    if (Capacitor.isNativePlatform()) {
      let active = true;
      void Network.getStatus()
        .then((status) => {
          if (active) setIsOnline(status.connected);
        })
        .catch((error: unknown) => {
          console.error("No se pudo consultar la conexión nativa:", error);
        });
      void Network.addListener("networkStatusChange", (status) => {
        setIsOnline(status.connected);
      })
        .then((listener) => {
          if (active) {
            removeNativeListener = () => void listener.remove();
          } else {
            void listener.remove();
          }
        })
        .catch((error: unknown) => {
          console.error("No se pudo escuchar el estado de red nativo:", error);
        });

      return () => {
        active = false;
        window.removeEventListener("online", handleOnline);
        window.removeEventListener("offline", handleOffline);
        removeNativeListener?.();
      };
    }

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  return isOnline;
}
