import { Capacitor } from "@capacitor/core";
import {
  CapacitorThermalPrinter,
  type BluetoothDevice,
} from "capacitor-thermal-printer";

export type NativePrintMode = "bluetooth" | "rawbt";

const PRINT_MODE_KEY = "nexopark:print-mode";
const PRINTER_ADDRESS_KEY = "nexopark:printer-address";

export function getNativePrintMode(): NativePrintMode {
  if (typeof localStorage === "undefined") return "rawbt";
  try {
    return localStorage.getItem(PRINT_MODE_KEY) === "bluetooth"
      ? "bluetooth"
      : "rawbt";
  } catch (error: unknown) {
    console.error("No se pudo leer el modo de impresión guardado:", error);
    return "rawbt";
  }
}

export function setNativePrintMode(mode: NativePrintMode): void {
  try {
    localStorage.setItem(PRINT_MODE_KEY, mode);
  } catch (error: unknown) {
    console.error("No se pudo guardar el modo de impresión:", error);
    throw error;
  }
}

export function getSavedPrinterAddress(): string {
  if (typeof localStorage === "undefined") return "";
  try {
    return localStorage.getItem(PRINTER_ADDRESS_KEY) || "";
  } catch (error: unknown) {
    console.error("No se pudo leer la dirección guardada de la impresora:", error);
    return "";
  }
}

export function savePrinterAddress(address: string): void {
  try {
    localStorage.setItem(PRINTER_ADDRESS_KEY, address);
  } catch (error: unknown) {
    console.error("No se pudo guardar la dirección de la impresora:", error);
    throw error;
  }
}

export function isNativePlatform(): boolean {
  return Capacitor.isNativePlatform();
}

export async function scanThermalPrinters(
  onDevices: (devices: BluetoothDevice[]) => void,
  onFinished: () => void,
): Promise<() => void> {
  const devicesListener = await CapacitorThermalPrinter.addListener(
    "discoverDevices",
    ({ devices }) => onDevices(devices),
  );
  const finishListener = await CapacitorThermalPrinter.addListener(
    "discoveryFinish",
    onFinished,
  );

  try {
    await CapacitorThermalPrinter.startScan();
  } catch (error: unknown) {
    await devicesListener.remove();
    await finishListener.remove();
    throw error;
  }

  return () => {
    void CapacitorThermalPrinter.stopScan();
    void devicesListener.remove();
    void finishListener.remove();
  };
}

export async function connectThermalPrinter(
  address: string,
): Promise<BluetoothDevice> {
  const connected = await CapacitorThermalPrinter.connect({ address });
  if (!connected) {
    throw new Error("No fue posible conectar con la impresora seleccionada.");
  }
  return connected;
}

export async function printEscPosOverBluetooth(escPos: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    throw new Error("La impresión Bluetooth directa solo está disponible en Android.");
  }

  const address = getSavedPrinterAddress();
  if (!address) {
    throw new Error("Configura la dirección de la impresora Bluetooth.");
  }

  await connectThermalPrinter(address);
  await CapacitorThermalPrinter.begin()
    .raw(new TextEncoder().encode(escPos))
    .write();
}
