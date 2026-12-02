"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import {
  Printer,
  Plus,
  Trash2,
  Star,
  Check,
  X,
  Bluetooth,
  Usb,
  Wifi,
  Smartphone,
  Monitor,
  ShieldCheck,
  Edit3,
  Clock,
} from "lucide-react";
import {
  CONNECTION_TYPE_LABELS,
  type PaperWidth,
  type ParkingPrinter,
  type PrinterConnectionType,
  printerRecordToSettings,
  printThermalReceipt,
} from "@/lib/thermal-printer";
import { Spinner } from "@/components/ui/Spinner";
import { getErrorMessage } from "@/lib/error";

function getTwentyFourHoursFromNow(): string {
  return new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
}

export interface PrinterConfigRequest {
  id: string;
  parking_lot_id: string;
  employee_id: string;
  printer_id: string | null;
  device_label: string;
  request_reason: string | null;
  status: "pending" | "approved" | "rejected" | "revoked";
  reviewed_by: string | null;
  reviewed_at: string | null;
  expires_at: string | null;
  created_at: string;
  profiles?: { full_name?: string | null; email?: string | null } | null;
  parking_printers?: { name?: string | null; connection_type?: string | null } | null;
}

interface PrinterManagementProps {
  parkingLotId: string;
  parkingLotName?: string;
  nit?: string;
  address?: string;
  phone?: string;
  canManage?: boolean;
}

const emptyForm = {
  name: "",
  connection_type: "rawbt" as PrinterConnectionType,
  paper_width: "58mm" as PaperWidth,
  model: "",
  host: "",
  port: "9100",
  feed_lines: 4,
  auto_cut: false,
  footer_text: "Conserve este recibo\nGracias por su visita",
  show_employee: true,
  show_custom_fields: true,
  is_default: false,
  is_active: true,
};

function ConnectionIcon({ type }: { type: PrinterConnectionType }) {
  switch (type) {
    case "rawbt":
      return <Smartphone size={16} className="text-emerald-600" />;
    case "bluetooth":
      return <Bluetooth size={16} className="text-blue-600" />;
    case "usb":
      return <Usb size={16} className="text-amber-600" />;
    case "network":
      return <Wifi size={16} className="text-indigo-600" />;
    case "thermal_html":
      return <Monitor size={16} className="text-slate-700" />;
    default:
      return <Printer size={16} className="text-slate-500" />;
  }
}

