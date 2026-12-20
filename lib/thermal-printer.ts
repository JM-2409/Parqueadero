import { getNativePrintMode, isNativePlatform, printEscPosOverBluetooth } from "@/lib/native-print-settings";

export type PrinterMode = "rawbt" | "thermal_html" | "standard";
export type PrinterConnectionType =
  | "rawbt"
  | "bluetooth"
  | "usb"
  | "network"
  | "thermal_html"
  | "standard";
export type PaperWidth = "58mm" | "80mm";

export interface PrinterSettings {
  mode: PrinterMode;
  connectionType?: PrinterConnectionType;
  paperWidth: PaperWidth;
  model?: string;
  host?: string;
  port?: number;
  feedLines?: number;
  autoCut?: boolean;
  footerText?: string;
  showEmployee?: boolean;
  showCustomFields?: boolean;
}

export interface ParkingPrinter {
  id: string;
  parking_lot_id: string;
  name: string;
  connection_type: PrinterConnectionType;
  paper_width: PaperWidth;
  model?: string | null;
  host?: string | null;
  port?: number | null;
  feed_lines: number;
  auto_cut: boolean;
  footer_text?: string | null;
  show_employee: boolean;
  show_custom_fields: boolean;
  is_default: boolean;
  is_active: boolean;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export const CONNECTION_TYPE_LABELS: Record<
  PrinterConnectionType,
  { label: string; description: string }
> = {
  rawbt: {
    label: "Bluetooth / USB Android (RawBT)",
    description:
      "Impresión ESC/POS en Android con RawBT. Empareja y selecciona la impresora desde Android/RawBT; el navegador no puede detectar Bluetooth clásico.",
  },
  bluetooth: {
    label: "Bluetooth Directo (WebBluetooth)",
    description:
      "Conexión directa por Bluetooth BLE desde navegadores compatibles (Chrome/Edge).",
  },
  usb: {
    label: "USB Directo (WebUSB / OTG)",
    description:
      "Conexión directa al puerto USB desde el navegador hacia impresoras térmicas ESC/POS.",
  },
  network: {
    label: "Red / Wi-Fi / LAN (IP y Puerto)",
    description:
      "Envío ESC/POS por red local hacia puente de impresión o impresora Wi-Fi/Ethernet.",
  },
  thermal_html: {
    label: "Impresora Térmica del Sistema (PC / Mac)",
    description:
      "Usa el controlador instalado en Windows/Mac/Linux con formato de tirilla 58mm/80mm.",
  },
  standard: {
    label: "Impresión Estándar del Navegador",
    description: "Abre el diálogo tradicional de impresión del navegador.",
  },
};

export const DEFAULT_PRINTER_SETTINGS: PrinterSettings = {
  mode: "rawbt",
  connectionType: "rawbt",
  paperWidth: "58mm",
  model: "Goojprt PT-210 / Genérica 58mm",
  feedLines: 4,
  autoCut: false,
  footerText: "Conserve este recibo\nGracias por su visita",
  showEmployee: true,
  showCustomFields: true,
};

export interface ReceiptPrintData {
  receiptNumber?: string;
  parkingLotName: string;
  nit?: string;
  address?: string;
  phone?: string;
  plate: string;
  vehicleType: string;
  entryTime: string;
  exitTime?: string;
  durationMinutes?: number;
  fee?: number;
  totalCharged?: number;
  employeeName?: string;
  notes?: string;
  customFields?: Record<string, string>;
}

/**
 * Convierte un registro de la tabla `parking_printers` a `PrinterSettings`.
 */
export function printerRecordToSettings(
  printer?: Partial<ParkingPrinter> | null,
): PrinterSettings {
  if (!printer) return DEFAULT_PRINTER_SETTINGS;
  const conn = printer.connection_type || "rawbt";
  const mappedMode: PrinterMode =
    conn === "standard"
      ? "standard"
      : conn === "thermal_html"
        ? "thermal_html"
        : "rawbt";

  return resolvePrinterSettings({
    mode: mappedMode,
    connectionType: conn,
    paperWidth: printer.paper_width || "58mm",
    model: printer.model || undefined,
    host: printer.host || undefined,
    port: printer.port ?? undefined,
    feedLines: printer.feed_lines,
    autoCut: printer.auto_cut,
    footerText: printer.footer_text ?? undefined,
    showEmployee: printer.show_employee,
    showCustomFields: printer.show_custom_fields,
  });
}

/**
 * Combina la configuración de impresora del parqueadero con los valores por defecto.
 */
export function resolvePrinterSettings(
  settings?: Partial<PrinterSettings> | null,
): PrinterSettings {
  const feedLines =
    typeof settings?.feedLines === "number" &&
    Number.isFinite(settings.feedLines)
      ? Math.min(10, Math.max(1, Math.round(settings.feedLines)))
      : DEFAULT_PRINTER_SETTINGS.feedLines!;

  const mode: PrinterMode =
    settings?.mode === "rawbt" ||
    settings?.mode === "thermal_html" ||
    settings?.mode === "standard"
      ? settings.mode
      : DEFAULT_PRINTER_SETTINGS.mode;

  const connectionType: PrinterConnectionType =
    settings?.connectionType === "rawbt" ||
    settings?.connectionType === "bluetooth" ||
    settings?.connectionType === "usb" ||
    settings?.connectionType === "network" ||
    settings?.connectionType === "thermal_html" ||
    settings?.connectionType === "standard"
      ? settings.connectionType
      : mode;

  const paperWidth: PaperWidth =
    settings?.paperWidth === "80mm" || settings?.paperWidth === "58mm"
      ? settings.paperWidth
      : DEFAULT_PRINTER_SETTINGS.paperWidth;

  return {
    mode,
    connectionType,
    paperWidth,
    model: settings?.model?.trim() || DEFAULT_PRINTER_SETTINGS.model,
    host: settings?.host?.trim() || undefined,
    port:
      typeof settings?.port === "number" && Number.isFinite(settings.port)
        ? settings.port
        : undefined,
    feedLines,
    autoCut:
      typeof settings?.autoCut === "boolean"
        ? settings.autoCut
        : DEFAULT_PRINTER_SETTINGS.autoCut,
    footerText:
      settings?.footerText !== undefined
        ? settings.footerText
        : DEFAULT_PRINTER_SETTINGS.footerText,
    showEmployee:
      typeof settings?.showEmployee === "boolean"
        ? settings.showEmployee
        : DEFAULT_PRINTER_SETTINGS.showEmployee,
    showCustomFields:
      typeof settings?.showCustomFields === "boolean"
        ? settings.showCustomFields
        : DEFAULT_PRINTER_SETTINGS.showCustomFields,
  };
}

export function limpiarTextoTermico(texto: string): string {
  return texto
    .replace(/[\u00A0\u202F\u2007\t\r\n]/g, " ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[–—]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[°º]/g, "o")
    .replace(/ª/g, "a")
    .replace(/[¿¡]/g, "")
    .replace(/[^\x20-\x7E]/g, "");
}

/**
 * Convierte el texto ASCII ESC/POS a Base64 sin agregar bytes UTF-8 multibyte.
 */
export function textoABase64(texto: string): string {
  const contenidoLimpio = texto
    .split(/([\x00-\x1F])/g)
    .map((parte) =>
      parte === "\t" || parte === "\r"
        ? " "
        : /^[\x00-\x1F]$/.test(parte)
          ? parte
          : limpiarTextoTermico(parte),
    )
    .join("");
  const bytes = new TextEncoder().encode(contenidoLimpio);
  let binario = "";
  for (let i = 0; i < bytes.length; i++) {
    binario += String.fromCharCode(bytes[i]);
  }
  return btoa(binario);
}

function formatDateTimeCO(isoOrDate: string): string {
  const date = new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return limpiarTextoTermico(isoOrDate);
  return limpiarTextoTermico(date.toLocaleString("es-CO", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }));
}

export function formatearPesosTermico(
  valor: number | string | null | undefined,
): string {
  const n = Math.round(Number(valor) || 0);
  const abs = Math.abs(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${n < 0 ? "-$" : "$"}${abs}`;
}

export function fila32(
  etiqueta: string,
  valor: string,
  maxCols = 32,
): string {
  const izq = limpiarTextoTermico(etiqueta)
    .trim()
    .slice(0, Math.max(0, maxCols - 1));
  const der = limpiarTextoTermico(valor).trim();
  const espacioDisponible = Math.max(0, maxCols - izq.length - 1);
  const derecha = der.slice(0, espacioDisponible);
  const espacios = maxCols - izq.length - derecha.length;
  return `${izq}${" ".repeat(espacios)}${derecha}\n`;
}

function lineaCentrada(texto: string, maxCols: number): string {
  return `${limpiarTextoTermico(texto).trim().slice(0, maxCols)}\n`;
}

/**
 * Genera los comandos ESC/POS en texto plano para impresoras térmicas (58mm / 80mm).
 */
export function generateEscPosTicket(
  data: ReceiptPrintData,
  printer?: Partial<PrinterSettings> | null,
): string {
  const cfg = resolvePrinterSettings(printer);
  const cols = cfg.paperWidth === "80mm" ? 48 : 32;
  const linea = "-".repeat(cols) + "\n";

  const INIT = "\x1B\x40";
  const CENTRAR = "\x1B\x61\x01";
  const IZQUIERDA = "\x1B\x61\x00";
  const NEGRITA_ON = "\x1B\x45\x01";
  const NEGRITA_OFF = "\x1B\x45\x00";
  const GRANDE_ON = "\x1D\x21\x11";
  const GRANDE_OFF = "\x1D\x21\x00";
  const CUT = "\x1D\x56\x42\x00";

  const isExit = Boolean(data.exitTime);
  const amount = data.totalCharged ?? data.fee ?? 0;

  let ticket = INIT + CENTRAR + NEGRITA_ON;
  ticket += lineaCentrada(
    (data.parkingLotName || "PARQUEADERO").toUpperCase(),
    cols,
  );
  ticket += NEGRITA_OFF;

  if (data.nit) ticket += lineaCentrada(`NIT: ${data.nit}`, cols);
  if (data.address) ticket += lineaCentrada(data.address, cols);
  if (data.phone) ticket += lineaCentrada(`Tel: ${data.phone}`, cols);

  ticket += linea;
  ticket += NEGRITA_ON;
  ticket += lineaCentrada(
    isExit ? "RECIBO DE SALIDA / PAGO" : "TICKET DE ENTRADA",
    cols,
  );
  ticket += NEGRITA_OFF;

  if (data.receiptNumber && data.receiptNumber !== "-") {
    ticket += lineaCentrada(`Ticket #: ${data.receiptNumber}`, cols);
  }

  ticket += linea;
  ticket += "PLACA VEHICULO\n";
  ticket += NEGRITA_ON + GRANDE_ON;
  ticket += `${limpiarTextoTermico(data.plate).toUpperCase().slice(0, 16)}\n`;
  ticket += GRANDE_OFF + NEGRITA_OFF;
  ticket += linea;

  ticket += IZQUIERDA;
  ticket += fila32("Tipo:", data.vehicleType.toUpperCase(), cols);
  ticket += fila32("Ingreso:", formatDateTimeCO(data.entryTime), cols);

  if (isExit && data.exitTime) {
    ticket += fila32("Salida:", formatDateTimeCO(data.exitTime), cols);
  }

  if (data.durationMinutes !== undefined) {
    const h = Math.floor(data.durationMinutes / 60);
    const m = data.durationMinutes % 60;
    ticket += fila32("Tiempo:", `${h}h ${m}m`, cols);
  }

  if (cfg.showCustomFields && data.customFields) {
    const entries = Object.entries(data.customFields).filter(
      ([k, v]) => k !== "observation_photo_url" && v !== undefined && v !== "",
    );
    if (entries.length > 0) {
      ticket += linea;
      for (const [key, val] of entries) {
        ticket += fila32(`${key}:`, String(val), cols);
      }
    }
  }

  if (data.notes) {
    ticket += fila32("Obs:", data.notes, cols);
  }

  if (isExit) {
    ticket += linea;
    ticket += NEGRITA_ON;
    ticket += fila32("TOTAL PAGADO:", formatearPesosTermico(amount), cols);
    ticket += NEGRITA_OFF;
  }

  ticket += linea;
  ticket += CENTRAR;
  const footerLines = (
    cfg.footerText || "Conserve este recibo\nGracias por su visita"
  )
    .split(/\r?\n/)
    .map((line) => limpiarTextoTermico(line).trim().slice(0, cols))
    .filter(Boolean);

  for (const line of footerLines) {
    ticket += lineaCentrada(line, cols);
  }

  ticket += "\n".repeat(cfg.feedLines ?? 4);
  if (cfg.autoCut) {
    ticket += CUT;
  }

  return ticket;
}

export function buildRawBtUrl(
  data: ReceiptPrintData,
  printer?: Partial<PrinterSettings> | null,
): string {
  const escPos = generateEscPosTicket(data, printer);
  const base64 = textoABase64(escPos);
  return `rawbt:base64,${base64}`;
}

export function isAndroidDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android/i.test(navigator.userAgent);
}

