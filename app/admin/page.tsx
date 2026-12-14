"use client";
import AdminDeviceManagement from "./DeviceManagement";
import {
  Bell
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

import styles from "./admin.module.css";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { createUser } from "@/app/actions/auth";
import {
  UserPlus,
  LogOut,
  Settings,
  Users,
  DollarSign,
  LayoutDashboard,
  History,
  Menu,
  X,
  Plus,
  Trash2,
  CheckCircle2,
  Home,
  Car,
  MonitorSmartphone,
  Upload,
  Camera,
  Wallet,
  ChevronDown,
  Printer
} from "lucide-react";
import {
  DEFAULT_PRINTER_SETTINGS,
  PrinterSettings,
  resolvePrinterSettings,
  printThermalReceipt,
} from "@/lib/thermal-printer";
import PrinterManagement from "@/components/printers/PrinterManagement";
import Link from "next/link";
import { useRouter } from "next/navigation";
import TariffSettings from "./TariffSettings";
import SpecialTariffs from "./SpecialTariffs";
import AdminHistory from "./AdminHistory";
import CashClosuresHistory from "./CashClosuresHistory";
import CashMinorManagement from "./CashMinorManagement";
import ManualEntry from "./ManualEntry";
import CustomRoles from "./CustomRoles";
import PrivateParking from "./PrivateParking";
import Blacklist from "./Blacklist";
import MonthlySubscribers from "./MonthlySubscribers";
import VehicleInspectionsHistory from "../employee/VehicleInspectionsHistory";
import EmployeeManagement from "./EmployeeManagement";
import EmployeeLogs from "./EmployeeLogs";
import ReportsTab from "./ReportsTab";
import {
  FileEdit,
  Shield,
  Activity,
  Tag,
  BarChart2,
  AlertTriangle,
  ArrowRight
} from "lucide-react";
import { sanitizeInput } from "@/lib/sanitize";
import type { PricingSettings } from "@/lib/pricing";
import {
  ResponsiveContainer,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  Bar,
} from "recharts";

import { Spinner } from "@/components/ui/Spinner";
import { DemoViewSwitcher } from "@/components/ui/DemoViewSwitcher";
import { SuccessMessage } from "@/components/ui/SuccessMessage";
import { ImageCropper } from "@/components/ui/ImageCropper";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  GripVertical,
  ArrowUp,
  ArrowDown
} from "lucide-react";
import { getErrorMessage } from "@/lib/error";
import { cashDate, fetchCashSummary, isCountedInCash } from "@/lib/cash";


function SortableItem({ id, children }: { id: string; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id });
  const style = { transform: CSS.Transform.toString(transform), transition };
  return <div ref={setNodeRef} style={style} {...attributes} {...listeners}>{children}</div>;
}

const adminNavGroups = [
  {
    id: "inicio",
    label: "Inicio",
    items: [
      { id: "dashboard", label: "Resumen", icon: LayoutDashboard },
      { id: "history", label: "Historial", icon: History },
    ],
  },
  {
    id: "finanzas",
    label: "Finanzas y operación",
    items: [
      { id: "cash_closures", label: "Caja", icon: Wallet },
      { id: "reports", label: "Reportes", icon: BarChart2 },
      { id: "manual_entry", label: "Ingreso forzado", icon: FileEdit },
    ],
  },
  {
    id: "gestion",
    label: "Gestión del parqueadero",
    items: [
      { id: "tariffs", label: "Tarifas", icon: DollarSign },
      { id: "special_tariffs", label: "Tarifas especiales", icon: Tag },
      { id: "private_parking", label: "Privados", icon: Home },
      { id: "subscribers", label: "Abonados", icon: Users },
      { id: "blacklist", label: "Lista negra", icon: Shield },
    ],
  },
  {
    id: "equipo",
    label: "Equipo y dispositivos",
    items: [
      { id: "employees", label: "Operarios", icon: Users },
      { id: "roles", label: "Roles", icon: Shield },
      { id: "employee_logs", label: "Registro de turnos", icon: Activity },
      { id: "devices", label: "Equipos", icon: MonitorSmartphone },
      { id: "inspections", label: "Revista", icon: Camera },
    ],
  },
  {
    id: "sistema",
    label: "Sistema",
    items: [
      { id: "settings", label: "Configuración", icon: Settings },
    ],
  },
];