export default function PrinterManagement({
  parkingLotId,
  parkingLotName = "Parqueadero",
  nit,
  address,
  phone,
  canManage = true,
}: PrinterManagementProps) {
  const [printers, setPrinters] = useState<ParkingPrinter[]>([]);
  const [requests, setRequests] = useState<PrinterConfigRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [migrationMissing, setMigrationMissing] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);

  const fetchAll = useCallback(async () => {
    if (!parkingLotId) return;
    setLoading(true);
    setError("");
    try {
      const [printersRes, reqRes] = await Promise.all([
        supabase
          .from("parking_printers")
          .select("*")
          .eq("parking_lot_id", parkingLotId)
          .order("is_default", { ascending: false })
          .order("created_at", { ascending: true }),
        supabase
          .from("printer_config_requests")
          .select(
            "*, profiles:employee_id(full_name, email), parking_printers:printer_id(name, connection_type)",
          )
          .eq("parking_lot_id", parkingLotId)
          .order("created_at", { ascending: false }),
      ]);

      if (printersRes.error) {
        if (
          printersRes.error.code === "42P01" ||
          printersRes.error.message?.includes("does not exist")
        ) {
          setMigrationMissing(true);
          setPrinters([]);
          setRequests([]);
          return;
        }
        throw printersRes.error;
      }

      setMigrationMissing(false);
      setPrinters((printersRes.data as ParkingPrinter[]) || []);
      if (!reqRes.error) {
        setRequests((reqRes.data as PrinterConfigRequest[]) || []);
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [parkingLotId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchAll();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [fetchAll]);

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setShowForm(false);
  };

  const handleEdit = (p: ParkingPrinter) => {
    setForm({
      name: p.name,
      connection_type: p.connection_type,
      paper_width: p.paper_width,
      model: p.model || "",
      host: p.host || "",
      port: p.port ? String(p.port) : "9100",
      feed_lines: p.feed_lines ?? 4,
      auto_cut: Boolean(p.auto_cut),
      footer_text:
        p.footer_text ?? "Conserve este recibo\nGracias por su visita",
      show_employee: p.show_employee ?? true,
      show_custom_fields: p.show_custom_fields ?? true,
      is_default: Boolean(p.is_default),
      is_active: p.is_active ?? true,
    });
    setEditingId(p.id);
    setShowForm(true);
  };

  const handleSavePrinter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || saving) return;
    if (!form.name.trim()) {
      setError("El nombre de la impresora es obligatorio.");
      return;
    }
    if (form.connection_type === "network" && !form.host.trim()) {
      setError("Para conexión por red debes indicar la dirección IP o host.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const shouldBeDefault = form.is_default || printers.length === 0;

      if (shouldBeDefault) {
        await supabase
          .from("parking_printers")
          .update({ is_default: false })
          .eq("parking_lot_id", parkingLotId)
          .eq("is_default", true);
      }

      const payload = {
        parking_lot_id: parkingLotId,
        name: form.name.trim(),
        connection_type: form.connection_type,
        paper_width: form.paper_width,
        model: form.model.trim() || null,
        host: form.connection_type === "network" ? form.host.trim() : null,
        port:
          form.connection_type === "network"
            ? Number(form.port) || 9100
            : null,
        feed_lines: Math.min(10, Math.max(1, Number(form.feed_lines) || 4)),
        auto_cut: form.auto_cut,
        footer_text: form.footer_text,
        show_employee: form.show_employee,
        show_custom_fields: form.show_custom_fields,
        is_default: shouldBeDefault,
        is_active: form.is_active,
        updated_at: new Date().toISOString(),
      };

      if (editingId) {
        const { error: updErr } = await supabase
          .from("parking_printers")
          .update(payload)
          .eq("id", editingId);
        if (updErr) throw updErr;
        setSuccess("Impresora actualizada correctamente.");
      } else {
        const { error: insErr } = await supabase
          .from("parking_printers")
          .insert([{ ...payload, created_by: user?.id || null }]);
        if (insErr) throw insErr;
        setSuccess("Impresora agregada correctamente.");
      }

      resetForm();
      await fetchAll();
      setTimeout(() => setSuccess(""), 3500);
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (printer: ParkingPrinter) => {
    if (!canManage) return;
    try {
      await supabase
        .from("parking_printers")
        .update({ is_default: false })
        .eq("parking_lot_id", parkingLotId)
        .eq("is_default", true);

      const { error: updErr } = await supabase
        .from("parking_printers")
        .update({ is_default: true, is_active: true })
        .eq("id", printer.id);

      if (updErr) throw updErr;
      setSuccess(`"${printer.name}" ahora es la impresora predeterminada.`);
      await fetchAll();
      setTimeout(() => setSuccess(""), 3000);
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    }
  };

  const handleDelete = async (printer: ParkingPrinter) => {
    if (!canManage) return;
    if (
      !window.confirm(
        `¿Seguro que deseas eliminar la impresora "${printer.name}"?`,
      )
    ) {
      return;
    }
    try {
      const { error: delErr } = await supabase
        .from("parking_printers")
        .delete()
        .eq("id", printer.id);
      if (delErr) throw delErr;
      setSuccess("Impresora eliminada.");
      await fetchAll();
      setTimeout(() => setSuccess(""), 3000);
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    }
  };

  const handleTestPrint = (printer: ParkingPrinter) => {
    printThermalReceipt(
      {
        receiptNumber: "PRUEBA-001",
        parkingLotName,
        nit,
        address,
        phone,
        plate: "ABC123",
        vehicleType: "carros",
        entryTime: new Date().toISOString(),
        employeeName: `Prueba (${printer.name})`,
      },
      printerRecordToSettings(printer),
    );
  };

  const handleRequestAction = async (
    req: PrinterConfigRequest,
    action: "approve_perm" | "approve_24h" | "reject" | "revoke" | "delete",
  ) => {
    if (!canManage) return;
    try {
      if (action === "delete") {
        const { error: delErr } = await supabase
          .from("printer_config_requests")
          .delete()
          .eq("id", req.id);
        if (delErr) throw delErr;
      } else {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        const status =
          action === "approve_perm" || action === "approve_24h"
            ? "approved"
            : action === "reject"
              ? "rejected"
              : "revoked";

        const expiresAt =
          action === "approve_24h"
            ? getTwentyFourHoursFromNow()
            : null;

        const { error: updErr } = await supabase
          .from("printer_config_requests")
          .update({
            status,
            reviewed_by: user?.id || null,
            reviewed_at: new Date().toISOString(),
            expires_at: expiresAt,
          })
          .eq("id", req.id);
        if (updErr) throw updErr;
      }
      await fetchAll();
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    }
  };

  if (migrationMissing) {
    return (
      <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm">
        <p className="font-bold">
          Falta aplicar la migración de base de datos para multi-impresoras.
        </p>
        <p className="mt-1 text-xs">
          Ejecuta el archivo{" "}
          <code>
            supabase/migrations/20261130144101_multi_impresoras_y_permisos.sql
          </code>{" "}
          en Supabase para habilitar múltiples impresoras y solicitudes de
          permiso. Mientras tanto, puedes usar la configuración básica inferior.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Printer size={18} className="text-indigo-600" />
            Impresoras del Parqueadero
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Solo administradores y superadministradores pueden agregar, editar o
            eliminar impresoras.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => {
              resetForm();
              setShowForm((prev) => !prev);
            }}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-colors shadow-sm self-start sm:self-auto"
          >
            <Plus size={15} />
            {showForm ? "Cancelar" : "Nueva Impresora"}
          </button>
        )}
      </div>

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

      {/* Formulario de Creación / Edición */}
      {showForm && canManage && (
        <form
          onSubmit={handleSavePrinter}
          className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nombre identificador *
              </label>
              <input
                type="text"
                required
                placeholder="Ej: Caja Principal, Portátil Entrada"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tipo de Conexión *
              </label>
              <select
                value={form.connection_type}
                onChange={(e) =>
                  setForm({
                    ...form,
                    connection_type: e.target.value as PrinterConnectionType,
                  })
                }
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900"
              >
                {Object.entries(CONNECTION_TYPE_LABELS).map(([key, info]) => (
                  <option key={key} value={key}>
                    {info.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                {CONNECTION_TYPE_LABELS[form.connection_type].description}
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Ancho de Papel
              </label>
              <select
                value={form.paper_width}
                onChange={(e) =>
                  setForm({
                    ...form,
                    paper_width: e.target.value as PaperWidth,
                  })
                }
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900"
              >
                <option value="58mm">58 mm (32 columnas - Portátil)</option>
                <option value="80mm">80 mm (48 columnas - Escritorio)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Modelo / Referencia
              </label>
              <input
                type="text"
                placeholder="Ej: Goojprt PT-210, Epson TM-T20"
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900"
              />
            </div>

            {form.connection_type === "network" && (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    IP o Host de Red / Puente *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: 192.168.1.100"
                    value={form.host}
                    onChange={(e) => setForm({ ...form, host: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Puerto
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={65535}
                    value={form.port}
                    onChange={(e) => setForm({ ...form, port: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Líneas de avance al final
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={form.feed_lines}
                onChange={(e) =>
                  setForm({ ...form, feed_lines: Number(e.target.value) || 4 })
                }
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900"
              />
            </div>

            <div className="flex flex-col justify-center gap-2 pt-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.auto_cut}
                  onChange={(e) =>
                    setForm({ ...form, auto_cut: e.target.checked })
                  }
                />
                Corte automático ESC/POS (80mm)
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_default}
                  onChange={(e) =>
                    setForm({ ...form, is_default: e.target.checked })
                  }
                />
                Establecer como impresora predeterminada
              </label>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Texto de Pie de Página
              </label>
              <textarea
                rows={2}
                value={form.footer_text}
                onChange={(e) =>
                  setForm({ ...form, footer_text: e.target.value })
                }
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2 bg-white border border-slate-300 text-slate-700 rounded-xl text-xs font-bold"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold disabled:opacity-60"
            >
              {saving
                ? "Guardando..."
                : editingId
                  ? "Guardar Cambios"
                  : "Registrar Impresora"}
            </button>
          </div>
        </form>
      )}

      {/* Listado de Impresoras */}
      {loading ? (
        <div className="flex justify-center p-6">
          <Spinner size={28} className="text-indigo-600" />
        </div>
      ) : printers.length === 0 ? (
        <div className="p-6 text-center bg-slate-50 border border-dashed border-slate-300 rounded-2xl text-slate-500 text-xs">
          Aún no hay impresoras registradas para este parqueadero. Agrega la
          primera con el botón &quot;Nueva Impresora&quot;.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {printers.map((p) => (
            <div
              key={p.id}
              className={`p-4 rounded-2xl border transition-all ${
                p.is_default
                  ? "bg-indigo-50/50 border-indigo-300"
                  : "bg-white border-slate-200"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-white border border-slate-200">
                    <ConnectionIcon type={p.connection_type} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">
                        {p.name}
                      </span>
                      {p.is_default && (
                        <span className="px-2 py-0.5 bg-indigo-100 text-indigo-700 rounded-full text-[10px] font-extrabold">
                          Predeterminada
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      {CONNECTION_TYPE_LABELS[p.connection_type]?.label ||
                        p.connection_type}{" "}
                      · {p.paper_width}
                    </p>
                    {p.model && (
                      <p className="text-[11px] text-slate-400">
                        Modelo: {p.model}
                      </p>
                    )}
                    {p.connection_type === "network" && p.host && (
                      <p className="text-[11px] text-indigo-600 font-mono">
                        {p.host}:{p.port || 9100}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleTestPrint(p)}
                  className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold flex items-center gap-1"
                >
                  <Printer size={12} />
                  Probar
                </button>

                {canManage && !p.is_default && (
                  <button
                    type="button"
                    onClick={() => handleSetDefault(p)}
                    className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-lg text-[11px] font-bold flex items-center gap-1"
                  >
                    <Star size={12} />
                    Predeterminada
                  </button>
                )}

                {canManage && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleEdit(p)}
                      className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-[11px] font-bold flex items-center gap-1"
                    >
                      <Edit3 size={12} />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p)}
                      className="px-2.5 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg text-[11px] font-bold flex items-center gap-1 ml-auto"
                    >
                      <Trash2 size={12} />
                      Eliminar
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Solicitudes de permiso de empleados */}
      <div className="border-t border-slate-200 pt-5 space-y-3">
        <div>
          <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <ShieldCheck size={17} className="text-emerald-600" />
            Solicitudes de Empleados para Configurar Impresora
          </h4>
          <p className="text-xs text-slate-500 mt-0.5">
            Cuando un empleado necesita vincular o cambiar su impresora en un
            dispositivo, debe esperar la aprobación de la administración.
          </p>
        </div>

        {requests.length === 0 ? (
          <p className="text-xs text-slate-500 bg-slate-50 p-4 rounded-xl border border-slate-200 text-center">
            No hay solicitudes de configuración de impresora registradas.
          </p>
        ) : (
          <div className="space-y-2">
            {requests.map((req) => (
              <div
                key={req.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-slate-900">
                      {req.profiles?.full_name ||
                        req.profiles?.email ||
                        "Empleado"}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        req.status === "approved"
                          ? "bg-emerald-100 text-emerald-700"
                          : req.status === "pending"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-red-100 text-red-700"
                      }`}
                    >
                      {req.status === "approved"
                        ? "Aprobado"
                        : req.status === "pending"
                          ? "Pendiente"
                          : req.status === "rejected"
                            ? "Rechazado"
                            : "Revocado"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Equipo: <span className="font-semibold">{req.device_label}</span>
                    {req.parking_printers?.name && (
                      <>
                        {" "}
                        · Impresora solicitada:{" "}
                        <span className="font-semibold">
                          {req.parking_printers.name}
                        </span>
                      </>
                    )}
                  </p>
                  {req.request_reason && (
                    <p className="text-[11px] text-slate-500">
                      Motivo: {req.request_reason}
                    </p>
                  )}
                  {req.expires_at && req.status === "approved" && (
                    <p className="text-[11px] text-amber-700 flex items-center gap-1">
                      <Clock size={11} />
                      Vence: {new Date(req.expires_at).toLocaleString("es-CO")}
                    </p>
                  )}
                </div>

                {canManage && (
                  <div className="flex flex-wrap gap-1.5">
                    {req.status !== "approved" && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            handleRequestAction(req, "approve_perm")
                          }
                          className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1"
                        >
                          <Check size={12} />
                          Aprobar
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleRequestAction(req, "approve_24h")
                          }
                          className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold"
                        >
                          24h
                        </button>
                      </>
                    )}
                    {req.status === "pending" && (
                      <button
                        type="button"
                        onClick={() => handleRequestAction(req, "reject")}
                        className="px-2.5 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1"
                      >
                        <X size={12} />
                        Rechazar
                      </button>
                    )}
                    {req.status === "approved" && (
                      <button
                        type="button"
                        onClick={() => handleRequestAction(req, "revoke")}
                        className="px-2.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[11px] font-bold"
                      >
                        Revocar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRequestAction(req, "delete")}
                      className="p-1.5 text-slate-400 hover:text-red-600"
                      title="Eliminar registro"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
