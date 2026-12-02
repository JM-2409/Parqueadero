"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import {
  Printer,
  ShieldAlert,
  CheckCircle2,
  Clock,
  Send,
  X,
} from "lucide-react";
import {
  CONNECTION_TYPE_LABELS,
  type ParkingPrinter,
} from "@/lib/thermal-printer";
import { type PrinterConfigRequest } from "./PrinterManagement";
import { getErrorMessage } from "@/lib/error";

interface EmployeePrinterSelectorProps {
  parkingLotId: string;
  selectedPrinterId: string | null;
  onSelectPrinter: (printer: ParkingPrinter | null) => void;
  onClose: () => void;
}

function getDefaultDeviceLabel(): string {
  if (typeof navigator === "undefined") return "Dispositivo Web";
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return "Tablet / Celular Android";
  if (/iPhone|iPad/i.test(ua)) return "Dispositivo iOS";
  if (/Windows/i.test(ua)) return "PC Windows";
  if (/Mac/i.test(ua)) return "Mac";
  return "Navegador Web";
}

export default function EmployeePrinterSelector({
  parkingLotId,
  selectedPrinterId,
  onSelectPrinter,
  onClose,
}: EmployeePrinterSelectorProps) {
  const [printers, setPrinters] = useState<ParkingPrinter[]>([]);
  const [requests, setRequests] = useState<PrinterConfigRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [requestedPrinterId, setRequestedPrinterId] = useState<string>("");
  const [deviceLabel, setDeviceLabel] = useState<string>(getDefaultDeviceLabel);
  const [reason, setReason] = useState("");

  const loadData = useCallback(async () => {
    if (!parkingLotId) return;
    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const [printersRes, reqRes] = await Promise.all([
        supabase
          .from("parking_printers")
          .select("*")
          .eq("parking_lot_id", parkingLotId)
          .eq("is_active", true)
          .order("is_default", { ascending: false })
          .order("created_at", { ascending: true }),
        user
          ? supabase
              .from("printer_config_requests")
              .select("*")
              .eq("parking_lot_id", parkingLotId)
              .eq("employee_id", user.id)
              .order("created_at", { ascending: false })
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (!printersRes.error && printersRes.data) {
        const list = printersRes.data as ParkingPrinter[];
        setPrinters(list);
        if (!requestedPrinterId && list.length > 0) {
          setRequestedPrinterId(list[0].id);
        }
      }
      if (!reqRes.error && reqRes.data) {
        setRequests(reqRes.data as PrinterConfigRequest[]);
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [parkingLotId, requestedPrinterId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadData]);

  useEffect(() => {
    const channel = supabase
      .channel(`printer_req_${parkingLotId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "printer_config_requests",
          filter: `parking_lot_id=eq.${parkingLotId}`,
        },
        () => {
          loadData();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [parkingLotId, loadData]);

  const isPrinterAuthorized = (printer: ParkingPrinter): boolean => {
    if (printer.is_default) return true;
    const now = new Date();
    return requests.some(
      (r) =>
        r.status === "approved" &&
        (r.printer_id === printer.id || r.printer_id === null) &&
        (!r.expires_at || new Date(r.expires_at) > now),
    );
  };

  const hasPendingForPrinter = (printerId: string): boolean => {
    return requests.some(
      (r) =>
        r.status === "pending" &&
        (r.printer_id === printerId || r.printer_id === null),
    );
  };

  const handleRequestPermission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError("");
    setSuccess("");

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) throw new Error("Sesión no válida.");

      const { error: insErr } = await supabase
        .from("printer_config_requests")
        .insert([
          {
            parking_lot_id: parkingLotId,
            employee_id: user.id,
            printer_id: requestedPrinterId || null,
            device_label: deviceLabel.trim() || getDefaultDeviceLabel(),
            request_reason: reason.trim() || null,
            status: "pending",
          },
        ]);

      if (insErr) throw insErr;

      setSuccess(
        "Solicitud enviada. Un administrador debe aprobarla para que puedas usar esa impresora.",
      );
      setReason("");
      await loadData();
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-100 text-indigo-700 rounded-xl">
              <Printer size={20} />
            </div>
            <div>
              <h3 className="font-extrabold text-slate-900 text-base">
                Impresora del Turno
              </h3>
              <p className="text-xs text-slate-500">
                Solo administración puede crear o modificar impresoras.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
              {error}
            </div>
          )}
          {success && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
              {success}
            </div>
          )}

          {loading ? (
            <p className="text-xs text-slate-500 text-center py-6">
              Cargando impresoras disponibles...
            </p>
          ) : printers.length === 0 ? (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 text-center">
              No hay impresoras configuradas en el catálogo del parqueadero. Se
              usará la configuración general del parqueadero.
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Impresoras del Parqueadero
              </p>
              {printers.map((p) => {
                const authorized = isPrinterAuthorized(p);
                const pending = hasPendingForPrinter(p.id);
                const isSelected =
                  selectedPrinterId === p.id ||
                  (!selectedPrinterId && p.is_default);

                return (
                  <div
                    key={p.id}
                    className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                      isSelected
                        ? "border-indigo-400 bg-indigo-50/60"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900">
                          {p.name}
                        </span>
                        {p.is_default && (
                          <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold">
                            Predeterminada
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        {CONNECTION_TYPE_LABELS[p.connection_type]?.label ||
                          p.connection_type}{" "}
                        · {p.paper_width}
                      </p>
                    </div>

                    <div>
                      {authorized ? (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectPrinter(p);
                            onClose();
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 ${
                            isSelected
                              ? "bg-emerald-600 text-white"
                              : "bg-indigo-600 hover:bg-indigo-700 text-white"
                          }`}
                        >
                          <CheckCircle2 size={14} />
                          {isSelected ? "Activa" : "Usar"}
                        </button>
                      ) : pending ? (
                        <span className="px-2.5 py-1 rounded-xl bg-amber-100 text-amber-800 text-[11px] font-bold flex items-center gap-1">
                          <Clock size={12} />
                          Pendiente
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setRequestedPrinterId(p.id)}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
                        >
                          Solicitar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Formulario para solicitar permiso a Administración */}
          <form
            onSubmit={handleRequestPermission}
            className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-3"
          >
            <div className="flex items-start gap-2">
              <ShieldAlert size={18} className="text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-extrabold text-amber-900">
                  Solicitar permiso a Administración
                </p>
                <p className="text-[11px] text-amber-800">
                  Para evitar cambios accidentales, un administrador debe
                  autorizar la impresora que deseas configurar en este equipo.
                </p>
              </div>
            </div>

            {printers.length > 0 && (
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Impresora solicitada
                </label>
                <select
                  value={requestedPrinterId}
                  onChange={(e) => setRequestedPrinterId(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900"
                >
                  {printers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.paper_width})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Nombre de este dispositivo / puesto
              </label>
              <input
                type="text"
                required
                value={deviceLabel}
                onChange={(e) => setDeviceLabel(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Motivo (opcional)
              </label>
              <input
                type="text"
                placeholder="Ej: Cambio de impresora portátil en turno tarde"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Send size={14} />
              {submitting
                ? "Enviando solicitud..."
                : "Enviar Solicitud a Administración"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