// Caché en memoria de conexiones directas WebBluetooth y WebUSB
let cachedBleCharacteristic: any = null;
let cachedUsbDevice: any = null;
let cachedUsbEndpointNumber: number | null = null;

async function sendBytesInChunks(
  bytes: Uint8Array,
  writeFn: (chunk: Uint8Array) => Promise<void>,
  chunkSize = 20,
) {
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.slice(i, i + chunkSize);
    await writeFn(chunk);
  }
}

/**
 * Envía comandos ESC/POS por WebBluetooth BLE. Retorna true si tuvo éxito.
 */
async function tryPrintWebBluetooth(escPos: string): Promise<boolean> {
  if (typeof navigator === "undefined" || !("bluetooth" in navigator)) {
    return false;
  }

  try {
    const bt = (navigator as any).bluetooth;
    if (
      !cachedBleCharacteristic ||
      !cachedBleCharacteristic.service?.device?.gatt?.connected
    ) {
      const SERVICE_UUIDS = [
        "000018f0-0000-1000-8000-00805f9b34fb",
        "49535343-fe7d-4ae5-8fa9-9fafd205e455",
        "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
      ];
      const device = await bt.requestDevice({
        acceptAllDevices: true,
        optionalServices: SERVICE_UUIDS,
      });
      const server = await device.gatt.connect();
      const services = await server.getPrimaryServices();
      for (const service of services) {
        const chars = await service.getCharacteristics();
        const writable = chars.find(
          (c: any) =>
            c.properties.write || c.properties.writeWithoutResponse,
        );
        if (writable) {
          cachedBleCharacteristic = writable;
          break;
        }
      }
    }

    if (!cachedBleCharacteristic) return false;
    const bytes = new TextEncoder().encode(escPos);
    await sendBytesInChunks(bytes, async (chunk) => {
      if (cachedBleCharacteristic.properties.writeWithoutResponse) {
        await cachedBleCharacteristic.writeValueWithoutResponse(chunk);
      } else {
        await cachedBleCharacteristic.writeValue(chunk);
      }
    });
    return true;
  } catch (err) {
    console.warn("WebBluetooth no disponible o cancelado:", err);
    cachedBleCharacteristic = null;
    return false;
  }
}

