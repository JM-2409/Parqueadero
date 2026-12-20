"use client";

import Image from "next/image";
import { publicExtraData } from "@/lib/cash";
import { getSessionVehicle } from "@/lib/utils";
import { Receipt, Printer, X, Car, Send, QrCode } from "lucide-react";
import { useState } from "react";
import { sanitizeInput } from "@/lib/sanitize";
import { getErrorMessage } from "@/lib/error";
import { printThermalReceipt, type PrinterSettings } from "@/lib/thermal-printer";
import { formatReceiptAmountCOP } from "@/lib/receipt-format";

interface Vehicle {
  plate: string;
  type: string;
  custom_fields_data?: Record<string, any>;
}

interface ParkingSession {
  id: string;
  parking_lot_id: string;
  vehicle_id: string;
  status: string;
  entry_time: string;
  exit_time?: string;
  fee?: number;
  total_charged?: number;
  receipt_number?: number;
  duration_minutes?: number;
  entry_employee_name?: string;
  exit_employee_name?: string;
  extra_data?: Record<string, any>;
  vehicles: Vehicle;
}

export default function ReceiptModal({
  session,
  appSettings,
  parkingLot,
  printerSettings,
  onClose,
}: {
  session: ParkingSession;
  appSettings: any;
  parkingLot: any;
  printerSettings?: Partial<PrinterSettings> | null;
  onClose: () => void;
}) {
  const vehicle = getSessionVehicle(session);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [sendResult, setSendResult] = useState<"idle" | "success" | "error">(
    "idle",
  );
  const [errorMessage, setErrorMessage] = useState("");

  const handlePrint = () => {
    window.print();
  };

  const handleThermalPrint = () => {
    const mergedExtraFields: Record<string, string> = {};
    for (const [key, value] of Object.entries({
      ...(vehicle.custom_fields_data || {}),
      ...publicExtraData(session.extra_data),
    })) {
      if (
        key !== "observation_photo_url" &&
        value !== undefined &&
        value !== null &&
        value !== ""
      ) {
        mergedExtraFields[key] = String(value);
      }
    }

    printThermalReceipt(
      {
        receiptNumber: session.receipt_number?.toString() || "-",
        parkingLotName:
          parkingLot?.name || appSettings?.app_name || "Parqueadero",
        nit: parkingLot?.nit,
        address: parkingLot?.address,
        phone: parkingLot?.phone_contact,
        plate: vehicle.plate || "-",
        vehicleType: vehicle.type || "-",
        entryTime: session.entry_time,
        exitTime: session.exit_time,
        durationMinutes,
        fee: session.fee,
        totalCharged: session.total_charged,
        employeeName: session.exit_employee_name || session.entry_employee_name,
        customFields: mergedExtraFields,
      },
      printerSettings || parkingLot?.settings?.printer,
    );
  };

  const entryTime = new Date(session.entry_time);
  const exitTime = new Date(session.exit_time);
  const durationMs = exitTime.getTime() - entryTime.getTime();
  const durationMinutes = Math.floor(durationMs / (1000 * 60));
  const hours = Math.floor(durationMinutes / 60);
  const minutes = durationMinutes % 60;

  const handleSendWhatsAppAPI = async () => {
    if (!phoneNumber || phoneNumber.length < 10) {
      setErrorMessage("Ingrese un número válido (ej: 3001234567)");
      return;
    }

    setIsSending(true);
    setSendResult("idle");
    setErrorMessage("");

    try {
      const params = new URLSearchParams({
        receiptNumber: session.receipt_number?.toString() || "-",
        plate: vehicle.plate || "-",
        type: vehicle.type || "-",
        total: (session.total_charged || session.fee || 0).toString(),
        entry: entryTime.toLocaleString(),
        exit: exitTime.toLocaleString(),
        appName: appSettings?.app_name || parkingLot?.name || "Parqueadero",
        nit: parkingLot?.nit || "-",
        address: parkingLot?.address || "",
        duration: `${hours}h ${minutes}m`,
        logoUrl: parkingLot?.logo_url || appSettings?.logo_url || "",
      });
      const mediaUrl = `/api/receipt-image?${params.toString()}`;

      const text = `¡Gracias por su visita!`;

      const response = await fetch("/api/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: phoneNumber,
          mediaUrl,
          text,
          parkingLotId: parkingLot?.id,
        }),
      });

      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || "Error al enviar el mensaje");
      }

      setSendResult("success");
      setTimeout(() => {
        setSendResult("idle");
      }, 5000);
    } catch (error: unknown) {
      console.error(error);
      setSendResult("error");
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm print:absolute print:inset-0 print:bg-transparent print:p-0 print:block">
      <div
        id="printable-receipt"
        className="bg-white text-slate-900 border border-slate-200 rounded-3xl w-full max-w-sm shadow-2xl relative print:shadow-none print:max-w-none print:w-full print:p-0 print:bg-white print:text-black print:border-none flex flex-col max-h-[90vh] md:max-h-none print:h-auto print:max-h-none print:block print:m-0"
        style={{ pageBreakInside: "avoid" }}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-900 print:hidden z-10 bg-slate-100 hover:bg-slate-200 rounded-full p-1.5 transition-colors"
        >
          <X size={20} />
        </button>

        <div className="p-6 md:p-8 overflow-y-auto print:overflow-visible">
          <div className="text-center mb-6 border-b border-dashed border-slate-300 pb-6">
            {parkingLot?.logo_url || appSettings?.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={parkingLot?.logo_url || appSettings?.logo_url}
                alt="Logo"
                className="w-16 h-16 md:w-20 md:h-20 rounded-full object-cover mx-auto mb-4 border-2 border-slate-200 shadow-sm"
              />
            ) : (
              <div className="w-16 h-16 md:w-20 md:h-20 bg-indigo-700 text-white rounded-full flex items-center justify-center mx-auto mb-4 shadow-md">
                <Car size={32} />
              </div>
            )}

            <h2 className="text-lg md:text-xl font-black text-slate-900 uppercase tracking-wider">
              {appSettings?.app_name || parkingLot?.name || "Parqueadero"}
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              NIT: {parkingLot?.nit}
            </p>
            <p className="text-sm text-slate-600">{parkingLot?.address}</p>
          </div>

          <div className="space-y-4 mb-6 text-sm">
            <div className="flex justify-between items-center">
              <span className="text-slate-600">Recibo No.</span>
              <span className="font-mono font-bold text-slate-900">
                {session.receipt_number}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-600">Placa</span>
              <span className="font-mono font-bold text-lg text-slate-900 bg-amber-50 px-3 py-1 rounded-xl border border-amber-300">
                {vehicle.plate || "-"}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-600">Tipo</span>
              <span className="font-bold text-slate-900 capitalize">
                {vehicle.type || "-"}
              </span>
            </div>

            {((session.extra_data &&
              Object.keys(publicExtraData(session.extra_data)).length > 0) ||
              (vehicle.custom_fields_data &&
                Object.keys(vehicle.custom_fields_data).length >
                  0)) && (
              <div className="border-t border-slate-200 pt-4 mt-4 space-y-2">
                <span className="text-xs font-extrabold text-slate-500 uppercase tracking-wider mb-2 block">
                  Datos Adicionales
                </span>
                {Object.entries({
                  ...vehicle.custom_fields_data,
                  ...publicExtraData(session.extra_data),
                }).map(([key, value]) => {
                  if (key === "observation_photo_url") {
                    return (
                      <div key={key} className="flex flex-col gap-3 mt-2">
                        <span className="text-slate-600 capitalize font-bold">
                          Foto de Observación
                        </span>
                        <a
                          href={value as string}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block max-h-48 overflow-hidden rounded-2xl border border-slate-200"
                        >
                          <Image
                            src={value as string}
                            alt="Observación"
                            width={640}
                            height={360}
                            sizes="(max-width: 640px) 100vw, 640px"
                            className="w-full object-cover"
                          />
                        </a>
                      </div>
                    );
                  }
                  return (
                    <div
                      key={key}
                      className="flex justify-between items-start gap-4"
                    >
                      <span className="text-slate-600 capitalize min-w-[80px]">
                        {sanitizeInput(key)}
                      </span>
                      <span className="font-bold text-slate-900 text-right break-words">
                        {sanitizeInput(value as string)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="border-t border-slate-200 pt-4 mt-4 space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-slate-600">Ingreso</span>
                <span className="font-bold text-slate-900">
                  {entryTime.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-600">Salida</span>
                <span className="font-bold text-slate-900">
                  {exitTime.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-600">Tiempo Total</span>
                <span className="font-bold text-slate-900">
                  {hours}h {minutes}m
                </span>
              </div>
            </div>
          </div>

          <div className="bg-emerald-50 p-4 rounded-2xl mt-6 mb-6 border border-emerald-200">
            <div className="flex justify-between items-center">
              <span className="font-bold text-emerald-900">
                {session.exit_time ? "TOTAL PAGADO" : "TOTAL A PAGAR"}
              </span>
              <span className="text-2xl font-black text-emerald-700">
                {formatReceiptAmountCOP(
                  session.total_charged ?? session.fee ?? 0,
                )}
              </span>
            </div>
          </div>

          <div className="text-center text-xs text-slate-500 mb-8">
            <p>¡Gracias por su visita!</p>
            <p>Conserve este recibo para cualquier reclamo.</p>
          </div>
        </div>

        <div className="p-4 md:p-6 border-t border-slate-200 bg-slate-50 md:rounded-b-2xl flex flex-col gap-3 shrink-0 print:hidden">
          <div className="flex flex-col gap-3">
            <label className="text-xs font-extrabold text-slate-600 uppercase tracking-wider">
              Enviar SMS / WhatsApp
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="tel"
                placeholder="Nº WhatsApp (ej. 3001234567)"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="flex-1 w-full px-4 py-3 bg-white border border-slate-300 text-slate-900 placeholder-slate-400 rounded-2xl outline-none focus:ring-2 focus:ring-[#25D366] text-sm font-semibold"
              />
              <button
                onClick={handleSendWhatsAppAPI}
                disabled={isSending}
                className="w-full sm:w-auto px-5 py-3 bg-[#25D366] hover:bg-[#128C7E] disabled:bg-[#25D366]/50 text-white rounded-2xl font-bold transition-colors flex items-center justify-center gap-3 shrink-0 shadow-md"
                title="Enviar por WhatsApp"
              >
                {isSending ? (
                  <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <Send size={18} />
                )}
              </button>
            </div>

            {sendResult === "success" && (
              <p className="text-xs text-emerald-700 font-bold">
                ¡Mensaje enviado exitosamente!
              </p>
            )}

            {sendResult === "error" && (
              <p className="text-[10px] text-red-600 leading-tight">
                {errorMessage}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-3 mt-2 pt-4 border-t border-slate-200">
            <button
              onClick={handlePrint}
              className="flex-1 min-w-[120px] py-3 px-4 bg-white border border-slate-300 hover:bg-slate-100 text-slate-900 rounded-2xl font-bold transition-colors flex items-center justify-center gap-2 text-sm shadow-sm"
            >
              <Printer size={18} />
              Imprimir / PDF
            </button>
            <button
              onClick={handleThermalPrint}
              className="flex-1 min-w-[140px] py-3 px-4 bg-indigo-700 hover:bg-indigo-800 text-white rounded-2xl font-bold transition-colors flex items-center justify-center gap-2 text-sm shadow-md"
              title="Imprimir ticket optimizado para impresoras térmicas de 58mm/80mm"
            >
              <Printer size={18} />
              Ticket Térmico POS
            </button>
            <button
              onClick={onClose}
              className="flex-1 min-w-[100px] py-3 px-4 bg-slate-100 border border-slate-300 hover:bg-slate-200 text-slate-800 rounded-2xl font-bold transition-colors text-sm"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
