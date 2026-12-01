"use client";

import { useEffect, useRef, useState } from "react";
import type { BluetoothDevice } from "capacitor-thermal-printer";
import {
  connectThermalPrinter,
  getNativePrintMode,
  getSavedPrinterAddress,
  isNativePlatform,
  savePrinterAddress,
  scanThermalPrinters,
  setNativePrintMode,
  type NativePrintMode,
} from "@/lib/native-print-settings";

export default function NativePrinterSettings() {
  const [native, setNative] = useState(false);
  const [mode, setMode] = useState<NativePrintMode>("rawbt");
  const [savedAddress, setSavedAddress] = useState("");
  const [devices, setDevices] = useState<BluetoothDevice[]>([]);
  const [scanning, setScanning] = useState(false);
  const [connectingAddress, setConnectingAddress] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const stopScanRef = useRef<(() => void) | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const isNative = isNativePlatform();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNative(isNative);
    setMode(isNative ? getNativePrintMode() : "rawbt");
    setSavedAddress(getSavedPrinterAddress());

    return () => {
      if (scanTimerRef.current !== null) {
        window.clearTimeout(scanTimerRef.current);
      }
      stopScanRef.current?.();
    };
  }, []);

  const selectMode = (nextMode: NativePrintMode) => {
    try {
      setNativePrintMode(nextMode);
      setMode(nextMode);
      setNotice("Preferencia de impresión guardada en este dispositivo.");
      setError("");
    } catch {
      setError("No se pudo guardar la preferencia en el dispositivo.");
    }
  };

  const searchPrinters = async () => {
    if (scanTimerRef.current !== null) {
      window.clearTimeout(scanTimerRef.current);
    }
    stopScanRef.current?.();
    stopScanRef.current = null;
    setError("");
    setNotice("");
    setDevices([]);
    setScanning(true);
    try {
      const stopScan = await scanThermalPrinters(
        (foundDevices) =>
          setDevices((current) => {
            const byAddress = new Map(
              current.map((device) => [device.address, device]),
            );
            for (const device of foundDevices) {
              byAddress.set(device.address, device);
            }
            return Array.from(byAddress.values());
          }),
        () => setScanning(false),
      );
      stopScanRef.current = stopScan;
      scanTimerRef.current = window.setTimeout(() => {
        stopScan();
        stopScanRef.current = null;
        scanTimerRef.current = null;
        setScanning(false);
      }, 12_000);
    } catch (scanError: unknown) {
      console.error("No se pudieron buscar impresoras Bluetooth:", scanError);
      setError("No fue posible buscar impresoras Bluetooth. Revisa los permisos.");
      setScanning(false);
    }
  };

  const connectPrinter = async (device: BluetoothDevice) => {
    setConnectingAddress(device.address);
    setError("");
    setNotice("");
    try {
      const connected = await connectThermalPrinter(device.address);
      savePrinterAddress(connected.address);
      setSavedAddress(connected.address);
      setNativePrintMode("bluetooth");
      setMode("bluetooth");
      setNotice(`Impresora vinculada: ${connected.name || connected.address}`);
    } catch (connectError: unknown) {
      console.error("No se pudo vincular la impresora Bluetooth:", connectError);
      setError("No se pudo vincular la impresora. Verifica que esté encendida y emparejada.");
    } finally {
      setConnectingAddress("");
    }
  };

  return (
    <section className="space-y-3 border-t border-slate-200 pt-5">
      <div>
        <p className="text-sm font-bold text-slate-900">Impresión en este dispositivo</p>
        <p className="text-xs text-slate-500">
          La selección se guarda localmente y no cambia la impresora de otros usuarios.
        </p>
      </div>
      <label className="block text-xs font-semibold text-slate-600">
        Método de impresión
        <select
          value={mode}
          onChange={(event) => selectMode(event.target.value as NativePrintMode)}
          className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
        >
          <option value="rawbt">RawBT (respaldo)</option>
          {native && <option value="bluetooth">Bluetooth directo</option>}
        </select>
      </label>

      {native && mode === "bluetooth" && (
        <div className="space-y-3 rounded-xl bg-slate-50 p-3">
          <p className="break-all text-xs text-slate-600">
            Impresora guardada: {savedAddress || "Ninguna"}
          </p>
          <button
            type="button"
            onClick={() => void searchPrinters()}
            disabled={scanning}
            className="rounded-lg bg-indigo-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
          >
            {scanning ? "Buscando..." : "Buscar impresoras"}
          </button>
          {devices.map((device) => (
            <div
              key={device.address}
              className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-2"
            >
              <span className="min-w-0 break-all text-xs text-slate-700">
                {device.name || "Impresora"} · {device.address}
              </span>
              <button
                type="button"
                disabled={Boolean(connectingAddress)}
                onClick={() => void connectPrinter(device)}
                className="shrink-0 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                {connectingAddress === device.address ? "Conectando..." : "Vincular"}
              </button>
            </div>
          ))}
        </div>
      )}
      {notice && <p role="status" className="text-xs text-emerald-700">{notice}</p>}
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    </section>
  );
}