/**
 * Envía comandos ESC/POS por WebUSB. Retorna true si tuvo éxito.
 */
async function tryPrintWebUSB(escPos: string): Promise<boolean> {
  if (typeof navigator === "undefined" || !("usb" in navigator)) {
    return false;
  }

  try {
    const usb = (navigator as any).usb;
    if (!cachedUsbDevice || !cachedUsbDevice.opened) {
      const device = await usb.requestDevice({ filters: [] });
      await device.open();
      if (device.configuration === null) {
        await device.selectConfiguration(1);
      }
      const iface = device.configuration.interfaces[0];
      await device.claimInterface(iface.interfaceNumber);
      const outEndpoint = iface.alternate.endpoints.find(
        (ep: any) => ep.direction === "out" && ep.type === "bulk",
      );
      if (!outEndpoint) return false;
      cachedUsbDevice = device;
      cachedUsbEndpointNumber = outEndpoint.endpointNumber;
    }

    if (!cachedUsbDevice || cachedUsbEndpointNumber === null) return false;
    const bytes = new TextEncoder().encode(escPos);
    await cachedUsbDevice.transferOut(cachedUsbEndpointNumber, bytes);
    return true;
  } catch (err) {
    console.warn("WebUSB no disponible o cancelado:", err);
    cachedUsbDevice = null;
    cachedUsbEndpointNumber = null;
    return false;
  }
}

