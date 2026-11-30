export type PrinterMode = "rawbt" | "thermal_html" | "standard";
export type PaperWidth = "58mm" | "80mm";

export interface PrinterSettings {
  mode: PrinterMode;
  paperWidth: PaperWidth;
  model?: string;
  feedLines?: number;
  autoCut?: boolean;
  footerText?: string;
  showEmployee?: boolean;
  showCustomFields?: boolean;
}

export const DEFAULT_PRINTER_SETTINGS: PrinterSettings = {
  mode: "rawbt",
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

  const paperWidth: PaperWidth =
    settings?.paperWidth === "80mm" || settings?.paperWidth === "58mm"
      ? settings.paperWidth
      : DEFAULT_PRINTER_SETTINGS.paperWidth;

  return {
    mode,
    paperWidth,
    model: settings?.model?.trim() || DEFAULT_PRINTER_SETTINGS.model,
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

/**
 * Convierte texto con tildes y ñ a Base64 sin dañar caracteres (UTF-8 -> Base64).
 */
export function textoABase64(texto: string): string {
  const bytes = new TextEncoder().encode(texto);
  let binario = "";
  for (let i = 0; i < bytes.length; i++) {
    binario += String.fromCharCode(bytes[i]);
  }
  return btoa(binario);
}

function formatDateTimeCO(isoOrDate: string): string {
  const date = new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return isoOrDate;
  return date.toLocaleString("es-CO", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function formatCurrencyCOP(amount: number): string {
  return amount.toLocaleString("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  });
}

/**
 * Formatea una línea clave-valor ajustada al ancho de la tirilla térmica.
 */
function formatRow(label: string, value: string, maxCols: number): string {
  const cleanLabel = label.trim();
  const cleanValue = value.trim();
  const minGap = 1;
  const spaces = maxCols - cleanLabel.length - cleanValue.length;
  if (spaces >= minGap) {
    return `${cleanLabel}${" ".repeat(spaces)}${cleanValue}\n`;
  }
  return `${cleanLabel} ${cleanValue}\n`;
}

/**
 * Genera los comandos ESC/POS en texto plano para impresoras térmicas (58mm / 80mm).
 * Compatible con Goojprt PT-210, Xprinter, Epson y RawBT en Android.
 */
export function generateEscPosTicket(
  data: ReceiptPrintData,
  printer?: Partial<PrinterSettings> | null,
): string {
  const cfg = resolvePrinterSettings(printer);
  const cols = cfg.paperWidth === "80mm" ? 48 : 32;
  const linea = "-".repeat(cols) + "\n";

  // Comandos ESC/POS estándar
  const INIT = "\x1B\x40"; // Reinicia formato
  const CENTRAR = "\x1B\x61\x01"; // Alinear al centro
  const IZQUIERDA = "\x1B\x61\x00"; // Alinear a la izquierda
  const NEGRITA_ON = "\x1B\x45\x01";
  const NEGRITA_OFF = "\x1B\x45\x00";
  const GRANDE_ON = "\x1D\x21\x11"; // Doble alto y ancho para la placa
  const GRANDE_OFF = "\x1D\x21\x00";
  const CUT = "\x1D\x56\x42\x00"; // Corte parcial/total ESC/POS

  const isExit = Boolean(data.exitTime);
  const amount = data.totalCharged ?? data.fee ?? 0;

  let ticket = INIT + CENTRAR + NEGRITA_ON;
  ticket += `${(data.parkingLotName || "PARQUEADERO").toUpperCase()}\n`;
  ticket += NEGRITA_OFF;

  if (data.nit) ticket += `NIT: ${data.nit}\n`;
  if (data.address) ticket += `${data.address}\n`;
  if (data.phone) ticket += `Tel: ${data.phone}\n`;

  ticket += linea;
  ticket += NEGRITA_ON;
  ticket += isExit ? "RECIBO DE SALIDA / PAGO\n" : "TICKET DE ENTRADA\n";
  ticket += NEGRITA_OFF;

  if (data.receiptNumber && data.receiptNumber !== "-") {
    ticket += `Ticket #: ${data.receiptNumber}\n`;
  }

  ticket += linea;
  ticket += "PLACA VEHICULO\n";
  ticket += NEGRITA_ON + GRANDE_ON;
  ticket += `${data.plate.toUpperCase()}\n`;
  ticket += GRANDE_OFF + NEGRITA_OFF;
  ticket += linea;

  ticket += IZQUIERDA;
  ticket += formatRow("Tipo:", data.vehicleType.toUpperCase(), cols);
  ticket += formatRow("Ingreso:", formatDateTimeCO(data.entryTime), cols);

  if (isExit && data.exitTime) {
    ticket += formatRow("Salida:", formatDateTimeCO(data.exitTime), cols);
  }

  if (data.durationMinutes !== undefined) {
    const h = Math.floor(data.durationMinutes / 60);
    const m = data.durationMinutes % 60;
    ticket += formatRow("Tiempo:", `${h}h ${m}m`, cols);
  }

  if (cfg.showEmployee && data.employeeName) {
    ticket += formatRow("Atendido:", data.employeeName, cols);
  }

  if (cfg.showCustomFields && data.customFields) {
    const entries = Object.entries(data.customFields).filter(
      ([k, v]) => k !== "observation_photo_url" && v !== undefined && v !== "",
    );
    if (entries.length > 0) {
      ticket += linea;
      for (const [key, val] of entries) {
        ticket += formatRow(`${key}:`, String(val), cols);
      }
    }
  }

  if (data.notes) {
    ticket += `Obs: ${data.notes}\n`;
  }

  if (isExit) {
    ticket += linea;
    ticket += NEGRITA_ON;
    ticket += formatRow("TOTAL:", formatCurrencyCOP(amount), cols);
    ticket += NEGRITA_OFF;
  }

  ticket += linea;
  ticket += CENTRAR;
  const footerLines = (cfg.footerText || "Conserve este recibo\nGracias por su visita")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  for (const line of footerLines) {
    ticket += `${line}\n`;
  }

  ticket += "\n".repeat(cfg.feedLines ?? 4);
  if (cfg.autoCut) {
    ticket += CUT;
  }

  return ticket;
}

/**
 * Construye el enlace rawbt:base64,... para disparar impresión directa en Android.
 */
export function buildRawBtUrl(
  data: ReceiptPrintData,
  printer?: Partial<PrinterSettings> | null,
): string {
  const escPos = generateEscPosTicket(data, printer);
  const base64 = textoABase64(escPos);
  return `rawbt:base64,${base64}`;
}

/**
 * Detecta si el dispositivo actual es Android.
 */
export function isAndroidDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android/i.test(navigator.userAgent);
}

/**
 * Genera el documento HTML optimizado para impresoras térmicas de recibos (58mm / 80mm).
 */
export function generateThermalReceiptHTML(
  data: ReceiptPrintData,
  printer?: Partial<PrinterSettings> | null,
): string {
  const cfg = resolvePrinterSettings(printer);
  const is58 = cfg.paperWidth === "58mm";
  const pageSize = is58 ? "58mm" : "80mm";
  const bodyWidth = is58 ? "48mm" : "72mm";

  const isExit = Boolean(data.exitTime);
  const formattedFee = formatCurrencyCOP(data.totalCharged ?? data.fee ?? 0);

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

  const footerLines = (cfg.footerText || "Conserve este recibo\nGracias por su visita")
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

  ${
    cfg.showEmployee && data.employeeName
      ? `
  <div class="row">
    <span>Atendido:</span>
    <span>${escapeHtml(data.employeeName)}</span>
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
    <span>TOTAL:</span>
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

/**
 * Dispara la impresión del recibo según la configuración del parqueadero:
 * - "rawbt": en Android envía ESC/POS Base64 directo a RawBT sin diálogo; en PC abre HTML térmico.
 * - "thermal_html": abre ventana emergente HTML optimizada para impresoras térmicas.
 * - "standard": usa window.print() estándar del navegador.
 */
export function printThermalReceipt(
  data: ReceiptPrintData,
  printer?: Partial<PrinterSettings> | null,
): void {
  const cfg = resolvePrinterSettings(printer);

  if (cfg.mode === "rawbt" && isAndroidDevice()) {
    window.location.href = buildRawBtUrl(data, cfg);
    return;
  }

  if (cfg.mode === "standard") {
    window.print();
    return;
  }

  const htmlContent = generateThermalReceiptHTML(data, cfg);
  const printWindow = window.open("", "_blank", "width=400,height=600");
  if (printWindow) {
    printWindow.document.write(htmlContent);
    printWindow.document.close();
  } else {
    // Respaldo si el navegador bloquea ventanas emergentes
    window.print();
  }
}