export default function AdminPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("dashboard"); // dashboard, settings, tariffs, employees
  const [expandedNavGroup, setExpandedNavGroup] = useState("inicio");
  const [cashMinorRefreshKey, setCashMinorRefreshKey] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const savedTab = sessionStorage.getItem("adminActiveTab");
      const restoredTab = savedTab === "cash_minor" ? "cash_closures" : savedTab;
      const savedGroup = adminNavGroups.find((group) =>
        group.items.some((item) => item.id === restoredTab),
      );
      if (savedTab && savedGroup) {
        setActiveTab(restoredTab!);
        setExpandedNavGroup(savedGroup.id);
      }
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  const handleTabChange = (tab: string) => {
    setActiveTab(tab);
    sessionStorage.setItem('adminActiveTab', tab);
    const activeGroup = adminNavGroups.find((group) =>
      group.items.some((item) => item.id === tab),
    );
    if (activeGroup) setExpandedNavGroup(activeGroup.id);
  };
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [pendingDevicesCount, setPendingDevicesCount] = useState(0);
  const [showDeviceAlert, setShowDeviceAlert] = useState(false);
  const [parkingLot, setParkingLot] = useState<any>(null);
  const [todayStats, setTodayStats] = useState({ vehicles: 0, revenue: 0 });
  const [currentOccupancy, setCurrentOccupancy] = useState(0);
  const [expiringSubscribers, setExpiringSubscribers] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [customRoles, setCustomRoles] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [cropImageSrc, setCropImageSrc] = useState<string | null>(null);
  const [success, setSuccess] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [demoModeExpiresAt, setDemoModeExpiresAt] = useState<string | null>(null);
  const [isDemoTestMode, setIsDemoTestMode] = useState(false);

  // Settings states
  const [capacity, setCapacity] = useState("");
  const [showRevenue, setShowRevenue] = useState(false);
  const [allowedVehicles, setAllowedVehicles] = useState<string[]>([]);
  const [customFields, setCustomFields] = useState<
    { name: string; required: boolean }[]
  >([]);
  const [privateCustomFields, setPrivateCustomFields] = useState<
    { name: string; required: boolean; visible: boolean; is_main?: boolean }[]
  >([]);
  const [parkingSettings, setParkingSettings] = useState<{
    autoPrint: boolean;
    confirmEntry: boolean;
    showNotes: boolean;
    requirePhoto?: boolean;
    auto_send_whatsapp?: boolean;
    printer?: PrinterSettings;
    pricing?: PricingSettings;
  }>({
    autoPrint: false,
    confirmEntry: true,
    showNotes: false,
    requirePhoto: false,
    auto_send_whatsapp: false,
    printer: DEFAULT_PRINTER_SETTINGS,
    pricing: {
      pricing_mode: "fixed_shifts",
      free_hours: 3,
      block_hours: 12,
      block_grace_variant: "recurring",
      night_minimum_same_day: false,
    },
  });
  const [showSqlAlert, setShowSqlAlert] = useState(false);

  // Employee creation states
  const [newEmployee, setNewEmployee] = useState({
    username: "",
    password: "",
    customRoleId: "",
  });
  const [isCreatingEmployee, setIsCreatingEmployee] = useState(false);
  const [isUpdatingSettings, setIsUpdatingSettings] = useState(false);

  const vehicleTypes = [
    "motos",
    "carros",
    "bicicletas",
    "camionetas",
    "camiones",
  ];

  const fetchParkingLot = useCallback(async (id: string) => {
    const { data } = await supabase
      .from("parking_lots")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (data) {
      setParkingLot(data);
      setCapacity(data.capacity?.toString() || "");
      setShowRevenue(data.show_revenue || false);
      setAllowedVehicles(data.allowed_vehicles || []);
      setCustomFields(data.custom_fields || []);
      setPrivateCustomFields(data.private_custom_fields || []);
      setParkingSettings({
        autoPrint: data.settings?.autoPrint ?? false,
        confirmEntry: data.settings?.confirmEntry ?? true,
        showNotes: data.settings?.showNotes ?? false,
        requirePhoto: data.settings?.requirePhoto ?? false,
        auto_send_whatsapp: data.settings?.auto_send_whatsapp ?? false,
        printer: resolvePrinterSettings(data.settings?.printer),
        pricing: {
          pricing_mode: data.settings?.pricing?.pricing_mode ?? "fixed_shifts",
          free_hours: data.settings?.pricing?.free_hours ?? 3,
          block_hours: data.settings?.pricing?.block_hours ?? 12,
          block_grace_variant:
            data.settings?.pricing?.block_grace_variant ?? "recurring",
          night_minimum_same_day:
            data.settings?.pricing?.night_minimum_same_day ?? false,
        },
      });
    }
  }, []);

  const [currentShiftRevenue, setCurrentShiftRevenue] = useState(0);
  const [shiftWithdrawals, setShiftWithdrawals] = useState(0);
  const [weeklyStats, setWeeklyStats] = useState<
    { date: string; amount: number }[]
  >([]);

  const [statPeriod, setStatPeriod] = useState<"7days" | "30days">("7days");

  // Need to extract fetch stats logic to make it respect period without refetching employees
  const fetchStats = useCallback(
    async (parkingLotId: string, period: "7days" | "30days") => {
      let periodDays = period === "7days" ? 7 : 30;
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - periodDays);
      const { data: periodData } = await supabase
        .from("parking_sessions")
        .select("exit_time, cash_recorded_at, total_charged, include_in_cash, status, extra_data")
        .eq("parking_lot_id", parkingLotId)
        .eq("status", "completed")
        .gte("cash_recorded_at", pastDate.toISOString());

      if (periodData) {
        const dailyMap: Record<string, number> = {};
        periodData.filter(isCountedInCash).forEach((s) => {
          const moment = cashDate(s);
          if (!moment) return;
          const exitTime = new Date(moment);
          const dateKey = `${exitTime.getFullYear()}-${String(exitTime.getMonth() + 1).padStart(2, "0")}-${String(exitTime.getDate()).padStart(2, "0")}`;

          dailyMap[dateKey] =
            (dailyMap[dateKey] || 0) + (Number(s.total_charged) || 0);
        });

        // Ordenamos las fechas correctamente (YYYY-MM-DD)
        const sortedDates = Object.keys(dailyMap).sort((a, b) => a.localeCompare(b));

        const statsArray = sortedDates.map((dateKey) => {
          // Parse date back for display
          const [year, month, day] = dateKey.split("-");
          const dateObj = new Date(Number(year), Number(month) - 1, Number(day));
          const displayDate = dateObj.toLocaleDateString("es-CO", { day: "numeric", month: "short" });

          return {
            date: displayDate,
            amount: dailyMap[dateKey],
          };
        });

        setWeeklyStats(statsArray);
      }
    },
    [],
  );

  const fetchTodayStats = useCallback(async (parkingLotId: string) => {
    // Fetch today stats for total vehicles (all day, irrespective of closure)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const { count: todayVehiclesCount } = await supabase
      .from("parking_sessions")
      .select("id", { count: "exact", head: true })
      .eq("parking_lot_id", parkingLotId)
      .gte("entry_time", today.toISOString());

    // Ocupación actual: vehículos activos
    try {
      const { count: activeCount } = await supabase
        .from("parking_sessions")
        .select("id", { count: "exact", head: true })
        .eq("parking_lot_id", parkingLotId)
        .eq("status", "active");
      setCurrentOccupancy(activeCount || 0);
    } catch (e) {
      console.error("Error al obtener ocupación actual", e);
    }

    // Abonados que vencen en los próximos 7 días o ya vencidos
    try {
      const proximo = new Date();
      proximo.setDate(proximo.getDate() + 7);
      const { data: subsData } = await supabase
        .from("monthly_subscribers")
        .select("id, plate, owner_name, end_date")
        .eq("parking_lot_id", parkingLotId)
        .lte("end_date", proximo.toISOString().split("T")[0])
        .order("end_date", { ascending: true })
        .limit(5);
      setExpiringSubscribers(subsData || []);
    } catch (e) {
      console.error("Error al obtener abonados por vencer", e);
    }

    // Recaudo de la caja abierta: lo calcula la base de datos con la misma
    // regla que usa el cierre y el reporte.
    try {
      const summary = await fetchCashSummary(parkingLotId);
      setCurrentShiftRevenue(summary.revenue);
      setShiftWithdrawals(summary.withdrawals);
      setTodayStats((prev) => ({
        ...prev,
        vehicles: todayVehiclesCount || 0,
        revenue: summary.revenue,
      }));
    } catch (err) {
      console.error("No se pudo calcular la caja actual", err);
      setTodayStats((prev) => ({ ...prev, vehicles: todayVehiclesCount || 0 }));
    }
  }, []);

  const fetchEmployees = useCallback(
    async (parkingLotId: string) => {
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name, email, role, parking_lot_id, created_at")
        .eq("parking_lot_id", parkingLotId)
        .eq("role", "employee");
      if (data) {
        setEmployees(data);
      }

      await fetchTodayStats(parkingLotId);
      await fetchStats(parkingLotId, statPeriod);

      setLoading(false);
    },
    [fetchStats, statPeriod, fetchTodayStats],
  );

  const fetchPendingDevicesCount = useCallback(async (parkingLotId: string) => {
    try {
      const { count, error } = await supabase
        .from("device_approvals")
        .select("*", { count: "exact", head: true })
        .eq("parking_lot_id", parkingLotId)
        .eq("status", "pending");

      if (error) throw error;
      setPendingDevicesCount(count || 0);
    } catch (err: unknown) {
      console.error("Error fetching pending devices count:", getErrorMessage(err));
    }
  }, []);

  const checkUser = useCallback(async () => {
    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();
      if (sessionError) {
        console.error("Error verifying admin session:", sessionError);
        setError("No se pudo verificar la sesión por un problema de conexión. Intenta actualizar el panel.");
        setLoading(false);
        return;
      }
      if (!session) {
        router.replace("/login");
        return;
      }

      let profile = null;
      let profileError = null;

      const { data: profileWithLots, error: errWithLots } = await supabase
        .from("profiles")
        .select("*, parking_lots(*, subscription_plans(*))")
        .eq("id", session.user.id)
        .single();

      if (
        errWithLots &&
        (errWithLots.message.includes("is_suspended") ||
          errWithLots.message.includes("subscription_end_date"))
      ) {
        // Fallback selection picking only fields that exist originally
        const { data: fallbackProfile, error: errFallback } = await supabase
          .from("profiles")
          .select(
            "*, parking_lots(id, name, nit, address, capacity, allowed_vehicles, show_revenue, created_at)",
          )
          .eq("id", session.user.id)
          .single();

        profile = fallbackProfile;
        profileError = errFallback;
      } else {
        profile = profileWithLots;
        profileError = errWithLots;
      }

      if (profileError) {
        console.error("Error loading admin profile:", profileError);
        setError("No se pudo cargar el perfil. Revisa tu conexión e intenta actualizar el panel.");
        setLoading(false);
        return;
      }
      const demoModeActive =
        profile?.role === "employee" &&
        profile?.test_mode_enabled === true &&
        profile?.parking_lots?.is_demo === true &&
        (!profile?.test_mode_expires_at ||
          new Date(profile.test_mode_expires_at).getTime() > Date.now());
      if (profile?.role !== "admin" && !demoModeActive) {
        router.replace("/");
        return;
      }
      if (demoModeActive) {
        setIsDemoTestMode(true);
        setDemoModeExpiresAt(profile.test_mode_expires_at || null);
      }

      if (profile.parking_lots && profile.parking_lots.is_suspended) {
        await supabase.auth.signOut();
        router.replace("/login?error=suspended");
        return;
      }

      const subEnd = profile.parking_lots?.subscription_end_date;
      if (subEnd && new Date(subEnd) < new Date()) {
        await supabase.auth.signOut();
        router.replace("/login?error=expired");
        return;
      }

      fetchParkingLot(profile.parking_lot_id);
      fetchEmployees(profile.parking_lot_id);
      fetchPendingDevicesCount(profile.parking_lot_id);
      setAdminEmail(profile.email || "");
    } catch (err) {
      console.error("Error checking user:", err);
      setError(`No se pudo verificar el acceso: ${getErrorMessage(err)}`);
      setLoading(false);
    }
  }, [
    router,
    fetchParkingLot,
    fetchEmployees,
    fetchPendingDevicesCount,
    setDemoModeExpiresAt,
    setIsDemoTestMode,
  ]);

  const handleLogout = async () => {
    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;
      router.replace("/");
    } catch (err: unknown) {
      console.error("Error signing out admin:", err);
      setError(`No se pudo cerrar la sesión: ${getErrorMessage(err)}`);
    }
  };


  useEffect(() => {
    // Verifica la sesión y carga los datos iniciales del panel administrativo.
    const timer = window.setTimeout(() => {
      void checkUser();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [checkUser]);

  // Realtime: sesiones de parqueo (estadísticas del día)
  useEffect(() => {
    if (!parkingLot?.id) return;

    const channel = supabase
      .channel("public:parking_sessions:admin_dashboard")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "parking_sessions",
          filter: `parking_lot_id=eq.${parkingLot.id}`,
        },
        () => {
          fetchTodayStats(parkingLot.id);
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [parkingLot?.id, fetchTodayStats]);

  // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // Realtime: dispositivos pendientes de aprobación
  // Cuando un empleado inicia sesión en un dispositivo nuevo,
  // el admin recibe una notificación inmediata sin refrescar.
  // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  useEffect(() => {
    if (!parkingLot?.id) return;

    const deviceChannel = supabase
      .channel(`device_approvals:admin:${parkingLot.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "device_approvals",
          filter: `parking_lot_id=eq.${parkingLot.id}`,
        },
        (payload) => {
          // Solo nos interesan los nuevos dispositivos en estado pendiente
          if (payload.new && (payload.new as any).status === "pending") {
            setPendingDevicesCount((prev) => prev + 1);
            setShowDeviceAlert(true);
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "device_approvals",
          filter: `parking_lot_id=eq.${parkingLot.id}`,
        },
        () => {
          // Refrescar el conteo cuando cambia el estado de algún dispositivo
          fetchPendingDevicesCount(parkingLot.id);
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(deviceChannel);
    };
  }, [parkingLot?.id, fetchPendingDevicesCount]);


  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        setError("El logo no debe superar los 2MB");
        setTimeout(() => setError(""), 3000);
        return;
      }

      const reader = new FileReader();
      reader.onloadend = () => {
        setCropImageSrc(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCropComplete = (croppedImageBase64: string) => {
    if (parkingLot) {
      setParkingLot({ ...parkingLot, logo_url: croppedImageBase64 });
    }
    setCropImageSrc(null);
  };


  const handleUpdateSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUpdatingSettings) return;
    setIsUpdatingSettings(true);
    setError("");
    setSuccess("");

    if (!parkingLot) {
      setIsUpdatingSettings(false);
      return;
    }

    const updateData = {
      capacity: parseInt(capacity),
      show_revenue: showRevenue,
      allowed_vehicles: allowedVehicles,
      custom_fields: customFields,
      private_custom_fields: privateCustomFields,
      settings: parkingSettings,
      entry_grace_period_mins: parkingLot?.entry_grace_period_mins ?? 0,
      shift_grace_period_mins: parkingLot?.shift_grace_period_mins ?? 15,
      logo_url: parkingLot?.logo_url ?? "",
    };

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const response = await fetch("/api/parking-lots/update", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session?.access_token}`,
        },
        body: JSON.stringify({
          parkingLotId: parkingLot.id,
          updateData,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        if (
          result.error?.includes("settings") &&
          result.error?.includes("does not exist")
        ) {
          setShowSqlAlert(true);
          setError(
            "Falta una configuración en la base de datos para guardar estas preferencias.",
          );
        } else {
          setError(result.error || "Error al actualizar configuración");
        }
      } else {
        setSuccess("Configuración actualizada exitosamente");
        setTimeout(() => setSuccess(""), 3000);
      }
    } catch (err: unknown) {
      setError("Error de red al actualizar configuración: " + getErrorMessage(err));
    }
    setIsUpdatingSettings(false);
  };

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreatingEmployee) return;
    setIsCreatingEmployee(true);
    setError("");
    setSuccess("");

    const trimmedUsername = newEmployee.username.trim();
    if (!trimmedUsername || !newEmployee.password) {
      setError("Todos los campos son obligatorios");
      setIsCreatingEmployee(false);
      return;
    }

    try {
      const sanitizedUsername = sanitizeInput(
        trimmedUsername.toLowerCase(),
      );
      const email = `${sanitizedUsername}@parkingapp.local`;

      // Validar que el email no exista en profiles
      const { data: existingProfile } = await supabase
        .from("profiles")
        .select("id")
        .eq("email", email.trim())
        .maybeSingle();

      if (existingProfile) {
        setError("Este email ya está registrado en el sistema. Intenta con otro correo.");
        setIsCreatingEmployee(false);
        return;
      }

      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const result = await createUser(
        email.trim(),
        newEmployee.password,
        "employee",
        parkingLot.id,
        newEmployee.customRoleId || undefined,
        token,
      );

      if (!result.success) throw new Error(result.error || "Error al crear usuario");

      setSuccess("Usuario creado exitosamente");
      setNewEmployee({ username: "", password: "", customRoleId: "" });
      await fetchEmployees(parkingLot.id);
      setTimeout(() => setSuccess(""), 3000);
    } catch (err: unknown) {
      const message = getErrorMessage(err) || "Error al crear usuario";

      if (message.includes("already registered") || message.includes("already exists")) {
        setError("Este usuario ya existe en autenticación. Por favor, elige otro correo.");
      } else if (message.includes("invalid email")) {
        setError("El formato del email no es válido.");
      } else if (message.includes("password")) {
        setError("La contraseña es muy débil. Debe tener al menos 6 caracteres.");
      } else {
        setError(`Error de red o servidor: ${message}`);
      }
    } finally {
      setIsCreatingEmployee(false);
    }
  };

  const toggleVehicleType = (type: string) => {
    if (allowedVehicles.includes(type)) {
      setAllowedVehicles(allowedVehicles.filter((v) => v !== type));
    } else {
      setAllowedVehicles([...allowedVehicles, type]);
    }
  };

  const addCustomField = () => {
    setCustomFields([...customFields, { name: "", required: false }]);
  };

  const updateCustomField = (
    index: number,
    key: "name" | "required",
    value: any,
  ) => {
    const newFields = [...customFields];
    if (key === "name" && typeof value === "string") {
      newFields[index] = { ...newFields[index], [key]: sanitizeInput(value) };
    } else {
      newFields[index] = { ...newFields[index], [key]: value };
    }
    setCustomFields(newFields);
  };

  const removeCustomField = (index: number) => {
    setCustomFields(customFields.filter((_, i) => i !== index));
  };

  const moveCustomField = (index: number, direction: 'up' | 'down') => {
    const newFields = [...customFields];
    if (direction === 'up' && index > 0) {
      [newFields[index - 1], newFields[index]] = [newFields[index], newFields[index - 1]];
    } else if (direction === 'down' && index < newFields.length - 1) {
      [newFields[index + 1], newFields[index]] = [newFields[index], newFields[index + 1]];
    }
    setCustomFields(newFields);
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleCustomFieldsDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setCustomFields((items: any[]) => {
        const oldIndex = items.findIndex((i, idx) => `cf-${idx}` === active.id);
        const newIndex = items.findIndex((i, idx) => `cf-${idx}` === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  };

  const handlePrivateCustomFieldsDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setPrivateCustomFields((items: any[]) => {
        const oldIndex = items.findIndex((i, idx) => `pcf-${idx}` === active.id);
        const newIndex = items.findIndex((i, idx) => `pcf-${idx}` === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  };

  const addPrivateCustomField = () => {
    setPrivateCustomFields([
      ...privateCustomFields,
      { name: "", required: false, visible: true, is_main: false },
    ]);
  };

  const updatePrivateCustomField = (
    index: number,
    key: "name" | "required" | "visible",
    value: any,
  ) => {
    const newFields = [...privateCustomFields];
    if (key === "name" && typeof value === "string") {
      newFields[index] = { ...newFields[index], [key]: sanitizeInput(value) };
    } else {
      newFields[index] = { ...newFields[index], [key]: value };
    }
    setPrivateCustomFields(newFields);
  };

  const removePrivateCustomField = (index: number) => {
    setPrivateCustomFields(privateCustomFields.filter((_, i) => i !== index));
  };

  const movePrivateCustomField = (index: number, direction: 'up' | 'down') => {
    const newFields = [...privateCustomFields];
    if (direction === 'up' && index > 0) {
      [newFields[index - 1], newFields[index]] = [newFields[index], newFields[index - 1]];
    } else if (direction === 'down' && index < newFields.length - 1) {
      [newFields[index + 1], newFields[index]] = [newFields[index], newFields[index + 1]];
    }
    setPrivateCustomFields(newFields);
  };

  const updatePrivateCustomFieldIsMain = (index: number) => {
    const newFields = privateCustomFields.map((field, idx) => ({
        ...field,
        is_main: idx === index
    }));
    setPrivateCustomFields(newFields);
  };

  if (loading)
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center gap-4 bg-slate-50">
        <div className="p-5 rounded-2xl bg-indigo-50 border border-indigo-200">
          <Settings size={36} className="text-indigo-600" />
        </div>
        <div className="text-center">
          <p className="font-bold text-lg text-slate-900">Cargando panel de administración</p>
          <p className="text-sm mt-1 text-slate-600">Un momento por favor...</p>
        </div>
        <Spinner size={24} className="text-indigo-600" />
      </div>
    );

  return (
    <div className={`${styles.container} native-safe-area-root`}>

      {/* â”€â”€ Banner de alerta: nuevo dispositivo pendiente (Realtime) â”€â”€ */}
      {isDemoTestMode && (
        <div className="native-safe-area-floating fixed right-6 top-4 z-[80] hidden md:block">
          <DemoViewSwitcher expiresAt={demoModeExpiresAt} />
        </div>
      )}
      <AnimatePresence>
        {showDeviceAlert && pendingDevicesCount > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -60 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -60 }}
            transition={{ type: "spring", stiffness: 300, damping: 28 }}
            className="native-safe-area-floating fixed top-4 left-1/2 -translate-x-1/2 z-[9999] w-[calc(100%-2rem)] max-w-md"
          >
            <div
              className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-white border border-amber-300 shadow-xl"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-amber-100 border border-amber-300">
                  <Bell size={18} className="text-amber-700" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {pendingDevicesCount} dispositivo{pendingDevicesCount !== 1 ? "s" : ""} pendiente{pendingDevicesCount !== 1 ? "s" : ""}
                  </p>
                  <p className="text-xs text-slate-600">Un empleado solicita acceso desde un equipo nuevo</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => { handleTabChange("devices"); setShowDeviceAlert(false); }}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold transition-all bg-amber-500 hover:bg-amber-600 text-white"
                >
                  Revisar
                </button>
                <button
                  onClick={() => setShowDeviceAlert(false)}
                  className="p-1.5 rounded-xl transition-colors text-slate-400 hover:text-slate-700"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Mobile Top Header */}
      <div className={`${styles.mobileHeader} native-safe-area-header`}>
        <div className={styles.mobileHeaderTitle}>
          <Settings size={24} className="text-slate-800" />
          <span className="truncate">Panel Admin</span>
        </div>
        <div className="flex items-center gap-3">
          {isDemoTestMode && <DemoViewSwitcher expiresAt={demoModeExpiresAt} />}
          <button
            onClick={() => handleTabChange("devices")}
            className="p-3 relative text-slate-500 hover:text-indigo-600 transition-colors"
          >
            <Bell size={24} />
            {pendingDevicesCount > 0 && (
              <span className="absolute top-2 right-2 flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
              </span>
            )}
          </button>
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="p-3"
          >
            {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>

      {/* Sidebar Overlay for Mobile */}
      {isMobileMenuOpen && (
        <div
          className={styles.overlay}
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div
        className={`${styles.sidebar} native-safe-area-sidebar ${isMobileMenuOpen ? styles.sidebarOpen : styles.sidebarClosed}`}
      >
        <div className={`${styles.sidebarHeader} native-safe-area-sidebar-header`}>
          <div className={styles.sidebarHeaderTitle}>
            <Settings size={28} className="text-slate-800" />
            <span>Admin</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                handleTabChange("devices");
                setIsMobileMenuOpen(false);
              }}
              className="p-2 hidden md:block relative text-slate-500 hover:text-indigo-600 transition-colors"
            >
              <Bell size={24} />
              {pendingDevicesCount > 0 && (
                <span className="absolute top-1 right-1 flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
                </span>
              )}
            </button>
            <button
              className="md:hidden text-slate-400 hover:text-slate-900"
              onClick={() => setIsMobileMenuOpen(false)}
            >
              <X size={24} />
            </button>
          </div>
        </div>
        <div className={styles.sidebarLotInfo}>
          <p className={styles.sidebarLotLabel}>
            Parqueadero
          </p>
          <p className={styles.sidebarLotName}>
            {parkingLot?.name}
          </p>
        </div>
        <nav className={styles.nav} aria-label="Navegación administrativa">
          {adminNavGroups.map((group) => {
            const isExpanded = expandedNavGroup === group.id;
            const containsActiveTab = group.items.some(
              (item) => item.id === activeTab,
            );

            return (
              <section className={styles.navGroup} key={group.id}>
                <button
                  type="button"
                  className={`${styles.navGroupToggle} ${containsActiveTab ? styles.navGroupActive : ""}`}
                  aria-expanded={isExpanded}
                  aria-controls={`admin-nav-${group.id}`}
                  onClick={() =>
                    setExpandedNavGroup(isExpanded ? "" : group.id)
                  }
                >
                  <span>{group.label}</span>
                  <ChevronDown
                    size={16}
                    className={`${styles.navGroupChevron} ${isExpanded ? styles.navGroupChevronOpen : ""}`}
                  />
                </button>
                <div
                  className={styles.navGroupItems}
                  id={`admin-nav-${group.id}`}
                  hidden={!isExpanded}
                >
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-current={isActive ? "page" : undefined}
                        onClick={() => {
                          handleTabChange(item.id);
                          setIsMobileMenuOpen(false);
                        }}
                        className={`${styles.navItem} ${isActive ? styles.navItemActive : ""}`}
                      >
                        <Icon size={19} />
                        <span className="font-bold whitespace-nowrap text-left">
                          {item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </nav>

        <div className={`${styles.logoutContainer} native-safe-area-logout`}>
          <button
            type="button"
            onClick={handleLogout}
            className={styles.logoutButton}
          >
            <LogOut size={20} />
            <span className="font-bold">Cerrar Sesión</span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className={`${styles.mainContent} native-safe-area-content`}>
        <div className={styles.contentWrapper}>
          {error && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-700 rounded-3xl flex items-center gap-3">
              <X size={20} className="flex-shrink-0" />
              <p>{error}</p>
            </div>
          )}

          {success && <SuccessMessage message={success} />}

          {cropImageSrc && (
            <ImageCropper
              imageSrc={cropImageSrc}
              onCropComplete={handleCropComplete}
              onCancel={() => setCropImageSrc(null)}
            />
          )}

          {/* TAB: DASHBOARD / HISTORIAL */}
          {activeTab === "dashboard" && parkingLot && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-6">
              {/* Tarjetas de Estadísticas Principales */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {/* 1. Vehículos Hoy */}
                <div className={`${styles.card} flex items-center gap-4`}>
                  <div className={`${styles.statIconContainer} ${styles.statIconPrimary}`}>
                    <Car size={32} />
                  </div>
                  <div>
                    <h3 className={styles.cardTitle}>
                      Vehículos Hoy
                    </h3>
                    <p className={styles.cardValue}>
                      {todayStats.vehicles}
                    </p>
                    <p className="text-[11px] font-semibold text-slate-400 mt-0.5">
                      Ingresos registrados hoy
                    </p>
                  </div>
                </div>

                {/* 2. Ocupación Actual en Tiempo Real */}
                <div className={`${styles.card} flex flex-col justify-between`}>
                  <div className="flex items-center gap-4">
                    <div className={`${styles.statIconContainer} ${
                      Number(capacity) > 0 && (currentOccupancy / Number(capacity)) >= 0.9
                        ? "bg-red-50 text-red-600 border border-red-200"
                        : Number(capacity) > 0 && (currentOccupancy / Number(capacity)) >= 0.75
                        ? "bg-amber-50 text-amber-600 border border-amber-200"
                        : "bg-indigo-50 text-indigo-600 border border-indigo-200"
                    }`}>
                      <Activity size={32} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className={styles.cardTitle}>
                        En Parqueadero Ahora
                      </h3>
                      <div className="flex items-baseline gap-2">
                        <p className={styles.cardValue}>
                          {currentOccupancy}
                        </p>
                        {capacity && Number(capacity) > 0 && (
                          <span className="text-xs font-bold text-slate-400">
                            / {capacity} cupos
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  {capacity && Number(capacity) > 0 && (
                    <div className="mt-3">
                      <div className="flex justify-between text-[11px] font-bold text-slate-400 mb-1">
                        <span>Ocupación</span>
                        <span>{Math.min(100, Math.round((currentOccupancy / Number(capacity)) * 100))}%</span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all duration-500 ${
                            (currentOccupancy / Number(capacity)) >= 0.9
                              ? "bg-red-500"
                              : (currentOccupancy / Number(capacity)) >= 0.75
                              ? "bg-amber-500"
                              : "bg-indigo-600"
                          }`}
                          style={{ width: `${Math.min(100, (currentOccupancy / Number(capacity)) * 100)}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* 3. Recaudo de Caja Abierta */}
                <div className={`${styles.card} flex items-center gap-4`}>
                  <div className={`${styles.statIconContainer} ${styles.statIconSuccess}`}>
                    <DollarSign size={32} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className={styles.cardTitle}>
                      Caja Turno Actual
                    </h3>
                    <p className="text-xl sm:text-2xl font-extrabold text-emerald-600 truncate">
                      {new Intl.NumberFormat("es-CO", {
                        style: "currency",
                        currency: "COP",
                        minimumFractionDigits: 0,
                      }).format(currentShiftRevenue)}
                    </p>
                    <p className="text-[11px] font-semibold text-slate-400 mt-0.5">
                      {shiftWithdrawals > 0
                        ? `Retiros: ${new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0 }).format(shiftWithdrawals)}`
                        : "Sin retiros en este turno"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Alerta de Abonados Próximos a Vencer */}
              {expiringSubscribers.length > 0 && (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-3xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm animate-in fade-in slide-in-from-top-2">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-amber-100 text-amber-800 rounded-2xl flex-shrink-0">
                      <AlertTriangle size={20} />
                    </div>
                    <div>
                      <p className="font-bold text-slate-900 text-sm">
                        {expiringSubscribers.length} abonado{expiringSubscribers.length > 1 ? "s" : ""} por vencer o vencido{expiringSubscribers.length > 1 ? "s" : ""}
                      </p>
                      <p className="text-xs text-slate-600">
                        {expiringSubscribers.map(s => `${s.plate} (${s.end_date})`).join(" • ")}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleTabChange("subscribers")}
                    className="flex items-center gap-1.5 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-2xl transition-all shadow-sm shrink-0"
                  >
                    Gestionar Abonados
                    <ArrowRight size={14} />
                  </button>
                </div>
              )}

              {weeklyStats.length > 0 && (
                <div className={styles.card}>
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-4 gap-3">
                    <h3 className="text-slate-700  font-extrabold break-words">
                      Ingresos Acumulados (
                      {statPeriod === "7days"
                        ? "Últimos 7 Días"
                        : "Últimos 30 Días"}
                      ):
                      <span className="sm:ml-2 text-emerald-600 font-bold">
                        {new Intl.NumberFormat("es-CO", {
                          style: "currency",
                          currency: "COP",
                          minimumFractionDigits: 0,
                        }).format(
                          weeklyStats.reduce(
                            (sum, stat) => sum + stat.amount,
                            0,
                          ),
                        )}
                      </span>
                    </h3>
                    <select
                      value={statPeriod}
                      onChange={(e) => {
                        const newPeriod = e.target.value as "7days" | "30days";
                        setStatPeriod(newPeriod);
                        fetchStats(parkingLot.id, newPeriod);
                      }}
                      className="px-3 py-1.5 border border-slate-200  text-sm rounded-3xl outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="7days">Últimos 7 días</option>
                      <option value="30days">Últimos 30 días</option>
                    </select>
                  </div>
                  <div className="h-64 mt-6 [&_.recharts-wrapper]:outline-none [&_.recharts-surface]:outline-none [&_*:focus]:outline-none">
                    <ResponsiveContainer width="100%" height="100%" style={{ outline: 'none' }}>
                      <BarChart
                        data={weeklyStats}
                        margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                        style={{ outline: 'none' }}
                        accessibilityLayer={false}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="#E2E8F0"
                        />
                        <XAxis
                          dataKey="date"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 10, fill: "#64748b" }}
                          dy={10}
                        />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 10, fill: "#64748b" }}
                          tickFormatter={(value) => `$${value / 1000}k`}
                        />
                        <RechartsTooltip
                          cursor={{ fill: "#f8fafc" }}
                          content={({ active, payload }) => {
                            if (active && payload && payload.length) {
                              return (
                                <div className="bg-white text-slate-700 text-xs py-2 px-3 rounded-lg shadow-lg border border-slate-200">
                                  <p className="font-semibold text-slate-500 mb-1">
                                    {payload[0].payload.date}
                                  </p>
                                  <p className="text-indigo-600 font-bold text-sm">
                                    {new Intl.NumberFormat("es-CO", {
                                      style: "currency",
                                      currency: "COP",
                                      minimumFractionDigits: 0,
                                    }).format(payload[0].value as number)}
                                  </p>
                                </div>
                              );
                            }
                            return null;
                          }}
                        />
                        <Bar
                          dataKey="amount"
                          fill="#6366f1"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={40}
                          activeBar={{ stroke: 'none' }}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
              <AdminHistory
                parkingLot={parkingLot}
                initialFilterStatus="active"
                hideStatusTabs={true}
              />
            </div>
          )}

          {/* TAB: TARIFAS ESPECIALES */}
          {activeTab === "special_tariffs" && parkingLot && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <SpecialTariffs
                parkingLotId={parkingLot.id}
              />
            </div>
          )}

          {activeTab === "history" && parkingLot && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <AdminHistory
                parkingLot={parkingLot}
                initialFilterStatus="completed"
                hideStatusTabs={true}
              />
            </div>
          )}

          {/* TAB: CAJA */}
          {activeTab === "cash_closures" && parkingLot && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <CashClosuresHistory
                parkingLotId={parkingLot.id}
                parkingLotName={parkingLot.name}
                currentShiftRevenue={currentShiftRevenue}
                shiftWithdrawals={shiftWithdrawals}
                onRegisterClosed={() => fetchEmployees(parkingLot.id)}
                onCashTransfer={() =>
                  setCashMinorRefreshKey((current) => current + 1)
                }
              />
              <div className="mt-10 border-t border-slate-200 pt-8">
                <CashMinorManagement
                  parkingLotId={parkingLot.id}
                  refreshKey={cashMinorRefreshKey}
                />
              </div>
            </div>
          )}

          {/* TAB: REPORTES */}
          {activeTab === "reports" && parkingLot && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <ReportsTab parkingLotId={parkingLot.id} />
            </div>
          )}

          {activeTab === "manual_entry" && parkingLot && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <ManualEntry
                parkingLot={parkingLot}
                allowedVehicles={allowedVehicles}
                customFields={customFields}
                onEntryAdded={() => {
                  fetchTodayStats(parkingLot.id);
                  fetchStats(parkingLot.id, statPeriod);
                }}
              />
            </div>
          )}

          {/* TAB: TARIFAS */}
          {activeTab === "tariffs" && parkingLot && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <TariffSettings
                parkingLotId={parkingLot.id}
                allowedVehicles={allowedVehicles}
                parkingSettings={parkingSettings}
                onPricingSettingsChange={(pricing) =>
                  setParkingSettings((previous) => ({ ...previous, pricing }))
                }
              />
            </div>
          )}

          {/* TAB: ABONADOS MENSUALES */}
          {activeTab === "subscribers" && parkingLot && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <MonthlySubscribers parkingLotId={parkingLot.id} />
            </div>
          )}

          {/* TAB: LISTA NEGRA */}
          {activeTab === "blacklist" && parkingLot && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <Blacklist parkingLotId={parkingLot.id} />
            </div>
          )}

          {/* TAB: EMPLEADOS */}
          {activeTab === "employees" && parkingLot && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <EmployeeManagement
                parkingLotId={parkingLot.id}
                initialEmployees={employees}
              />
            </div>
          )}

          {/* TAB: ROLES PERSONALIZADOS */}
          {activeTab === "roles" && parkingLot && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <CustomRoles parkingLotId={parkingLot.id} />
            </div>
          )}

          {/* TAB: REGISTRO DE TURNOS */}
          {activeTab === "employee_logs" && parkingLot && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <EmployeeLogs parkingLotId={parkingLot.id} />
            </div>
          )}

          {/* TAB: PARQUEADEROS PRIVADOS */}
          {activeTab === "private_parking" && parkingLot && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <PrivateParking parkingLotId={parkingLot.id} />
            </div>
          )}

          {/* TAB: EQUIPOS */}
          {activeTab === "devices" && parkingLot && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <AdminDeviceManagement parkingLotId={parkingLot.id} />
            </div>
          )}

          {/* TAB: CONFIGURACIÓN */}
          {/* TAB: INSPECTIONS */}
          {activeTab === "inspections" && parkingLot && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <VehicleInspectionsHistory parkingLotId={parkingLot.id} isAdmin={true} />
            </div>
          )}

          {activeTab === "settings" && (
            <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className={styles.card}>
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-3 bg-slate-100 text-slate-600  rounded-3xl">
                    <Settings size={24} />
                  </div>
                  <div>
                    <h2 className={styles.sectionTitle}>
                      Configuración del Parqueadero
                    </h2>
                    <p className={styles.sectionSubtitle}>
                      Ajustes generales y campos personalizados
                    </p>
                  </div>
                </div>

                <form onSubmit={handleUpdateSettings} className="space-y-8">
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 mb-8 flex flex-col items-center justify-center gap-4">
                    <label className={styles.inputLabel}>Logo del Parqueadero</label>
                    <div className="flex flex-col sm:flex-row items-center gap-6 p-4 border-2 border-dashed border-slate-200 rounded-3xl bg-slate-50">
                      <div className="w-24 h-24 rounded-full overflow-hidden flex-shrink-0 flex items-center justify-center bg-white border-4 border-white shadow-md">
                        {parkingLot?.logo_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={parkingLot.logo_url}
                            alt="Logo preview"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Car size={40} className="text-slate-600" />
                        )}
                      </div>
                      <div className="flex-1 space-y-2">
                        <label className="flex items-center justify-center sm:justify-start gap-2 bg-slate-800 text-white px-4 py-2 rounded-xl cursor-pointer hover:bg-slate-700 transition-colors">
                          <Upload size={18} />
                          <span className="font-semibold text-sm">Cambiar Logo</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleLogoUpload}
                            className="hidden"
                          />
                        </label>
                        <p className="text-xs text-slate-500 text-center sm:text-left">
                          Formatos recomendados: PNG o JPG. Tamaño máx.: 2MB.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid md:grid-cols-2 gap-6">
                    <div>
                      <label className={styles.inputLabel}>
                        NIT del Parqueadero
                      </label>
                      <input
                        type="text"
                        value={parkingLot?.nit || ""}
                        className={`${styles.inputField} ${styles.inputFieldDisabled}`}
                        placeholder="Ej. 900.123.456-7"
                        disabled
                        readOnly
                      />
                    </div>
                    <div>
                      <label className={styles.inputLabel}>
                        Dirección Comercial
                      </label>
                      <input
                        type="text"
                        value={parkingLot?.address || ""}
                        className={`${styles.inputField} ${styles.inputFieldDisabled}`}
                        placeholder="Ej. Calle 123 #45-67"
                        disabled
                        readOnly
                      />
                    </div>
                    <div>
                      <label className={styles.inputLabel}>
                        Capacidad Total
                      </label>
                      <input
                        type="number"
                        value={capacity || ""}
                        onChange={(e) => setCapacity(e.target.value)}
                        className={styles.inputField}
                        placeholder="Ej. 100"
                        min="1"
                      />
                    </div>
                    <div>
                      <label className={styles.inputLabel}>
                        Minutos de Cortesía (Entrada Gratis) *
                      </label>
                      <input
                        type="number"
                        value={parkingLot?.entry_grace_period_mins ?? 0}
                        onChange={(e) =>
                          setParkingLot({
                            ...parkingLot!,
                            entry_grace_period_mins:
                              parseInt(e.target.value) || 0,
                          })
                        }
                        className={styles.inputField}
                        placeholder="Ej. 0"
                        min="0"
                      />
                      <p className="text-xs text-slate-500 mt-1">
                        Si está en 0, se empieza a cobrar acorde a la tabla
                        desde el minuto 1.
                      </p>
                    </div>
                    <div>
                      <label className={styles.inputLabel}>
                        Minutos de Gabela de Turno *
                      </label>
                      <input
                        type="number"
                        value={parkingLot?.shift_grace_period_mins ?? 15}
                        onChange={(e) =>
                          setParkingLot({
                            ...parkingLot!,
                            shift_grace_period_mins:
                              parseInt(e.target.value) || 0,
                          })
                        }
                        className={styles.inputField}
                        placeholder="Ej. 15"
                        min="0"
                      />
                      <p className="text-xs text-slate-500 mt-1">
                        Tiempo extra para salir o entrar sin cobrar el turno
                        adyacente.
                      </p>
                    </div>

                    <div>
                      <label className={`${styles.inputLabel} mb-3`}>
                        Opciones de Visibilidad
                      </label>
                      <label className={`${styles.checkboxContainer} flex-row !justify-start gap-3 p-3`}>
                        <input
                          type="checkbox"
                          checked={showRevenue}
                          onChange={(e) => setShowRevenue(e.target.checked)}
                          className={styles.checkbox}
                        />
                        <span className={styles.checkboxLabel}>
                          Mostrar recaudo a usuarios (operarios)
                        </span>
                      </label>
                    </div>
                  </div>

                  <div className="border-t border-slate-200  pt-6">
                    <label className={`${styles.sectionTitle} mb-4 block`}>
                      Preferencias Globales para Empleados
                    </label>
                    <div className="grid md:grid-cols-2 gap-4">
                      <label className={styles.checkboxContainer}>
                        <div>
                          <span className={styles.checkboxLabel}>
                            Impresión Automática
                          </span>
                          <span className={styles.checkboxDesc}>
                            Abre el recibo sin preguntar al ingresar un
                            vehículo.
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={parkingSettings?.autoPrint || false}
                          onChange={(e) =>
                            setParkingSettings({
                              ...parkingSettings,
                              autoPrint: e.target.checked,
                            })
                          }
                          className={styles.checkbox}
                        />
                      </label>

                      <label className={styles.checkboxContainer}>
                        <div>
                          <span className={styles.checkboxLabel}>
                            Confirmación de Ingreso
                          </span>
                          <span className={styles.checkboxDesc}>
                            Muestra un aviso intermedio para evitar
                            equivocaciones.
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={parkingSettings?.confirmEntry || false}
                          onChange={(e) =>
                            setParkingSettings({
                              ...parkingSettings,
                              confirmEntry: e.target.checked,
                            })
                          }
                          className={styles.checkbox}
                        />
                      </label>

                      <label className={styles.checkboxContainer}>
                        <div>
                          <span className={styles.checkboxLabel}>
                            Mostar Observaciones Adicionales
                          </span>
                          <span className={styles.checkboxDesc}>
                            Campo libre para nota de golpes o rayones.
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={parkingSettings?.showNotes || false}
                          onChange={(e) =>
                            setParkingSettings({
                              ...parkingSettings,
                              showNotes: e.target.checked,
                            })
                          }
                          className={styles.checkbox}
                        />
                      </label>

                      {parkingSettings?.showNotes && (
                        <label className={`${styles.checkboxContainer} animate-in fade-in slide-in-from-top-3`}>
                          <div>
                            <span className={styles.checkboxLabel}>
                              Exigir Foto de Observación
                            </span>
                            <span className={styles.checkboxDesc}>
                              Obliga a tomar una foto con la cámara si hay
                              observaciones.
                            </span>
                          </div>
                          <input
                            type="checkbox"
                            checked={parkingSettings?.requirePhoto || false}
                            onChange={(e) =>
                              setParkingSettings({
                                ...parkingSettings,
                                requirePhoto: e.target.checked,
                              })
                            }
                            className={styles.checkbox}
                          />
                        </label>
                      )}

                      {parkingLot?.features?.whatsapp_receipts && (
                        <label className={styles.checkboxContainer}>
                          <div>
                            <span className={styles.checkboxLabel}>
                              Envío Automático de WhatsApp
                            </span>
                            <span className={styles.checkboxDesc}>
                              Si el parqueadero tiene WhatsApp activado, enviar
                              el recibo de forma automática al registrar salida.
                            </span>
                          </div>
                          <input
                            type="checkbox"
                            checked={parkingSettings?.auto_send_whatsapp || false}
                            onChange={(e) =>
                              setParkingSettings({
                                ...parkingSettings,
                                auto_send_whatsapp: e.target.checked,
                              })
                            }
                            className={styles.checkbox}
                          />
                        </label>
                      )}
                    </div>
                  </div>

                  {/* Gestión Multi-Impresora y Solicitudes de Empleados */}
                  {parkingLot?.id && (
                    <div className="border-t border-slate-200 pt-6">
                      <PrinterManagement
                        parkingLotId={parkingLot.id}
                        parkingLotName={parkingLot.name}
                        nit={parkingLot.nit}
                        address={parkingLot.address}
                        phone={parkingLot.phone_contact}
                        canManage={true}
                      />
                    </div>
                  )}

                  {/* Configuración de Respaldo General del Parqueadero */}
                  <div className="border-t border-slate-200 pt-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                          <Printer size={18} className="text-indigo-600" />
                          Impresora Térmica (Respaldo General)
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Configura el formato y modo de impresión predeterminado si no hay impresoras en la lista superior.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          printThermalReceipt(
                            {
                              receiptNumber: "PRUEBA-001",
                              parkingLotName: parkingLot?.name || "PARQUEADERO",
                              nit: parkingLot?.nit,
                              address: parkingLot?.address,
                              phone: parkingLot?.phone_contact,
                              plate: "ABC123",
                              vehicleType: "carros",
                              entryTime: new Date().toISOString(),
                              employeeName: "Prueba Admin",
                            },
                            parkingSettings?.printer,
                          );
                        }}
                        className="px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors self-start sm:self-auto"
                      >
                        <Printer size={15} />
                        Probar Impresora
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                      <div>
                        <label className={styles.inputLabel}>Modo de Impresión</label>
                        <select
                          value={parkingSettings?.printer?.mode || "rawbt"}
                          onChange={(e) =>
                            setParkingSettings({
                              ...parkingSettings,
                              printer: {
                                ...resolvePrinterSettings(parkingSettings?.printer),
                                mode: e.target.value as PrinterSettings["mode"],
                              },
                            })
                          }
                          className={styles.input}
                        >
                          <option value="rawbt">
                            Directo ESC/POS (RawBT Android + respaldo PC)
                          </option>
                          <option value="thermal_html">
                            Ticket Térmico HTML (Impresora PC / Navegador)
                          </option>
                          <option value="standard">
                            Impresión Estándar del Navegador
                          </option>
                        </select>
                      </div>

                      <div>
                        <label className={styles.inputLabel}>Ancho de Papel</label>
                        <select
                          value={parkingSettings?.printer?.paperWidth || "58mm"}
                          onChange={(e) =>
                            setParkingSettings({
                              ...parkingSettings,
                              printer: {
                                ...resolvePrinterSettings(parkingSettings?.printer),
                                paperWidth: e.target.value as PrinterSettings["paperWidth"],
                              },
                            })
                          }
                          className={styles.input}
                        >
                          <option value="58mm">
                            58 mm (32 columnas - ej. Goojprt PT-210)
                          </option>
                          <option value="80mm">
                            80 mm (48 columnas - Impresora de escritorio)
                          </option>
                        </select>
                      </div>

                      <div>
                        <label className={styles.inputLabel}>
                          Modelo / Referencia de Impresora
                        </label>
                        <input
                          type="text"
                          placeholder="Ej: Goojprt PT-210, Epson TM-T20"
                          value={parkingSettings?.printer?.model || ""}
                          onChange={(e) =>
                            setParkingSettings({
                              ...parkingSettings,
                              printer: {
                                ...resolvePrinterSettings(parkingSettings?.printer),
                                model: e.target.value,
                              },
                            })
                          }
                          className={styles.input}
                        />
                      </div>

                      <div>
                        <label className={styles.inputLabel}>
                          Líneas de Avance al Final (Corte)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={10}
                          value={parkingSettings?.printer?.feedLines ?? 4}
                          onChange={(e) =>
                            setParkingSettings({
                              ...parkingSettings,
                              printer: {
                                ...resolvePrinterSettings(parkingSettings?.printer),
                                feedLines: Number(e.target.value) || 4,
                              },
                            })
                          }
                          className={styles.input}
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className={styles.inputLabel}>
                          Texto de Pie de Página en el Ticket
                        </label>
                        <textarea
                          rows={2}
                          placeholder="Conserve este recibo&#10;Gracias por su visita"
                          value={parkingSettings?.printer?.footerText ?? ""}
                          onChange={(e) =>
                            setParkingSettings({
                              ...parkingSettings,
                              printer: {
                                ...resolvePrinterSettings(parkingSettings?.printer),
                                footerText: e.target.value,
                              },
                            })
                          }
                          className={styles.input}
                        />
                      </div>

                      <label className={styles.checkboxContainer}>
                        <div>
                          <span className={styles.checkboxLabel}>
                            Corte Automático (ESC/POS)
                          </span>
                          <span className={styles.checkboxDesc}>
                            Para impresoras de 80mm con cuchilla automática.
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={parkingSettings?.printer?.autoCut || false}
                          onChange={(e) =>
                            setParkingSettings({
                              ...parkingSettings,
                              printer: {
                                ...resolvePrinterSettings(parkingSettings?.printer),
                                autoCut: e.target.checked,
                              },
                            })
                          }
                          className={styles.checkbox}
                        />
                      </label>

                      <label className={styles.checkboxContainer}>
                        <div>
                          <span className={styles.checkboxLabel}>
                            Mostrar Operario y Campos Extra
                          </span>
                          <span className={styles.checkboxDesc}>
                            Incluye quién atendió y datos adicionales en el ticket térmico.
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={
                            (parkingSettings?.printer?.showEmployee ?? true) &&
                            (parkingSettings?.printer?.showCustomFields ?? true)
                          }
                          onChange={(e) =>
                            setParkingSettings({
                              ...parkingSettings,
                              printer: {
                                ...resolvePrinterSettings(parkingSettings?.printer),
                                showEmployee: e.target.checked,
                                showCustomFields: e.target.checked,
                              },
                            })
                          }
                          className={styles.checkbox}
                        />
                      </label>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-4 bg-slate-50 border border-slate-100 rounded-3xl">
                    <div>
                      <span className="font-bold text-slate-800 block">
                        Revista
                      </span>
                      <span className="text-sm text-slate-600 block mt-1">
                        Habilita la capacidad para que los empleados registren revistas fotográficas de los vehículos.
                      </span>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        className="sr-only peer"
                        checked={parkingLot?.inspection_settings?.enabled ?? true}
                        onChange={async (e) => {
                          const newSettings = { ...(parkingLot.inspection_settings || { require_photos: false, require_notes: false }), enabled: e.target.checked };
                          try {
                            await supabase.from("parking_lots").update({ inspection_settings: newSettings }).eq("id", parkingLot.id);
                            fetchParkingLot(parkingLot.id);
                            setSuccess("Configuración de revistas actualizada.");
                            setTimeout(() => setSuccess(""), 3000);
                          } catch (err) {
                            console.error(err);
                          }
                        }}
                      />
                      <div className="w-14 h-7 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-slate-800"></div>
                    </label>
                  </div>

                  <div className="flex items-center justify-between p-4 bg-slate-50 border border-slate-100 rounded-3xl">
                    <div>
                      <span className="font-bold text-slate-800 block">
                        Fotos obligatorias en Revista
                      </span>
                      <span className="text-sm text-slate-600 block mt-1">
                        Determina si el empleado DEBE subir al menos una foto para guardar la revista.
                      </span>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        className="sr-only peer"
                        checked={parkingLot?.inspection_settings?.require_photos ?? false}
                        onChange={async (e) => {
                          const newSettings = { ...(parkingLot.inspection_settings || { enabled: true, require_notes: false }), require_photos: e.target.checked };
                          try {
                            await supabase.from("parking_lots").update({ inspection_settings: newSettings }).eq("id", parkingLot.id);
                            fetchParkingLot(parkingLot.id);
                            setSuccess("Configuración de revistas actualizada.");
                            setTimeout(() => setSuccess(""), 3000);
                          } catch (err) {
                            console.error(err);
                          }
                        }}
                      />
                      <div className="w-14 h-7 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-slate-800"></div>
                    </label>
                  </div>

                  <div className="bg-indigo-50 p-4 rounded-xl mb-6 flex justify-between items-center">
                    <div>
                      <span className="font-bold text-slate-800 block">
                        Seguridad de Equipos
                      </span>
                      <span className="text-sm text-slate-600 block mt-1">
                        Esta opción determina si los empleados deben aprobar sus equipos antes de ingresar.{" "}
                        {parkingLot?.features?.require_device_approval ? (
                          <span className="text-emerald-600 font-bold">Actualmente ACTIVADA</span>
                        ) : (
                          <span className="text-amber-600 font-bold">Actualmente DESACTIVADA</span>
                        )}
                        . Contacte al superadministrador para cambiarla.
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className={`${styles.inputLabel} mb-3`}>
                      Tipos de Vehículos Permitidos
                    </label>
                    <div className="flex flex-wrap gap-3">
                      {vehicleTypes.map((type) => (
                        <button
                          key={type}
                          type="button"
                          onClick={() => toggleVehicleType(type)}
                          className={`${styles.btnOutline} ${allowedVehicles.includes(type) ? styles.btnOutlineActive : styles.btnOutlineInactive}`}
                        >
                          <span className="capitalize">{type}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-slate-200  pt-8">
                    <div className="flex justify-between items-center mb-4">
                      <div>
                        <h3 className={styles.sectionTitle}>
                          Estado del Software y Plan
                        </h3>
                        <p className={styles.sectionSubtitle}>
                          Información sobre su plan actual y capacidades
                        </p>
                      </div>
                    </div>
                    <div className="grid md:grid-cols-2 gap-6 bg-slate-50  p-4 rounded-3xl border border-slate-200 ">
                      <div className="space-y-4">
                        <div>
                          <label className={styles.inputLabel}>
                            Fecha de Expiración
                          </label>
                          <div className="w-full p-3.5 border border-slate-200  rounded-3xl bg-white  text-slate-600  font-mono text-sm cursor-not-allowed">
                            {parkingLot?.subscription_end_date
                              ? new Date(
                                  parkingLot.subscription_end_date,
                                ).toLocaleDateString()
                              : "No especificada (Suscripción Ilimitada o Pendiente)"}
                          </div>
                          <p className="text-xs text-slate-500 mt-1">
                            Contacte al proveedor para renovar.
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col justify-center gap-4">
                        <div className="flex items-center gap-3 p-3 border border-slate-200  rounded-3xl bg-white ">
                          <div
                            className={`w-3 h-3 rounded-full ${parkingLot?.is_suspended ? "bg-red-500" : "bg-emerald-500"}`}
                          ></div>
                          <span className="text-slate-700  font-bold text-sm">
                            Estado:{" "}
                            <span
                              className={
                                parkingLot?.is_suspended
                                  ? "text-red-600 font-bold"
                                  : "text-emerald-600 font-bold"
                              }
                            >
                              {parkingLot?.is_suspended
                                ? "Suspendido"
                                : "Operativo (Activo)"}
                            </span>
                          </span>
                        </div>

                        {parkingLot?.subscription_plans ? (
                          <div className="p-3 border border-slate-200  rounded-3xl bg-white  space-y-1">
                            <div className="text-xs text-slate-500 uppercase tracking-wider font-extrabold">
                              Plan Actual
                            </div>
                            <div className="text-sm font-bold text-violet-700">
                              {parkingLot.subscription_plans.name}
                            </div>
                            <div className="flex gap-3 text-xs text-slate-600  mt-2">
                              {parkingLot.subscription_plans
                                .allow_custom_roles && (
                                <span className="bg-slate-100 px-2 py-0.5 rounded">
                                  Roles Pers.
                                </span>
                              )}
                              {parkingLot.subscription_plans
                                .allow_monthly_subscribers && (
                                <span className="bg-slate-100 px-2 py-0.5 rounded">
                                  Abonados
                                </span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="p-3 border border-amber-200 bg-amber-50 rounded-3xl text-sm text-amber-700">
                            Sin plan específico configurado.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-slate-200  pt-8">
                    <div className="flex justify-between items-center mb-4">
                      <div>
                        <h3 className={styles.sectionTitle}>
                          Campos Personalizados (Visitantes)
                        </h3>
                        <p className={styles.sectionSubtitle}>
                          Datos extra a pedir al ingresar un vehículo (Ej.
                          Casco, Teléfono)
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={addCustomField}
                        className="flex items-center gap-3 text-sm font-bold text-slate-800 bg-slate-100 hover:bg-indigo-100 px-3 py-3 rounded-3xl transition-colors"
                      >
                        <Plus size={16} />
                        Añadir Campo
                      </button>
                    </div>

                    <div className="space-y-3 mt-4 mb-6">
                      {customFields.length === 0 ? (
                        <div className="text-center py-6 bg-slate-50  rounded-3xl border border-dashed border-slate-200  text-slate-500 text-sm">
                          No hay campos personalizados configurados.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleCustomFieldsDragEnd}>
                            <SortableContext items={customFields.map((_, idx) => `cf-${idx}`)} strategy={verticalListSortingStrategy}>
                              {customFields.map((field, idx) => (
                                <SortableItem key={`cf-${idx}`} id={`cf-${idx}`}>
                                  <div className={styles.customFieldRow}>
                                    <div className="flex items-center gap-1">
                                      <div className="hidden sm:flex cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-600 px-2 items-center justify-center">
                                        <GripVertical size={20} />
                                      </div>
                                      <div className="flex sm:hidden flex-col gap-1 px-1">
                                        <button
                                          type="button"
                                          onClick={() => moveCustomField(idx, 'up')}
                                          disabled={idx === 0}
                                          className="text-slate-400 hover:text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed"
                                        >
                                          <ArrowUp size={16} />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => moveCustomField(idx, 'down')}
                                          disabled={idx === customFields.length - 1}
                                          className="text-slate-400 hover:text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed"
                                        >
                                          <ArrowDown size={16} />
                                        </button>
                                      </div>
                                    </div>
                                    <input
                                      type="text"
                                      value={field.name || ""}
                                      onChange={(e) =>
                                        updateCustomField(idx, "name", e.target.value)
                                      }
                                      placeholder="Nombre del campo (Ej. Casco)"
                                      className={`${styles.inputField} flex-1 text-sm`}
                                      required
                                    />
                                    <div className="flex items-center justify-between w-full sm:w-auto gap-4">
                                      <label className="flex items-center gap-3 cursor-pointer text-sm text-slate-700 ">
                                        <input
                                          type="checkbox"
                                          checked={field.required || false}
                                          onChange={(e) =>
                                            updateCustomField(
                                              idx,
                                              "required",
                                              e.target.checked,
                                            )
                                          }
                                          className="w-4 h-4 text-slate-800 rounded border-slate-300  focus:ring-indigo-500"
                                        />
                                        Obligatorio
                                      </label>
                                      <button
                                        type="button"
                                        onClick={() => removeCustomField(idx)}
                                        className="w-10 h-10 flex items-center justify-center text-slate-400 hover:text-white hover:bg-red-500 rounded-full transition-all shadow-md border border-slate-100 hover:shadow-md active:scale-95"
                                        title="Eliminar campo"
                                      >
                                        <Trash2 size={18} />
                                      </button>
                                    </div>
                                  </div>
                                </SortableItem>
                              ))}
                            </SortableContext>
                          </DndContext>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="border-t border-slate-200  pt-8 mt-8">
                    <div className="flex justify-between items-center mb-4">
                      <div>
                        <h3 className={styles.sectionTitle}>
                          Campos Parqueadero Privado
                        </h3>
                        <p className={styles.sectionSubtitle}>
                          Datos extra a pedir o mostrar para los registros de
                          parqueo privado (Ej. Placa, Teléfono)
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={addPrivateCustomField}
                        className="flex items-center gap-3 text-sm font-bold text-emerald-600 bg-emerald-50 hover:bg-emerald-100 px-3 py-3 rounded-3xl transition-colors"
                      >
                        <Plus size={16} />
                        Añadir Campo Privado
                      </button>
                    </div>

                    <div className="space-y-3 mt-4 mb-6">
                      {privateCustomFields.length === 0 ? (
                        <div className="text-center py-6 bg-slate-50  rounded-3xl border border-dashed border-slate-200  text-slate-500 text-sm">
                          No hay campos personalizados configurados para
                          parqueaderos privados.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handlePrivateCustomFieldsDragEnd}>
                            <SortableContext items={privateCustomFields.map((_, idx) => `pcf-${idx}`)} strategy={verticalListSortingStrategy}>
                              {privateCustomFields.map((field, idx) => (
                                <SortableItem key={`pcf-${idx}`} id={`pcf-${idx}`}>
                                  <div className={styles.customFieldRow}>
                                    <div className="flex items-center gap-1">
                                      <div className="hidden sm:flex cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-600 px-2 items-center justify-center">
                                        <GripVertical size={20} />
                                      </div>
                                      <div className="flex sm:hidden flex-col gap-1 px-1">
                                        <button
                                          type="button"
                                          onClick={() => movePrivateCustomField(idx, 'up')}
                                          disabled={idx === 0}
                                          className="text-slate-400 hover:text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed"
                                        >
                                          <ArrowUp size={16} />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => movePrivateCustomField(idx, 'down')}
                                          disabled={idx === privateCustomFields.length - 1}
                                          className="text-slate-400 hover:text-slate-600 disabled:opacity-30 disabled:cursor-not-allowed"
                                        >
                                          <ArrowDown size={16} />
                                        </button>
                                      </div>
                                    </div>
                                    <input
                                      type="text"
                                      value={field.name || ""}
                                      onChange={(e) =>
                                        updatePrivateCustomField(
                                          idx,
                                          "name",
                                          e.target.value,
                                        )
                                      }
                                      placeholder="Nombre del campo (Ej. Placa, Apartamento)"
                                      className={`${styles.inputField} flex-1 text-sm focus:ring-emerald-500 focus:border-emerald-500`}
                                      required
                                    />
                                    <div className="flex flex-wrap items-center gap-4">
                                      <label className="flex items-center gap-3 cursor-pointer text-sm text-slate-700 font-bold">
                                        <input
                                          type="radio"
                                          name="main_private_field"
                                          checked={field.is_main || false}
                                          onChange={() => updatePrivateCustomFieldIsMain(idx)}
                                          className="w-4 h-4 text-emerald-600 border-slate-300 focus:ring-emerald-500"
                                        />
                                        Principal
                                      </label>
                                      <label className="flex items-center gap-3 cursor-pointer text-sm text-slate-700 ">
                                        <input
                                          type="checkbox"
                                          checked={field.required || false}
                                          onChange={(e) =>
                                            updatePrivateCustomField(
                                              idx,
                                              "required",
                                              e.target.checked,
                                            )
                                          }
                                          className="w-4 h-4 text-emerald-600 rounded border-slate-300  focus:ring-emerald-500"
                                        />
                                        Obligatorio
                                      </label>
                                      <label className="flex items-center gap-3 cursor-pointer text-sm text-slate-700 ">
                                        <input
                                          type="checkbox"
                                          checked={field.visible || false}
                                          onChange={(e) =>
                                            updatePrivateCustomField(
                                              idx,
                                              "visible",
                                              e.target.checked,
                                            )
                                          }
                                          className="w-4 h-4 text-emerald-600 rounded border-slate-300  focus:ring-emerald-500"
                                        />
                                        Visible (Vigilante)
                                      </label>
                                      <button
                                        type="button"
                                        onClick={() => removePrivateCustomField(idx)}
                                        className="w-10 h-10 flex items-center justify-center text-slate-400 hover:text-white hover:bg-red-500 rounded-full transition-all shadow-md border border-slate-100 hover:shadow-md active:scale-95"
                                        title="Eliminar campo"
                                      >
                                        <Trash2 size={18} />
                                      </button>
                                    </div>
                                  </div>
                                </SortableItem>
                              ))}
                            </SortableContext>
                          </DndContext>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-4">
                    {showSqlAlert && (
                      <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-3xl space-y-3">
                        <h4 className="text-red-800 font-bold flex items-center gap-3">
                          <CheckCircle2 size={20} />
                          Comando de Base de Datos Requerido
                        </h4>
                        <p className="text-red-700 text-sm">
                          Para guardar las nuevas preferencias de impresión y
                          opciones, debes añadir la columna{" "}
                          <code>settings</code> jsonb en tu base de datos
                          mediante el editor SQL de Supabase:
                        </p>
                        <pre className="p-3 bg-red-950 text-red-50 font-mono text-sm rounded-3xl overflow-x-auto">
                          ALTER TABLE parking_lots ADD COLUMN IF NOT EXISTS
                          settings JSONB DEFAULT
                          &apos;&#123;&quot;autoPrint&quot;:
                          false&#125;&apos;::jsonb;
                        </pre>
                        <button
                          type="button"
                          onClick={() => setShowSqlAlert(false)}
                          className="text-sm font-bold text-red-700 hover:text-red-800 underline"
                        >
                          Descartar
                        </button>
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={isUpdatingSettings}
                      className={`${styles.btnPrimary} w-full md:w-auto`}
                    >
                      {isUpdatingSettings ? (
                        <Spinner size={20} className="text-slate-900" />
                      ) : (
                        <Settings size={20} />
                      )}
                      {isUpdatingSettings
                        ? "Guardando..."
                        : "Guardar Configuración"}
                    </button>
                  </div>
                </form>
              </div>

            </div>
          )}


        </div>
      </div>
    </div>
  );
}