/**
 * Envía comandos ESC/POS por red local hacia un puente HTTP/REST de impresión.
 */
async function tryPrintNetwork(
  escPos: string,
  host?: string,
  port?: number,
): Promise<boolean> {
  if (!host) return false;
  const cleanHost = host.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  const targetPort = port || 9100;
  const url = `http://${cleanHost}:${targetPort}/print`;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        base64: textoABase64(escPos),
        raw: escPos,
      }),
    });
    return res.ok;
  } catch (err) {
    console.warn("No se pudo conectar con la impresora de red:", err);
    return false;
  }
}

export function generateThermalReceiptHTML(
  data: ReceiptPrintData,
  printer?: Partial<PrinterSettings> | null,
): string {
  const cfg = resolvePrinterSettings(printer);
  const is58 = cfg.paperWidth === "58mm";
  const pageSize = is58 ? "58mm" : "80mm";
  const bodyWidth = is58 ? "48mm" : "72mm";

  const isExit = Boolean(data.exitTime);
  const formattedFee = formatearPesosTermico(data.totalCharged ?? data.fee ?? 0);

  const customFieldsHtml =
    cfg.showCustomFields && data.customFields
      ? Object.entries(data.customFields)
          .filter(
            ([k, v]) =>
              k !== "observation_photo_url" && v !== undefined && v !== "",
          )
          .map(
            ([k, v]) => `
            <div class="row">
              <span>${escapeHtml(k)}:</span>
              <span class="bold">${escapeHtml(String(v))}</span>
            </div>`,
          )
          .join("")
      : "";

  const footerLines = (
    cfg.footerText || "Conserve este recibo\nGracias por su visita"
  )
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join("");

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Ticket ${escapeHtml(data.receiptNumber || "Parqueadero")}</title>
  <style>
    @page {
      margin: 0;
      size: ${pageSize} auto;
    }
    body {
      font-family: 'Courier New', Courier, monospace;
      width: ${bodyWidth};
      margin: 0 auto;
      padding: 8px 4px;
      color: #000;
      background: #fff;
      font-size: ${is58 ? "12px" : "13px"};
      line-height: 1.3;
    }
    .text-center { text-align: center; }
    .bold { font-weight: bold; }
    .header { margin-bottom: 6px; }
    .title { font-size: ${is58 ? "14px" : "16px"}; font-weight: bold; margin-bottom: 2px; }
    .subtitle { font-size: ${is58 ? "10px" : "11px"}; color: #111; }
    .divider { border-top: 1px dashed #000; margin: 6px 0; }
    .plate-box {
      border: 2px solid #000;
      padding: 5px;
      font-size: ${is58 ? "18px" : "20px"};
      font-weight: bold;
      text-align: center;
      margin: 8px 0;
      letter-spacing: 2px;
    }
    .row { display: flex; justify-content: space-between; gap: 6px; margin: 3px 0; }
    .total-row { font-size: ${is58 ? "15px" : "18px"}; font-weight: bold; margin-top: 6px; }
    .footer { margin-top: 10px; font-size: 10px; text-align: center; }
    .footer p { margin: 2px 0; }
  </style>
</head>
<body>
  <div class="header text-center">
    <div class="title">${escapeHtml((data.parkingLotName || "PARQUEADERO").toUpperCase())}</div>
    ${data.nit ? `<div class="subtitle">NIT: ${escapeHtml(data.nit)}</div>` : ""}
    ${data.address ? `<div class="subtitle">${escapeHtml(data.address)}</div>` : ""}
    ${data.phone ? `<div class="subtitle">Tel: ${escapeHtml(data.phone)}</div>` : ""}
  </div>

  <div class="divider"></div>

  <div class="text-center bold">
    ${isExit ? "RECIBO DE SALIDA / PAGO" : "TICKET DE ENTRADA"}
  </div>
  ${data.receiptNumber && data.receiptNumber !== "-" ? `<div class="text-center subtitle">Ticket #: ${escapeHtml(data.receiptNumber)}</div>` : ""}

  <div class="plate-box">
    ${escapeHtml(data.plate.toUpperCase())}
  </div>

  <div class="row">
    <span>Tipo:</span>
    <span class="bold">${escapeHtml(data.vehicleType.toUpperCase())}</span>
  </div>

  <div class="row">
    <span>Ingreso:</span>
    <span class="bold">${escapeHtml(formatDateTimeCO(data.entryTime))}</span>
  </div>

  ${
    isExit && data.exitTime
      ? `
  <div class="row">
    <span>Salida:</span>
    <span class="bold">${escapeHtml(formatDateTimeCO(data.exitTime))}</span>
  </div>
  `
      : ""
  }

  ${
    data.durationMinutes !== undefined
      ? `
  <div class="row">
    <span>Tiempo:</span>
    <span class="bold">${Math.floor(data.durationMinutes / 60)}h ${data.durationMinutes % 60}m</span>
  </div>
  `
      : ""
  }

  ${customFieldsHtml}

  ${
    data.notes
      ? `<div class="row"><span>Obs:</span><span>${escapeHtml(data.notes)}</span></div>`
      : ""
  }

  <div class="divider"></div>

  ${
    isExit
      ? `
  <div class="row total-row">
    <span>TOTAL PAGADO:</span>
    <span>${escapeHtml(formattedFee)}</span>
  </div>
  <div class="divider"></div>
  `
      : ""
  }

  <div class="footer">
    ${footerLines}
  </div>

  <script>
    window.onload = function() {
      window.print();
      setTimeout(function() { window.close(); }, 500);
    }
  </script>
</body>
</html>
  `;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function openHtmlThermalPrint(
  data: ReceiptPrintData,
  cfg: PrinterSettings,
): void {
  const htmlContent = generateThermalReceiptHTML(data, cfg);
  const printWindow = window.open("", "_blank", "width=400,height=600");
  if (printWindow) {
    printWindow.document.write(htmlContent);
    printWindow.document.close();
  } else {
    window.print();
  }
}

/**
 * Dispara la impresión del recibo según el tipo de conexión de la impresora activa:
 * - rawbt: ESC/POS directo en Android vía RawBT (respaldo HTML térmico en PC)
 * - bluetooth: WebBluetooth BLE directo (respaldo RawBT en Android o HTML térmico en PC)
 * - usb: WebUSB directo (respaldo HTML térmico)
 * - network: Envío ESC/POS por red local (respaldo HTML térmico)
 * - thermal_html: Ventana HTML optimizada para 58mm/80mm
 * - standard: window.print() estándar
 */
export async function printThermalReceipt(
  data: ReceiptPrintData,
  printer?: Partial<PrinterSettings> | null,
): Promise<void> {
  const cfg = resolvePrinterSettings(printer);
  const conn = cfg.connectionType || cfg.mode;

  if (isNativePlatform()) {
    const escPos = generateEscPosTicket(data, cfg);
    if (getNativePrintMode() === "bluetooth") {
      try {
        await printEscPosOverBluetooth(escPos);
        return;
      } catch (error: unknown) {
        console.error(
          "Falló la impresión Bluetooth directa; se usará RawBT:",
          error,
        );
      }
    }

    window.location.href = buildRawBtUrl(data, cfg);
    return;
  }

  if (conn === "standard") {
    window.print();
    return;
  }

  if (conn === "thermal_html") {
    openHtmlThermalPrint(data, cfg);
    return;
  }

  if (conn === "rawbt") {
    if (isAndroidDevice()) {
      window.location.href = buildRawBtUrl(data, cfg);
      return;
    }
    openHtmlThermalPrint(data, cfg);
    return;
  }

  const escPos = generateEscPosTicket(data, cfg);

  if (conn === "bluetooth") {
    const ok = await tryPrintWebBluetooth(escPos);
    if (ok) return;
    if (isAndroidDevice()) {
      window.location.href = buildRawBtUrl(data, cfg);
      return;
    }
    openHtmlThermalPrint(data, cfg);
    return;
  }

  if (conn === "usb") {
    const ok = await tryPrintWebUSB(escPos);
    if (ok) return;
    openHtmlThermalPrint(data, cfg);
    return;
  }

  if (conn === "network") {
    const ok = await tryPrintNetwork(escPos, cfg.host, cfg.port);
    if (ok) return;
    openHtmlThermalPrint(data, cfg);
    return;
  }

  openHtmlThermalPrint(data, cfg);
}
