import { describe, it, expect } from "vitest";
import {
  textoABase64,
  generateEscPosTicket,
  buildRawBtUrl,
  resolvePrinterSettings,
  generateThermalReceiptHTML,
  printerRecordToSettings,
  DEFAULT_PRINTER_SETTINGS,
  limpiarTextoTermico,
  fila32,
  formatearPesosTermico,
  type ReceiptPrintData,
} from "./thermal-printer";

const sampleEntryData: ReceiptPrintData = {
  receiptNumber: "1045",
  parkingLotName: "NexoPark Centro",
  nit: "900123456-1",
  address: "Cra 10 # 20-30",
  phone: "3001234567",
  plate: "abc123",
  vehicleType: "carros",
  entryTime: "2026-11-30T14:00:00.000Z",
  employeeName: "Carlos Pérez",
  customFields: {
    Color: "Rojo",
    observation_photo_url: "https://example.com/foto.jpg",
  },
};

const sampleExitData: ReceiptPrintData = {
  ...sampleEntryData,
  exitTime: "2026-11-30T16:30:00.000Z",
  durationMinutes: 150,
  totalCharged: 12000,
};

describe("thermal-printer", () => {
  it("resolvePrinterSettings aplica valores por defecto y normaliza límites", () => {
    const defaults = resolvePrinterSettings(undefined);
    expect(defaults).toEqual(DEFAULT_PRINTER_SETTINGS);

    const custom = resolvePrinterSettings({
      mode: "thermal_html",
      paperWidth: "80mm",
      feedLines: 99,
      autoCut: true,
    });
    expect(custom.mode).toBe("thermal_html");
    expect(custom.paperWidth).toBe("80mm");
    expect(custom.feedLines).toBe(10);
    expect(custom.autoCut).toBe(true);
  });

  it("limpia caracteres del ticket térmico y conserva comandos ESC/POS al codificar", () => {
    const original = "Parqueadero Ñoño - Atención rápida";
    const b64 = textoABase64(original);
    const decoded = new TextDecoder().decode(
      Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)),
    );
    expect(decoded).toBe("Parqueadero Nono - Atencion rapida");
    const command = textoABase64("\x1B\x40Señor\n");
    expect(
      Array.from(atob(command), (c) => c.charCodeAt(0)),
    ).toEqual([0x1b, 0x40, ...new TextEncoder().encode("Senor\n")]);
    const whitespace = textoABase64("A\tB\rC\n");
    expect(atob(whitespace)).toBe("A B C\n");
  });

  it("limpiarTextoTermico convierte espacios, diacríticos y puntuación a ASCII", () => {
    expect(
      limpiarTextoTermico(
        "Señor\u00A0“José”\u202F— 20° ¿rápido? ¡Sí!\tfin",
      ),
    ).toBe('Senor "Jose" - 20o rapido? Si! fin');
  });

  it("fila32 limita ambas columnas a 32 caracteres y formatea pesos de forma estable", () => {
    expect(fila32("Visitante:", "Señor José María Rodríguez")).toHaveLength(33);
    expect(fila32("Visitante:", "Señor José María Rodríguez").trimEnd()).toHaveLength(32);
    expect(fila32("TOTAL PAGADO:", "$5.000")).toHaveLength(33);
    expect(formatearPesosTermico(5000)).toBe("$5.000");
    expect(formatearPesosTermico(-5000)).toBe("-$5.000");
  });

  it("generateEscPosTicket genera comandos ESC/POS de 58mm (32 columnas) para entrada", () => {
    const ticket = generateEscPosTicket(sampleEntryData, {
      paperWidth: "58mm",
      feedLines: 3,
      autoCut: false,
    });

    expect(ticket).toContain("\x1B\x40"); // INIT
    expect(ticket).toContain("\x1D\x21\x11ABC123\n\x1D\x21\x00"); // Placa grande
    expect(ticket).toContain("-".repeat(32));
    expect(ticket).toContain("NEXOPARK CENTRO");
    expect(ticket).toContain("TICKET DE ENTRADA");
    expect(ticket).toContain("Ticket #: 1045");
    expect(ticket).toContain("Color:");
    expect(ticket).not.toContain("observation_photo_url");
    expect(ticket).not.toContain("\x1D\x56\x42\x00");
    expect(ticket).not.toContain("Pérez");
    expect(ticket).not.toContain("Carlos Perez");
    expect(
      ticket
        .replace(/\x1B\x40|\x1B[\x61\x45][\x00\x01]/g, "")
        .replace(/\x1D\x21[\x00\x11]/g, "")
        .split("\n")
        .every((line) => line.length <= 32),
    ).toBe(true);
  });

  it("generateEscPosTicket genera comandos de 80mm (48 columnas) para salida con TOTAL y autoCut", () => {
    const ticket = generateEscPosTicket(sampleExitData, {
      paperWidth: "80mm",
      autoCut: true,
      footerText: "Vuelva pronto",
    });

    expect(ticket).toContain("-".repeat(48));
    expect(ticket).toContain("RECIBO DE SALIDA / PAGO");
    expect(ticket).toContain("Tiempo:");
    expect(ticket).toContain("2h 30m");
    expect(ticket).toContain("TOTAL PAGADO:");
    expect(ticket).toContain("$12.000");
    expect(ticket).toContain("Vuelva pronto");
    expect(ticket).toContain("\x1D\x56\x42\x00");
  });

  it("imprime el total en 32 columnas sin espacios invisibles ni la fila de atendido", () => {
    const ticket = generateEscPosTicket(sampleExitData, { paperWidth: "58mm" });
    const totalLine = ticket
      .split("\n")
      .find((line) => line.includes("TOTAL PAGADO:"));
    const printableTotal = totalLine
      ?.slice(totalLine.indexOf("TOTAL PAGADO:"))
      .split("\x1B", 1)[0];

    expect(printableTotal).toHaveLength(32);
    expect(printableTotal).toContain("$12.000");
    expect(totalLine).not.toContain("\u00A0");
    expect(ticket).not.toContain("Atendido:");
    expect(ticket).not.toContain("Carlos Pérez");
  });

  it("sanitiza las líneas de entrada y limita la placa grande a 16 caracteres", () => {
    const ticket = generateEscPosTicket(
      {
        ...sampleEntryData,
        parkingLotName: "Parqueadero Señor\u00A0José",
        plate: "ÑABC123456789012345",
        customFields: { Visitante: "Señor José" },
      },
      { paperWidth: "58mm" },
    );
    const printableText = ticket.replace(/[\x00-\x1F]/g, "");

    expect(ticket).toContain("PARQUEADERO SENOR JOSE");
    expect(printableText).toContain("Senor Jose");
    expect(printableText).not.toMatch(/[^\x20-\x7E]/);
    expect(ticket).toContain("NABC123456789012");
  });

  it("buildRawBtUrl genera el esquema rawbt:base64 válido", () => {
    const url = buildRawBtUrl(sampleEntryData);
    expect(url.startsWith("rawbt:base64,")).toBe(true);
    const payload = url.replace("rawbt:base64,", "");
    expect(payload.length).toBeGreaterThan(20);
  });

  it("generateThermalReceiptHTML respeta el ancho de papel 58mm y 80mm", () => {
    const html58 = generateThermalReceiptHTML(sampleExitData, {
      paperWidth: "58mm",
    });
    expect(html58).toContain("size: 58mm auto;");
    expect(html58).toContain("width: 48mm;");
    expect(html58).toContain("ABC123");

    const html80 = generateThermalReceiptHTML(sampleExitData, {
      paperWidth: "80mm",
    });
    expect(html80).toContain("size: 80mm auto;");
    expect(html80).toContain("width: 72mm;");
    expect(html80).toContain("TOTAL PAGADO:");
    expect(html80).toContain("$12.000");
    expect(html80).not.toContain("Atendido:");
    expect(html80).not.toContain("Carlos Pérez");
  });

  it("printerRecordToSettings mapea registros de parking_printers con conexión de red", () => {
    const mapped = printerRecordToSettings({
      id: "p-1",
      parking_lot_id: "lot-1",
      name: "Caja Red",
      connection_type: "network",
      paper_width: "80mm",
      host: "192.168.1.55",
      port: 9100,
      feed_lines: 5,
      auto_cut: true,
      show_employee: true,
      show_custom_fields: false,
      is_default: true,
      is_active: true,
    });
    expect(mapped.connectionType).toBe("network");
    expect(mapped.paperWidth).toBe("80mm");
    expect(mapped.host).toBe("192.168.1.55");
    expect(mapped.port).toBe(9100);
    expect(mapped.autoCut).toBe(true);
    expect(mapped.showCustomFields).toBe(false);
  });
});
