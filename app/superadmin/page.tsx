"use client";
import dynamic from "next/dynamic";
import { Bell } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

import styles from "./superadmin.module.css";

import { useState, useEffect, useCallback, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import {
  createUser,
  deleteEmployee,
  setEmployeeTestMode,
} from "@/app/actions/auth";
import {
  Building2,
  UserPlus,
  LogOut,
  PlusCircle,
  Settings,
  Image as ImageIcon,
  Car,
  Menu,
  X,
  ShieldCheck,
  CheckCircle2,
  Trash2,
  BarChart3,
  CreditCard,
  Eye,
  EyeOff,
  MonitorSmartphone,
  Download,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { sanitizeInput } from "@/lib/sanitize";
import { Spinner } from "@/components/ui/Spinner";
import { SuccessMessage } from "@/components/ui/SuccessMessage";
import { ImageCropper } from "@/components/ui/ImageCropper";
import ConfirmModal from "@/components/ui/ConfirmModal";
import { getErrorMessage } from "@/lib/error";
import { downloadClosureReport } from "@/lib/reports";
import { fetchSuperadminData } from "@/lib/superadmin-data";
import PrinterManagement from "@/components/printers/PrinterManagement";

const DeviceManagement = dynamic(() => import("./DeviceManagement"), {
  loading: () => (
    <div className="flex justify-center rounded-3xl bg-white p-12">
      <Spinner size={32} className="text-indigo-600" />
    </div>
  ),
});
const SubscriptionManagement = dynamic(
  () => import("./SubscriptionManagement"),
  {
    loading: () => (
      <div className="flex justify-center rounded-3xl bg-white p-12">
        <Spinner size={32} className="text-indigo-600" />
      </div>
    ),
  },
);

interface ParkingLotFeatures {
  [key: string]: boolean | undefined;
  require_device_approval?: boolean;
  whatsapp_receipts?: boolean;
  monthly_subscribers?: boolean;
  multiple_employees?: boolean;
  reports?: boolean;
  pdf_exports?: boolean;
}

interface ParkingLot {
  id: string;
  name: string;
  nit: string;
  address: string;
  capacity: number;
  created_at: string;
  is_active?: boolean;
  is_suspended?: boolean;
  is_demo?: boolean;
  subscription_end_date: string | null;
  features: ParkingLotFeatures | null;
}

interface SuperadminProfile {
  id: string;
  email: string;
  parking_lot_id: string | null;
  parking_lots: { name: string } | null;
  role?: string;
  test_mode_enabled?: boolean;
  test_mode_expires_at?: string | null;
}

interface CashClosure {
  id: string;
  closed_at: string;
  parking_lot_id: string;
  amount: number | null;
  expected_amount: number | null;
  expected_revenue: number | null;
  withdrawn_amount: number | null;
  total_revenue: number | null;
  base_amount: number | null;
  closed_by: string | null;
  profiles: { full_name: string | null; email: string } | null;
  parking_lots: { name: string } | null;
}

function dateInputInBogota(value: string | Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}

export default function SuperAdminPage() {
  const router = useRouter();
  const [currentTime] = useState(() => Date.now());
  const [activeTab, setActiveTab] = useState("lots"); // lots, admins, settings
  const [selectedPrinterLotId, setSelectedPrinterLotId] = useState<string>("");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const [parkingLots, setParkingLots] = useState<ParkingLot[]>([]);
  const [admins, setAdmins] = useState<SuperadminProfile[]>([]);
  const [employees, setEmployees] = useState<SuperadminProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingDevicesCount, setPendingDevicesCount] = useState(0);
  const [showDeviceAlert, setShowDeviceAlert] = useState(false);
  const [error, setError] = useState("");

  const [cropImageSrc, setCropImageSrc] = useState<string | null>(null);
  const [success, setSuccess] = useState("");
  const [appSettings, setAppSettings] = useState({
    id: "",
    app_name: "",
    logo_url: "",
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [subscriptionFilter, setSubscriptionFilter] = useState("all");

  const lotSummary = useMemo(() => {
    return parkingLots.reduce(
      (summary, lot) => {
        if (lot.is_suspended) {
          summary.suspended += 1;
          return summary;
        }

        const expiry = lot.subscription_end_date
          ? new Date(lot.subscription_end_date).getTime()
          : null;
        if (expiry === null || expiry >= currentTime) {
          summary.active += 1;
        } else if (!Number.isNaN(expiry)) {
          summary.expired += 1;
        }

        return summary;
      },
      { active: 0, expired: 0, suspended: 0 },
    );
  }, [parkingLots, currentTime]);

  const filteredParkingLots = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLocaleLowerCase("es");

    return parkingLots.filter((lot) => {
      if (!lot.name.toLocaleLowerCase("es").includes(normalizedSearch)) {
        return false;
      }

      if (subscriptionFilter === "all") return true;
      if (subscriptionFilter === "suspended") return lot.is_suspended;

      const expiry = lot.subscription_end_date
        ? new Date(lot.subscription_end_date).getTime()
        : null;
      if (subscriptionFilter === "active") {
        return !lot.is_suspended && (expiry === null || expiry >= currentTime);
      }
      if (subscriptionFilter === "expired") {
        return (
          !lot.is_suspended &&
          expiry !== null &&
          !Number.isNaN(expiry) &&
          expiry < currentTime
        );
      }

      return true;
    });
  }, [parkingLots, searchTerm, subscriptionFilter, currentTime]);

  const profilesByParkingLot = useMemo(() => {
    const adminsByLot = new Map<string, SuperadminProfile[]>();
    const employeesByLot = new Map<string, SuperadminProfile[]>();

    for (const admin of admins) {
      if (!admin.parking_lot_id) continue;
      const lotAdmins = adminsByLot.get(admin.parking_lot_id) || [];
      lotAdmins.push(admin);
      adminsByLot.set(admin.parking_lot_id, lotAdmins);
    }

    for (const employee of employees) {
      if (!employee.parking_lot_id) continue;
      const lotEmployees = employeesByLot.get(employee.parking_lot_id) || [];
      lotEmployees.push(employee);
      employeesByLot.set(employee.parking_lot_id, lotEmployees);
    }

    return { adminsByLot, employeesByLot };
  }, [admins, employees]);

  // Delete modal state
  const [deleteModal, setDeleteModal] = useState<{
    isOpen: boolean;
    id: string;
    name: string;
    isLoading: boolean;
  }>({
    isOpen: false,
    id: "",
    name: "",
    isLoading: false,
  });

  // Reset modal state
  const [resetModal, setResetModal] = useState<{
    isOpen: boolean;
    id: string;
    name: string;
    isLoading: boolean;
  }>({
    isOpen: false,
    id: "",
    name: "",
    isLoading: false,
  });

  // Form states
  const [newLot, setNewLot] = useState({ name: "", nit: "", address: "" });
  const [isCreatingLot, setIsCreatingLot] = useState(false);

  const [editingLot, setEditingLot] = useState<ParkingLot | null>(null);
  const [isEditingLot, setIsEditingLot] = useState(false);

  const [newAdmin, setNewAdmin] = useState({
    username: "",
    password: "",
    parkingLotId: "",
    testMode: false,
    testExpiresAt: "",
  });
  const [isCreatingAdmin, setIsCreatingAdmin] = useState(false);
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [testExpiryDrafts, setTestExpiryDrafts] = useState<Record<string, string>>({});
  const [savingTestMode, setSavingTestMode] = useState<string | null>(null);

  const openDeleteModal = (id: string, name: string) => {
    setDeleteModal({ isOpen: true, id, name, isLoading: false });
  };

  const closeDeleteModal = () => {
    setDeleteModal({ isOpen: false, id: "", name: "", isLoading: false });
  };

  const openResetModal = (id: string, name: string) => {
    setResetModal({ isOpen: true, id, name, isLoading: false });
  };

  const closeResetModal = () => {
    setResetModal({ isOpen: false, id: "", name: "", isLoading: false });
  };

  const handleResetParkingLot = async () => {
    const { id, name } = resetModal;
    setResetModal((prev) => ({ ...prev, isLoading: true }));
    setError("");
    setSuccess("");

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const response = await fetch("/api/parking-lots/reset", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session?.access_token}`,
        },
        body: JSON.stringify({ parkingLotId: id }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Error al reiniciar el parqueadero");
      }

      setSuccess(`Los datos de "${name}" se han reiniciado desde cero exitosamente.`);
      fetchParkingLots();
      setTimeout(() => setSuccess(""), 4000);
    } catch (err: unknown) {
      setError("Error al reiniciar parqueadero: " + getErrorMessage(err));
    } finally {
      closeResetModal();
    }
  };

  const handleDeleteParkingLot = async () => {
    const { id, name } = deleteModal;
    setDeleteModal((prev) => ({ ...prev, isLoading: true }));
    setError("");
    setSuccess("");

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const response = await fetch(`/api/parking-lots/delete?id=${id}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${session?.access_token}`,
        },
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Error al eliminar el parqueadero");
      }

      setSuccess("Parqueadero eliminado exitosamente.");
      fetchParkingLots();
      fetchAdmins();
      fetchEmployees();
      setTimeout(() => setSuccess(""), 4000);
    } catch (err: unknown) {
      setError("Error al eliminar parqueadero: " + getErrorMessage(err));
    } finally {
      closeDeleteModal();
    }
  };

  const handleDeleteAdmin = async (id: string, email: string) => {
    if (
      !window.confirm(`¿Estás seguro de quitar al administrador "${email}"?`)
    ) {
      return;
    }

    setError("");
    setSuccess("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error("No estás autenticado.");
      
      const result = await deleteEmployee(id, token);
      if (!result.success) throw new Error(result.error);

      setSuccess("Administrador eliminado exitosamente.");
      fetchAdmins();
      setTimeout(() => setSuccess(""), 4000);
    } catch (err: unknown) {
      setError("Error al eliminar administrador: " + getErrorMessage(err));
    }
  };

  const fetchAppSettings = useCallback(async () => {
    const { data, error } = await supabase
      .from("app_settings")
      .select("*")
      .limit(1)
      .maybeSingle();
    if (error) {
      console.error("Error fetching app settings:", error);
      setError("Error al cargar la configuración global: " + error.message);
      return;
    }
    if (data) {
      setAppSettings(data);
    }
  }, []);

  const [metrics, setMetrics] = useState<CashClosure[]>([]);
  const [loadingMetrics, setLoadingMetrics] = useState(false);
  const [isExporting, setIsExporting] = useState<string | null>(null);

  const fetchMetrics = useCallback(async () => {
    setLoadingMetrics(true);
    try {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const { data, error } = await supabase
        .from("cash_closures")
        .select(
          "*, parking_lots(name), profiles!cash_closures_closed_by_fkey(full_name, email)",
        )
        .gte("closed_at", thirtyDaysAgo.toISOString())
        .order("closed_at", { ascending: false });

      if (error) throw error;
      setMetrics(data || []);
    } catch (error: unknown) {
      console.error("Error fetching superadmin metrics:", error);
      setError("Error al cargar métricas: " + getErrorMessage(error));
    } finally {
      setLoadingMetrics(false);
    }
  }, []);

  const handleDownloadReport = async (closure: CashClosure) => {
    try {
      setIsExporting(closure.id);
      const { downloadClosureReport } = await import("@/lib/reports");
      await downloadClosureReport(closure);
    } catch (err: unknown) {
      setError(getErrorMessage(err));
    } finally {
      setIsExporting(null);
    }
  };

  const fetchParkingLots = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("parking_lots")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) {
      console.error("Error fetching parking lots:", error);
      setError("Error al cargar parqueaderos: " + error.message);
    } else {
      setParkingLots(data || []);
    }
    setLoading(false);
  }, []);

  const fetchAdmins = useCallback(async () => {
    try {
      const data = await fetchSuperadminData<SuperadminProfile[]>("admins");
      setAdmins(data);
    } catch (error: unknown) {
      console.error("Error fetching admins:", error);
      setError(getErrorMessage(error));
    }
  }, []);

  const fetchEmployees = useCallback(async () => {
    try {
      const data = await fetchSuperadminData<SuperadminProfile[]>("employees");
      setEmployees(data);
    } catch (error: unknown) {
      console.error("Error fetching employees:", error);
      setError(getErrorMessage(error));
    }
  }, []);

  const fetchPendingDevicesCount = useCallback(async () => {
    try {
      const count = await fetchSuperadminData<number>("pendingDevices");
      setPendingDevicesCount(count);
    } catch (err: unknown) {
      console.error("Error fetching pending devices count:", getErrorMessage(err));
      setError(getErrorMessage(err));
    }
  }, []);

  useEffect(() => {
    const checkUser = async () => {
      try {
        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession();
        if (sessionError) {
          console.error("Error verifying superadmin session:", sessionError);
          setError("No se pudo verificar la sesión por un problema de conexión. Intenta actualizar el panel.");
          setLoading(false);
          return;
        }
        if (!session) {
          router.replace("/login");
          return;
        }
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", session.user.id)
          .single();

        if (profileError) {
          console.error("Error loading superadmin profile:", profileError);
          setError("No se pudo cargar el perfil. Revisa tu conexión e intenta actualizar el panel.");
          setLoading(false);
          return;
        }
        if (!profile || profile.role !== "superadmin") {
          router.replace("/");
        } else {
          fetchParkingLots();
          fetchAppSettings();
          fetchAdmins();
          fetchEmployees();
          fetchPendingDevicesCount();
        }
      } catch (err) {
        console.error("Error checking user:", err);
        setError(`No se pudo verificar el acceso: ${getErrorMessage(err)}`);
        setLoading(false);
      }
    };

    // Verifica la sesión y obtiene los datos iniciales del superadministrador.
    void checkUser();
  }, [
    router,
    fetchParkingLots,
    fetchAppSettings,
    fetchAdmins,
    fetchEmployees,
    fetchPendingDevicesCount,
  ]);

  const handleLogout = async () => {
    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;
      router.replace("/");
    } catch (err: unknown) {
      console.error("Error signing out superadmin:", err);
      setError(`No se pudo cerrar la sesión: ${getErrorMessage(err)}`);
    }
  };

  // ──────────────────────────────────────────────────────
  // Realtime: dispositivos pendientes (superadmin ve todos)
  // ──────────────────────────────────────────────────────
  useEffect(() => {
    const deviceChannel = supabase
      .channel("device_approvals:superadmin:all")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "device_approvals" },
        (payload) => {
          if (payload.new && (payload.new as any).status === "pending") {
            setPendingDevicesCount((prev) => prev + 1);
            setShowDeviceAlert(true);
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "device_approvals" },
        () => { fetchPendingDevicesCount(); },
      )
      .subscribe();

    return () => { supabase.removeChannel(deviceChannel); };
  }, [fetchPendingDevicesCount]);



  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        setError("La imagen es muy grande. Máximo 2MB.");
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
    setAppSettings({ ...appSettings, logo_url: croppedImageBase64 });
    setCropImageSrc(null);
  };


  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setError("");
    setSuccess("");

    try {
      if (appSettings.id) {
        const { error } = await supabase
          .from("app_settings")
          .update({
            app_name: appSettings.app_name,
            logo_url: appSettings.logo_url,
          })
          .eq("id", appSettings.id);

        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from("app_settings")
          .insert({
            app_name: appSettings.app_name,
            logo_url: appSettings.logo_url,
          })
          .select()
          .single();

        if (error) throw error;
        setAppSettings(data);
      }
      setSuccess("Configuración guardada exitosamente");
      setTimeout(() => setSuccess(""), 3000);
    } catch (error: unknown) {
      console.error("Error saving app settings:", error);
      setError("Error al guardar configuración: " + getErrorMessage(error));
    } finally {
      setSavingSettings(false);
    }
  };

  const handleUpdateParkingLot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLot || isEditingLot) return;
    setIsEditingLot(true);
    setError("");
    setSuccess("");

    if (!editingLot.name || !editingLot.nit || !editingLot.address) {
      setError("Nombre, NIT y Dirección son obligatorios");
      setIsEditingLot(false);
      return;
    }

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const updateData = {
        name: sanitizeInput(editingLot.name),
        nit: sanitizeInput(editingLot.nit),
        address: sanitizeInput(editingLot.address),
        features: editingLot.features,
      };

      const response = await fetch("/api/parking-lots/update", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session?.access_token}`,
        },
        body: JSON.stringify({
          parkingLotId: editingLot.id,
          updateData,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        setError(result.error || "Error al actualizar el parqueadero");
      } else {
        setSuccess("Parqueadero actualizado exitosamente");
        setEditingLot(null);
        await fetchParkingLots();
        setTimeout(() => setSuccess(""), 3000);
      }
    } catch (err: unknown) {
      setError("Error de red al actualizar parqueadero: " + getErrorMessage(err));
    }
    setIsEditingLot(false);
  };

  const handleCreateParkingLot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreatingLot) return;
    setIsCreatingLot(true);
    setError("");
    setSuccess("");

    if (!newLot.name || !newLot.nit || !newLot.address) {
      setError("Todos los campos del parqueadero son obligatorios");
      setIsCreatingLot(false);
      return;
    }

    try {
      const { data: defaultPlan, error: planError } = await supabase
        .from("subscription_plans")
        .select("id")
        .eq("name", "Básico")
        .eq("is_active", true)
        .maybeSingle();

      if (planError) throw planError;
      if (!defaultPlan) {
        throw new Error("No existe un plan Básico activo para asignar.");
      }

      const { error: insertError } = await supabase
        .from("parking_lots")
        .insert({
          name: sanitizeInput(newLot.name),
          nit: sanitizeInput(newLot.nit),
          address: sanitizeInput(newLot.address),
          plan_id: defaultPlan.id,
          allowed_vehicles: ["motos", "carros", "bicicletas"],
          capacity: 100,
          show_revenue: false,
          custom_fields: [],
          features: {
            whatsapp_receipts: false,
            monthly_subscribers: false,
            multiple_employees: false,
            reports: false,
            pdf_exports: false,
          },
        });

      if (insertError) throw insertError;
      setSuccess("Parqueadero creado exitosamente");
      setNewLot({ name: "", nit: "", address: "" });
      await fetchParkingLots();
      setActiveTab("lots");
      setTimeout(() => setSuccess(""), 3000);
    } catch (error: unknown) {
      setError("Error al crear el parqueadero: " + getErrorMessage(error));
    } finally {
      setIsCreatingLot(false);
    }
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreatingAdmin) return;
    setIsCreatingAdmin(true);
    setError("");
    setSuccess("");

    const trimmedUsername = newAdmin.username.trim();
    if (!trimmedUsername || !newAdmin.password || !newAdmin.parkingLotId) {
      setError("Todos los campos del administrador son obligatorios");
      setIsCreatingAdmin(false);
      return;
    }
    if (
      newAdmin.testMode &&
      !parkingLots.some(
        (lot) => lot.id === newAdmin.parkingLotId && lot.is_demo,
      )
    ) {
      setError("El modo de prueba solo puede vincularse al parqueadero de demostración.");
      setIsCreatingAdmin(false);
      return;
    }

    const email = `${sanitizeInput(trimmedUsername).toLowerCase()}@parkingapp.local`;

    // Validar que el email no exista en profiles
    const { data: existingProfile, error: profileLookupError } = await supabase
      .from("profiles")
      .select("id")
      .eq("email", email.trim())
      .maybeSingle();

    if (profileLookupError) {
      setError("Error al comprobar el usuario: " + profileLookupError.message);
      setIsCreatingAdmin(false);
      return;
    }

    if (existingProfile) {
      setError("Este email ya está registrado en el sistema. Intenta con otro correo.");
      setIsCreatingAdmin(false);
      return;
    }

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const result = await createUser(
        email.trim(),
        newAdmin.password,
        newAdmin.testMode ? "employee" : "admin",
        newAdmin.parkingLotId,
        undefined,
        token,
        newAdmin.testMode
          ? {
              enabled: true,
              expiresAt: newAdmin.testExpiresAt
                ? new Date(
                    `${newAdmin.testExpiresAt}T23:59:59.999-05:00`,
                  ).toISOString()
                : null,
            }
          : undefined,
      );

      if (!result.success) throw new Error(result.error || "Error al crear administrador");

      setSuccess(
        newAdmin.testMode
          ? "Cuenta de prueba creada y limitada al parqueadero de demostración."
          : "Administrador creado exitosamente",
      );
      setNewAdmin({
        username: "",
        password: "",
        parkingLotId: "",
        testMode: false,
        testExpiresAt: "",
      });
      await Promise.all([fetchAdmins(), fetchEmployees()]);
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
        setError(`Error de servidor: ${message}`);
      }
    } finally {
      setIsCreatingAdmin(false);
    }
  };

  const handleUpdateTestMode = async (
    employeeId: string,
    enabled: boolean,
    expirationDate: string,
  ) => {
    setSavingTestMode(employeeId);
    setError("");
    setSuccess("");

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("No hay sesión activa.");

      const expiresAt = enabled && expirationDate
        ? new Date(`${expirationDate}T23:59:59.999-05:00`).toISOString()
        : null;
      const result = await setEmployeeTestMode(
        employeeId,
        enabled,
        expiresAt,
        session.access_token,
      );
      if (!result.success) throw new Error(result.error);

      setSuccess(
        enabled
          ? "Modo de prueba actualizado."
          : "Modo de prueba desactivado.",
      );
      await fetchEmployees();
    } catch (error: unknown) {
      setError("No se pudo actualizar el modo de prueba: " + getErrorMessage(error));
    } finally {
      setSavingTestMode(null);
    }
  };

  const handleUpdateSubscription = async (
    lotId: string,
    subscriptionEnd: string | null,
    isSuspended: boolean,
  ) => {
    setError("");
    setSuccess("");
    const { error: updateError } = await supabase
      .from("parking_lots")
      .update({
        subscription_end_date: subscriptionEnd,
        is_suspended: isSuspended,
      })
      .eq("id", lotId);

    if (updateError) {
      setError("Error al actualizar la suscripción: " + updateError.message);
    } else {
      setSuccess("Suscripción actualizada exitosamente");
      fetchParkingLots();
      setTimeout(() => setSuccess(""), 3000);
    }
  };

  if (loading) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center gap-4 bg-slate-50">
        <div className="p-5 rounded-2xl bg-indigo-50 border border-indigo-100">
          <ShieldCheck size={36} className="text-indigo-600" />
        </div>
        <div className="text-center">
          <p className="font-bold text-lg text-slate-900">Cargando panel del dueño</p>
          <p className="text-sm mt-1 text-slate-500">Un momento por favor...</p>
        </div>
        <Spinner size={24} className="text-indigo-600" />
      </div>
    );
  }

  return (
    <div className={`${styles.container} native-safe-area-root`}>

      {/* ── Banner de alerta Realtime: dispositivo pendiente ── */}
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
              className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl"
              style={{
                background: "rgba(13,20,36,0.97)",
                border: "1px solid rgba(245,158,11,0.4)",
                backdropFilter: "blur(20px)",
                boxShadow: "0 8px 32px rgba(0,0,0,0.4), 0 0 20px rgba(245,158,11,0.15)",
              }}
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl" style={{ background: "rgba(245,158,11,0.12)", border: "1px solid rgba(245,158,11,0.3)" }}>
                  <Bell size={18} style={{ color: "#fbbf24" }} />
                </div>
                <div>
                  <p className="text-sm font-bold" style={{ color: "#f1f5f9" }}>
                    {pendingDevicesCount} dispositivo{pendingDevicesCount !== 1 ? "s" : ""} pendiente{pendingDevicesCount !== 1 ? "s" : ""}
                  </p>
                  <p className="text-xs" style={{ color: "#94a3b8" }}>Un administrador solicita acceso desde un equipo nuevo</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => { setActiveTab("devices"); setShowDeviceAlert(false); }}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold"
                  style={{ background: "linear-gradient(135deg,#f59e0b,#f97316)", color: "#fff" }}
                >
                  Revisar
                </button>
                <button onClick={() => setShowDeviceAlert(false)} className="p-1.5 rounded-xl" style={{ color: "#64748b" }}>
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
          <ShieldCheck size={24} className="text-slate-800" />
          <span>Dueño</span>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setActiveTab("devices")}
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
        <div className={styles.overlay}
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div
        className={`${styles.sidebar} native-safe-area-sidebar ${isMobileMenuOpen ? styles.sidebarOpen : styles.sidebarClosed}`}
      >
        <div className={`${styles.sidebarHeader} native-safe-area-sidebar-header`}>
          <div className={styles.sidebarHeaderTitle}>
            <ShieldCheck size={28} className="text-slate-800" />
            <span>Panel Dueño</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                setActiveTab("devices");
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
              className="md:hidden text-slate-600 hover:text-slate-900"
              onClick={() => setIsMobileMenuOpen(false)}
            >
              <X size={24} />
            </button>
          </div>
        </div>
        <nav className={styles.nav}>
          <button
              onClick={() => {
                setActiveTab("lots");
                setIsMobileMenuOpen(false);
              }}
              className={
                activeTab === "lots"
                  ? `${styles.navItem} ${styles.navItemActive}`
                  : styles.navItem
              }
          >
            <Building2 size={20} />
            <span className="font-bold">Parqueaderos</span>
          </button>
          <button
              onClick={() => {
                setActiveTab("admins");
                setIsMobileMenuOpen(false);
              }}
              className={
                activeTab === "admins"
                  ? `${styles.navItem} ${styles.navItemActive}`
                  : styles.navItem
              }
          >
            <UserPlus size={20} />
            <span className="font-bold">Administradores</span>
          </button>
          <button
              onClick={() => {
                setActiveTab("metrics");
                setIsMobileMenuOpen(false);
                void fetchMetrics();
              }}
              aria-current={activeTab === "metrics" ? "page" : undefined}
              className={
                activeTab === "metrics"
                  ? `${styles.navItem} ${styles.navItemActive}`
                  : styles.navItem
              }
          >
            <BarChart3 size={20} />
            <span className="font-bold">Métricas</span>
          </button>
          <button
              onClick={() => {
                setActiveTab("subscriptions");
                setIsMobileMenuOpen(false);
              }}
              className={
                activeTab === "subscriptions"
                  ? `${styles.navItem} ${styles.navItemActive}`
                  : styles.navItem
              }
          >
            <CreditCard size={20} />
            <span className="font-bold">Suscripciones</span>
          </button>
          <button
              onClick={() => {
                setActiveTab("devices");
                setIsMobileMenuOpen(false);
              }}
              className={
                activeTab === "devices"
                  ? `${styles.navItem} ${styles.navItemActive}`
                  : styles.navItem
              }
          >
            <MonitorSmartphone size={20} />
            <span className="font-bold">Equipos</span>
          </button>
          <button
              onClick={() => {
                setActiveTab("settings");
                setIsMobileMenuOpen(false);
              }}
              className={
                activeTab === "settings"
                  ? `${styles.navItem} ${styles.navItemActive}`
                  : styles.navItem
              }
          >
            <Settings size={20} />
            <span className="font-bold">Configuración</span>
          </button>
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

          {activeTab === "devices" && (
            <motion.div
              key="devices"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <DeviceManagement />
              {parkingLots.length > 0 && (
                <div className="mt-8 bg-white rounded-[2rem] shadow-xl border border-slate-100 p-6 md:p-8 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-extrabold text-slate-900">
                        Gestión Global de Impresoras por Parqueadero
                      </h3>
                      <p className="text-xs text-slate-500">
                        Selecciona un parqueadero para configurar sus impresoras y aprobar solicitudes de empleados.
                      </p>
                    </div>
                    <select
                      value={selectedPrinterLotId || parkingLots[0]?.id || ""}
                      onChange={(e) => setSelectedPrinterLotId(e.target.value)}
                      className="px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800"
                    >
                      {parkingLots.map((lot) => (
                        <option key={lot.id} value={lot.id}>
                          {lot.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {(() => {
                    const targetLot =
                      parkingLots.find((l) => l.id === (selectedPrinterLotId || parkingLots[0]?.id)) ||
                      parkingLots[0];
                    if (!targetLot) return null;
                    return (
                      <PrinterManagement
                        parkingLotId={targetLot.id}
                        parkingLotName={targetLot.name}
                        nit={targetLot.nit || undefined}
                        address={targetLot.address || undefined}
                        canManage={true}
                      />
                    );
                  })()}
                </div>
              )}
            </motion.div>
          )}
          {activeTab === "subscriptions" && (
            <motion.div
              key="subscriptions"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <SubscriptionManagement />
            </motion.div>
          )}
          {/* TAB: PARQUEADEROS */}
          {activeTab === "lots" && (
            <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <section className={styles.overview} aria-label="Resumen de parqueaderos">
                <div className={styles.overviewHeading}>
                  <div>
                    <p className={styles.overviewEyebrow}>Panel de control</p>
                    <h1 className={styles.overviewTitle}>Tus parqueaderos, de un vistazo</h1>
                    <p className={styles.overviewDescription}>
                      Administra sedes y revisa rápidamente el estado de sus suscripciones.
                    </p>
                  </div>
                  <div className={styles.overviewTotal}>
                    <Building2 size={18} aria-hidden="true" />
                    <span>{parkingLots.length} sedes registradas</span>
                  </div>
                </div>
                <div className={styles.overviewCards}>
                  <article className={styles.overviewCard}>
                    <span className={styles.overviewCardLabel}>Activas</span>
                    <strong className={styles.overviewCardValue}>{lotSummary.active}</strong>
                    <span className={styles.overviewCardNote}>Con servicio vigente</span>
                  </article>
                  <article className={styles.overviewCard}>
                    <span className={styles.overviewCardLabel}>Vencidas</span>
                    <strong className={`${styles.overviewCardValue} ${styles.overviewCardWarning}`}>
                      {lotSummary.expired}
                    </strong>
                    <span className={styles.overviewCardNote}>Requieren revisión</span>
                  </article>
                  <article className={styles.overviewCard}>
                    <span className={styles.overviewCardLabel}>Suspendidas</span>
                    <strong className={`${styles.overviewCardValue} ${styles.overviewCardMuted}`}>
                      {lotSummary.suspended}
                    </strong>
                    <span className={styles.overviewCardNote}>Acceso pausado</span>
                  </article>
                </div>
              </section>

              <div className="bg-white p-6 rounded-3xl shadow-xl border border-slate-100">
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-3 bg-indigo-50 text-indigo-600 rounded-2xl border border-indigo-100">
                    <Building2 size={24} />
                  </div>
                  <h2 className="text-xl font-extrabold text-slate-900">
                    Crear Nuevo Parqueadero
                  </h2>
                </div>

                <form
                  onSubmit={handleCreateParkingLot}
                  className="grid md:grid-cols-3 gap-4"
                >
                  <div>
                    <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                      Nombre
                    </label>
                    <input
                      type="text"
                      value={newLot.name}
                      onChange={(e) =>
                        setNewLot({ ...newLot, name: e.target.value })
                      }
                      className="w-full p-3.5 bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm font-semibold"
                      placeholder="Ej. Parqueadero Central"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                      NIT
                    </label>
                    <input
                      type="text"
                      value={newLot.nit}
                      onChange={(e) =>
                        setNewLot({ ...newLot, nit: e.target.value })
                      }
                      className="w-full p-3.5 bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm font-semibold"
                      placeholder="Ej. 900.123.456-7"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                      Dirección
                    </label>
                    <input
                      type="text"
                      value={newLot.address}
                      onChange={(e) =>
                        setNewLot({ ...newLot, address: e.target.value })
                      }
                      className="w-full p-3.5 bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm font-semibold"
                      placeholder="Ej. Calle 123 #45-67"
                    />
                  </div>
                  <div className="md:col-span-3 flex justify-end mt-2">
                    <button
                      type="submit"
                      disabled={isCreatingLot}
                      className="py-3.5 px-6 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-2xl font-bold transition-colors flex items-center justify-center gap-3 w-full md:w-auto min-w-[220px] shadow-lg shadow-indigo-600/20"
                    >
                      {isCreatingLot ? (
                        <Spinner size={20} className="text-white" />
                      ) : (
                        <PlusCircle size={20} className="text-white" />
                      )}
                      {isCreatingLot ? "Creando..." : "Crear Parqueadero"}
                    </button>
                  </div>
                </form>
              </div>

              <div className="bg-white p-6 rounded-3xl shadow-xl border border-slate-100">
                <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 mb-6">
                  <h2 className="text-xl font-extrabold text-slate-900">
                    Parqueaderos Registrados
                  </h2>
                  <div className="flex flex-col sm:flex-row w-full lg:w-auto gap-3">
                    <select
                      value={subscriptionFilter}
                      onChange={(e) => setSubscriptionFilter(e.target.value)}
                      className="px-4 py-3 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm bg-slate-50 text-slate-900 font-semibold"
                    >
                      <option value="all">Todas las suscripciones</option>
                      <option value="active">Activas</option>
                      <option value="expired">Vencidas</option>
                      <option value="suspended">Suspendidas</option>
                    </select>
                    <div className="relative w-full sm:w-64">
                      <input
                        type="text"
                        placeholder="Buscar parqueadero..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-4 pr-4 py-3 bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm font-semibold"
                      />
                    </div>
                  </div>
                </div>
                {parkingLots.length === 0 ? (
                  <p className="text-slate-500 text-center py-8 bg-slate-50 rounded-3xl border border-dashed border-slate-200 font-semibold">
                    No hay parqueaderos registrados aún.
                  </p>
                ) : filteredParkingLots.length === 0 ? (
                    <p className="text-slate-500 text-center py-8 bg-slate-50 rounded-3xl border border-dashed border-slate-200 font-semibold">
                      No hay parqueaderos que coincidan con los filtros seleccionados.
                    </p>
                  ) : (
                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredParkingLots.map((lot) => {
                        const lotAdmins =
                          profilesByParkingLot.adminsByLot.get(lot.id) || [];
                        const lotEmployees =
                          profilesByParkingLot.employeesByLot.get(lot.id) || [];

                        return (
                          <div
                            key={lot.id}
                            className="border border-slate-200 p-5 rounded-3xl hover:border-indigo-400 hover:shadow-xl transition-all bg-white flex flex-col relative group"
                          >
                            <div className="absolute top-3 right-3 flex items-center gap-1">
                              <button
                                onClick={() => openResetModal(lot.id, lot.name)}
                                className="p-2 bg-amber-50 text-amber-600 hover:bg-amber-500 hover:text-white rounded-2xl transition-all border border-amber-200 active:scale-95"
                                title="Reiniciar parqueadero (Vaciar todos los datos a cero sin borrar usuarios)"
                              >
                                <BarChart3 size={16} />
                              </button>
                              <button
                                onClick={() =>
                                  setEditingLot({
                                    ...lot,
                                    features: lot.features || {
                                      whatsapp_receipts: false,
                                      monthly_subscribers: false,
                                      multiple_employees: false,
                                      reports: false,
                                      pdf_exports: false,
                                    },
                                  })
                                }
                                className="p-2 bg-slate-100 text-slate-600 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity hover:bg-indigo-600 hover:text-white focus:opacity-100 border border-slate-200"
                                title="Editar parqueadero"
                              >
                                <Settings size={16} />
                              </button>
                              <button
                                onClick={() => openDeleteModal(lot.id, lot.name)}
                                className="w-8 h-8 flex items-center justify-center text-rose-600 hover:text-white bg-rose-50 hover:bg-rose-600 rounded-full transition-all shadow-sm border border-rose-200 active:scale-95"
                                title="Eliminar parqueadero permanentemente"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>

                            <div className="flex items-start justify-between mb-3 pr-8">
                              <div>
                                <h3 className="font-extrabold text-lg text-slate-900 leading-tight flex flex-wrap items-center gap-2">
                                  {lot.name}
                                  {lot.is_active === undefined ||
                                  lot.is_active ? (
                                    <span className="px-2.5 py-0.5 text-[10px] uppercase font-black bg-emerald-100 text-emerald-800 rounded-full border border-emerald-200">
                                      Activo
                                    </span>
                                  ) : (
                                    <span className="px-2.5 py-0.5 text-[10px] uppercase font-black bg-slate-100 text-slate-600 rounded-full border border-slate-200">
                                      Inactivo
                                    </span>
                                  )}
                                  {lot.is_suspended && (
                                    <span className="px-2.5 py-0.5 text-[10px] uppercase font-black bg-rose-100 text-rose-800 rounded-full border border-rose-200">
                                      Suspendido
                                    </span>
                                  )}
                                </h3>
                              </div>
                              <div className="p-3 bg-indigo-50 rounded-2xl border border-indigo-100 shrink-0">
                                <Building2
                                  size={18}
                                  className="text-indigo-600"
                                />
                              </div>
                            </div>
                            <p className="text-xs text-amber-800 font-mono font-bold bg-amber-50 inline-block px-2.5 py-1 rounded-xl border border-amber-200 w-max mb-2">
                              NIT: {lot.nit}
                            </p>
                            <p className="text-xs text-slate-600 font-medium mb-2 line-clamp-2 h-10">
                              {lot.address}
                            </p>

                            {lot.features && (
                              <div className="flex flex-wrap gap-1 mt-2 mb-2">
                                {lot.features.whatsapp_receipts && (
                                  <span className="px-2 py-0.5 text-[10px] font-bold bg-green-100 text-green-700 rounded">
                                    WhatsApp
                                  </span>
                                )}
                                {lot.features.monthly_subscribers && (
                                  <span className="px-2 py-0.5 text-[10px] font-bold bg-indigo-100 text-slate-700 rounded">
                                    Abonados
                                  </span>
                                )}
                                {lot.features.multiple_employees && (
                                  <span className="px-2 py-0.5 text-[10px] font-bold bg-orange-100 text-orange-700 rounded">
                                    Empleados
                                  </span>
                                )}
                                {lot.features.reports && (
                                  <span className="px-2 py-0.5 text-[10px] font-bold bg-purple-100 text-purple-700 rounded">
                                    Reportes
                                  </span>
                                )}
                                {lot.features.pdf_exports && (
                                  <span className="px-2 py-0.5 text-[10px] font-bold bg-red-100 text-red-700 rounded">
                                    Exportar PDF
                                  </span>
                                )}
                              </div>
                            )}

                            <div className="mt-auto space-y-3">
                              <div className="pt-4 border-t border-slate-200 ">
                                <h4 className="text-xs font-extrabold text-slate-600 uppercase tracking-wider mb-2">
                                  Administradores ({lotAdmins.length})
                                </h4>
                                {lotAdmins.length > 0 ? (
                                  <ul className="space-y-1">
                                    {lotAdmins.map((admin) => (
                                      <li
                                        key={admin.id}
                                        className="text-sm text-slate-700  flex items-center justify-between group/admin"
                                      >
                                        <div className="flex items-center gap-3">
                                          <div className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                                          <span className="truncate max-w-[120px]">
                                            {admin.email.replace(
                                              "@parkingapp.local",
                                              "",
                                            )}
                                          </span>
                                        </div>
                                        <button
                                          onClick={() =>
                                            handleDeleteAdmin(
                                              admin.id,
                                              admin.email,
                                            )
                                          }
                                          className="text-red-400 hover:text-white hover:bg-red-500 rounded-full transition-all p-1 w-6 h-6 flex items-center justify-center shadow-sm border border-red-50 active:scale-95"
                                          title="Eliminar administrador"
                                        >
                                          <Trash2 size={14} />
                                        </button>
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="text-xs text-slate-600 italic">
                                    Sin administradores
                                  </p>
                                )}
                              </div>

                              <div className="pt-3 border-t border-slate-100 ">
                                <div className="flex justify-between items-center mb-2">
                                  <h4 className="text-xs font-extrabold text-slate-600 uppercase tracking-wider">
                                    Empleados ({lotEmployees.length})
                                  </h4>
                                </div>
                                {lotEmployees.length > 0 ? (
                                  <ul className="space-y-1">
                                    {lotEmployees.slice(0, 3).map((emp) => (
                                      <li
                                        key={emp.id}
                                        className="text-sm text-slate-700  flex items-center gap-3"
                                      >
                                        <div className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
                                        <span className="truncate">
                                          {emp.email.replace(
                                            "@parkingapp.local",
                                            "",
                                          )}
                                        </span>
                                      </li>
                                    ))}
                                    {lotEmployees.length > 3 && (
                                      <li className="text-xs text-slate-600 font-bold pl-3 pt-1">
                                        +{lotEmployees.length - 3} empleados
                                        más...
                                      </li>
                                    )}
                                  </ul>
                                ) : (
                                  <p className="text-xs text-slate-600 italic">
                                    Sin empleados
                                  </p>
                                )}
                              </div>

                              <div className="pt-4 border-t border-slate-200  mt-4">
                                <h4 className="text-xs font-extrabold text-slate-600 uppercase tracking-wider mb-3">
                                  Acceso y Suspensión
                                </h4>
                                <div className="space-y-3">
                                  <div>
                                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                                      Fecha de Expiración
                                    </label>
                                    <input
                                      type="date"
                                      value={
                                        lot.subscription_end_date
                                          ? new Date(lot.subscription_end_date)
                                              .toISOString()
                                              .split("T")[0]
                                          : ""
                                      }
                                      onChange={(e) => {
                                        const newDate = e.target.value
                                          ? new Date(
                                              e.target.value,
                                            ).toISOString()
                                          : null;
                                        handleUpdateSubscription(
                                          lot.id,
                                          newDate,
                                          lot.is_suspended || false,
                                        );
                                      }}
                                      className="w-full px-2 py-1.5 border border-slate-200  rounded-3xl outline-none text-sm bg-white  focus:border-indigo-500"
                                    />
                                  </div>

                                  <label className="flex items-center gap-3 cursor-pointer p-3 border border-slate-200  rounded-3xl hover:bg-white  transition-colors bg-white ">
                                    <input
                                      type="checkbox"
                                      checked={lot.is_suspended || false}
                                      onChange={(e) =>
                                        handleUpdateSubscription(
                                          lot.id,
                                          lot.subscription_end_date,
                                          e.target.checked,
                                        )
                                      }
                                      className="w-4 h-4 text-red-600 rounded border-slate-300  focus:ring-red-500"
                                    />
                                    <span className="text-slate-700  font-bold text-[13px]">
                                      Bloquear Servicio (Suspendido)
                                    </span>
                                  </label>
                                </div>
                              </div>

                              <div className="pt-4 border-t border-slate-200  flex justify-between text-[11px] text-slate-600 font-bold mt-3">
                                <span>Capacidad: {lot.capacity}</span>
                                <span>
                                  Creado:{" "}
                                  {new Date(
                                    lot.created_at,
                                  ).toLocaleDateString()}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                    })}
                    </div>
                  )}
              </div>
            </div>
          )}

          {/* TAB: ADMINISTRADORES */}
          {activeTab === "admins" && (
            <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="bg-white  p-6 rounded-3xl shadow-md border border-slate-100  max-w-2xl mx-auto">
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-3 bg-emerald-100 text-emerald-600 rounded-3xl">
                    <UserPlus size={24} />
                  </div>
                  <h2 className="text-xl font-extrabold text-slate-900 ">
                    {newAdmin.testMode
                      ? "Crear cuenta de operario de prueba"
                      : "Crear Administrador"}
                  </h2>
                </div>

                <form onSubmit={handleCreateAdmin} className="space-y-5">
                  <div>
                    <label className="block text-sm font-bold text-slate-700  mb-1">
                      Parqueadero Asignado
                    </label>
                    <select
                      value={newAdmin.parkingLotId}
                      onChange={(e) =>
                        setNewAdmin({
                          ...newAdmin,
                          parkingLotId: e.target.value,
                        })
                      }
                      className="w-full p-3 border border-slate-200  rounded-3xl focus:ring-2 focus:ring-emerald-500 outline-none bg-white "
                    >
                      <option value="">Seleccione un parqueadero</option>
                      {parkingLots
                        .filter((lot) => !newAdmin.testMode || lot.is_demo)
                        .map((lot) => (
                        <option key={lot.id} value={lot.id}>
                          {lot.name} - {lot.address}
                        </option>
                      ))}
                    </select>
                  </div>
                  <label className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                    <input
                      type="checkbox"
                      checked={newAdmin.testMode}
                      onChange={(event) => {
                        const enabled = event.target.checked;
                        const demoLot = parkingLots.find((lot) => lot.is_demo);
                        setNewAdmin({
                          ...newAdmin,
                          testMode: enabled,
                          parkingLotId: enabled
                            ? demoLot?.id || ""
                            : newAdmin.parkingLotId,
                        });
                      }}
                      className="mt-1"
                    />
                    <span>
                      <span className="block text-sm font-bold text-slate-900">
                        Modo Prueba: Acceso total temporal
                      </span>
                      <span className="mt-1 block text-xs text-slate-600">
                        Solo habilitado para una cuenta de operario asignada a un parqueadero de demostración.
                      </span>
                    </span>
                  </label>
                  {newAdmin.testMode && (
                    <label className="block text-sm font-bold text-slate-700">
                      Fecha de vencimiento (opcional)
                      <input
                        type="date"
                        value={newAdmin.testExpiresAt}
                      min={dateInputInBogota(new Date())}
                        onChange={(event) =>
                          setNewAdmin({
                            ...newAdmin,
                            testExpiresAt: event.target.value,
                          })
                        }
                        className="mt-1 w-full rounded-3xl border border-slate-200 p-3 font-normal"
                      />
                    </label>
                  )}
                  <div>
                    <label className="block text-sm font-bold text-slate-700  mb-1">
                      Usuario
                    </label>
                    <input
                      type="text"
                      value={newAdmin.username}
                      onChange={(e) =>
                        setNewAdmin({ ...newAdmin, username: e.target.value })
                      }
                      className="w-full p-3 border border-slate-200  rounded-3xl focus:ring-2 focus:ring-emerald-500 outline-none"
                      placeholder="ej. admin1"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700  mb-1">
                      Contraseña
                    </label>
                    <div className="relative">
                      <input
                        type={showAdminPassword ? "text" : "password"}
                        value={newAdmin.password}
                        onChange={(e) =>
                          setNewAdmin({ ...newAdmin, password: e.target.value })
                        }
                        className="w-full p-3 border border-slate-200  rounded-3xl focus:ring-2 focus:ring-emerald-500 outline-none pr-12"
                        placeholder="Mínimo 6 caracteres"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPassword(!showAdminPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-600 hover:text-slate-600  transition-colors"
                      >
                        {showAdminPassword ? (
                          <EyeOff size={18} />
                        ) : (
                          <Eye size={18} />
                        )}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={isCreatingAdmin}
                    className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white rounded-3xl font-bold transition-colors flex items-center justify-center gap-3 mt-2 min-w-[240px]"
                  >
                    {isCreatingAdmin ? (
                      <Spinner size={20} className="text-white" />
                    ) : (
                      <UserPlus size={20} className="text-white" />
                    )}
                    {isCreatingAdmin
                      ? "Creando..."
                      : newAdmin.testMode
                        ? "Crear cuenta de prueba"
                        : "Crear Administrador"}
                  </button>
                </form>
              </div>

              <div className="bg-white  p-6 rounded-3xl shadow-md border border-slate-100  max-w-2xl mx-auto">
                <h2 className="text-xl font-extrabold text-slate-900  mb-6">
                  Administradores Registrados
                </h2>
                {admins.length === 0 ? (
                  <p className="text-slate-600 text-center py-8 bg-slate-50  rounded-3xl border border-dashed border-slate-200 ">
                    No hay administradores registrados aún.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {admins.map((admin) => (
                      <div
                        key={admin.id}
                        className="p-4 border border-slate-100  rounded-3xl flex items-center justify-between hover:border-emerald-100 transition-colors bg-slate-50  group"
                      >
                        <div className="flex items-center gap-4">
                          <div className="w-10 h-10 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center font-bold">
                            {admin.email.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className="font-extrabold text-slate-900 ">
                              {admin.email.split("@")[0]}
                            </p>
                            <p className="text-sm text-slate-600 flex items-center gap-1">
                              <Building2 size={14} />
                              {admin.parking_lots?.name ||
                                "Sin parqueadero asignado"}
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={() =>
                            handleDeleteAdmin(admin.id, admin.email)
                          }
                          className="w-10 h-10 flex items-center justify-center text-red-500 hover:text-white bg-red-50 hover:bg-red-500 rounded-full transition-all shadow-sm border border-red-100 hover:shadow-md active:scale-95"
                          title="Eliminar administrador"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white p-6 rounded-3xl shadow-md border border-slate-100 max-w-2xl mx-auto">
                <h2 className="text-xl font-extrabold text-slate-900 mb-2">
                  Cuentas de prueba
                </h2>
                <p className="text-sm text-slate-600 mb-5">
                  Solo se muestran operarios vinculados al parqueadero de demostración.
                </p>
                {employees.filter((employee) =>
                  parkingLots.some(
                    (lot) =>
                      lot.id === employee.parking_lot_id && lot.is_demo,
                  ),
                ).length === 0 ? (
                  <p className="rounded-3xl border border-dashed border-slate-200 bg-slate-50 py-8 text-center text-slate-600">
                    No hay cuentas de demostración.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {employees
                      .filter((employee) =>
                        parkingLots.some(
                          (lot) =>
                            lot.id === employee.parking_lot_id && lot.is_demo,
                        ),
                      )
                      .map((employee) => {
                        const expiryValue =
                          testExpiryDrafts[employee.id] ??
                          (employee.test_mode_expires_at
                            ? dateInputInBogota(employee.test_mode_expires_at)
                            : "") ??
                          "";
                        const expired =
                          employee.test_mode_expires_at &&
                          new Date(employee.test_mode_expires_at).getTime() <=
                            currentTime;
                        const active =
                          Boolean(employee.test_mode_enabled) && !expired;

                        return (
                          <div
                            key={employee.id}
                            className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <p className="font-bold text-slate-900">
                                  {employee.email}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {employee.parking_lots?.name}
                                </p>
                              </div>
                              <span
                                className={`rounded-full px-3 py-1 text-xs font-bold ${
                                  active
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-slate-200 text-slate-600"
                                }`}
                              >
                                {active ? "Acceso temporal activo" : "Acceso temporal inactivo"}
                              </span>
                            </div>
                            <div className="mt-4 flex flex-wrap items-end gap-3">
                              <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                                <input
                                  type="checkbox"
                                  checked={Boolean(employee.test_mode_enabled)}
                                  onChange={(event) =>
                                    void handleUpdateTestMode(
                                      employee.id,
                                      event.target.checked,
                                      expiryValue,
                                    )
                                  }
                                />
                                Modo Prueba: Acceso total temporal
                              </label>
                              <label className="min-w-48 flex-1 text-xs font-semibold text-slate-600">
                                Vence (opcional)
                                <input
                                  type="date"
                                  min={dateInputInBogota(new Date())}
                                  value={expiryValue}
                                  onChange={(event) =>
                                    setTestExpiryDrafts((drafts) => ({
                                      ...drafts,
                                      [employee.id]: event.target.value,
                                    }))
                                  }
                                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2"
                                />
                              </label>
                              <button
                                type="button"
                                disabled={savingTestMode === employee.id}
                                onClick={() =>
                                  void handleUpdateTestMode(
                                    employee.id,
                                    Boolean(employee.test_mode_enabled),
                                    expiryValue,
                                  )
                                }
                                className="rounded-xl bg-indigo-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                              >
                                {savingTestMode === employee.id
                                  ? "Guardando..."
                                  : "Guardar"}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: MÉTRICAS */}
          {activeTab === "metrics" && (
            <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="bg-white  p-6 rounded-3xl shadow-md border border-slate-100 ">
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-3 bg-sky-100 text-sky-600 rounded-3xl">
                    <BarChart3 size={24} />
                  </div>
                  <div>
                    <h2 className="text-xl font-extrabold text-slate-900 ">
                      Métricas y Rentabilidad
                    </h2>
                    <p className="text-sm text-slate-600">
                      Consulta los ingresos registrados por arqueos de caja en
                      los últimos 30 días
                    </p>
                  </div>
                </div>

                {loadingMetrics ? (
                  <div className="flex justify-center p-8">
                    <Spinner size={32} className="text-slate-800" />
                  </div>
                ) : metrics.length === 0 ? (
                  <p className="text-center text-slate-600 italic p-8 bg-slate-50  rounded-3xl">
                    No hay registros de cierres de caja en los últimos 30 días.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 ">
                          <th className="py-3 px-5 text-sm font-extrabold text-slate-600 ">
                            Fecha
                          </th>
                          <th className="py-3 px-5 text-sm font-extrabold text-slate-600 ">
                            Parqueadero
                          </th>
                          <th className="py-3 px-5 text-sm font-extrabold text-slate-600 ">
                            Ingresos esperados
                          </th>
                          <th className="py-3 px-5 text-sm font-extrabold text-slate-600 ">
                            Retiros de caja
                          </th>
                          <th className="py-3 px-5 text-sm font-extrabold text-slate-600 ">
                            Total neto
                          </th>
                          <th className="py-3 px-5 text-sm font-extrabold text-slate-600 ">
                            Cierre Por
                          </th>
                          <th className="py-3 px-5 text-sm font-extrabold text-slate-600 text-center">
                            Reporte
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {metrics.map((m) => (
                          <tr key={m.id} className="hover:bg-slate-50 ">
                            <td className="py-3 px-5 text-sm text-slate-800 ">
                              {new Date(m.closed_at).toLocaleDateString(
                                "es-CO",
                                {
                                  year: "numeric",
                                  month: "short",
                                  day: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                },
                              )}
                            </td>
                            <td className="py-3 px-5 text-sm text-slate-800  font-bold">
                              {m.parking_lots?.name || "Desconocido"}
                            </td>
                            <td className="py-3 px-5 text-sm text-slate-800 ">
                              {new Intl.NumberFormat("es-CO", {
                                style: "currency",
                                currency: "COP",
                              }).format(
                                Number(
                                  m.expected_revenue ??
                                    m.expected_amount ??
                                    m.amount ??
                                    0,
                                ),
                              )}
                            </td>
                            <td className="py-3 px-5 text-sm text-slate-600">
                              {new Intl.NumberFormat("es-CO", {
                                style: "currency",
                                currency: "COP",
                              }).format(Number(m.withdrawn_amount ?? 0))}
                            </td>
                            <td className="py-3 px-5 text-sm text-slate-800  font-bold">
                              {new Intl.NumberFormat("es-CO", {
                                style: "currency",
                                currency: "COP",
                              }).format(
                                Number(
                                  m.total_revenue ??
                                    Number(
                                      m.expected_revenue ??
                                        m.expected_amount ??
                                        m.amount ??
                                        0,
                                    ) -
                                      Number(m.withdrawn_amount ?? 0),
                                ),
                              )}
                            </td>
                            <td className="py-3 px-5 text-sm text-slate-600">
                              {m.profiles?.full_name ||
                                m.profiles?.email ||
                                "Sistema"}
                            </td>
                            <td className="py-3 px-5 text-sm text-center">
                              <button
                                onClick={() => handleDownloadReport(m)}
                                disabled={isExporting === m.id}
                                className="p-2 text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors disabled:opacity-50"
                                title="Descargar reporte detallado"
                              >
                                {isExporting === m.id ? (
                                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-indigo-600 mx-auto"></div>
                                ) : (
                                  <Download size={18} />
                                )}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: CONFIGURACIÓN */}
          {activeTab === "settings" && (
            <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="bg-white  p-6 rounded-3xl shadow-md border border-slate-100  max-w-2xl mx-auto">
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-3 bg-amber-100 text-amber-600 rounded-3xl">
                    <Settings size={24} />
                  </div>
                  <div>
                    <h2 className="text-xl font-extrabold text-slate-900 ">
                      Configuración Global
                    </h2>
                    <p className="text-sm text-slate-600">
                      Estos datos aparecerán en los recibos
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSaveSettings} className="space-y-6">
                  <div>
                    <label className="block text-sm font-bold text-slate-700  mb-1">
                      Nombre de la Aplicación / Empresa
                    </label>
                    <input
                      type="text"
                      value={appSettings.app_name}
                      onChange={(e) =>
                        setAppSettings({
                          ...appSettings,
                          app_name: e.target.value,
                        })
                      }
                      className="w-full p-3 border border-slate-200  rounded-3xl focus:ring-2 focus:ring-amber-500 outline-none"
                      placeholder="Ej. NexoPark"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-bold text-slate-700  mb-2">
                      Logo de la Empresa
                    </label>
                    <div className="flex flex-col sm:flex-row items-center gap-6 p-4 border-2 border-dashed border-slate-200  rounded-3xl bg-slate-50 ">
                      <div className="w-24 h-24 rounded-full overflow-hidden flex-shrink-0 flex items-center justify-center bg-white  border-4 border-white shadow-md border border-slate-100">
                        {appSettings.logo_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={appSettings.logo_url}
                            alt="Logo preview"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Car size={40} className="text-slate-600" />
                        )}
                      </div>

                      <div className="flex-1 w-full">
                        <label className="cursor-pointer flex items-center justify-center gap-3 w-full py-3 px-5 bg-white  border border-slate-300  hover:bg-slate-50  text-slate-700  rounded-3xl font-bold transition-colors text-sm">
                          <ImageIcon size={18} />
                          <span>Subir Imagen</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleImageUpload}
                            className="hidden"
                          />
                        </label>
                        <p className="text-xs text-slate-600 mt-2 text-center sm:text-left">
                          Recomendado: Imagen cuadrada (PNG/JPG). Máx 2MB.
                        </p>
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="w-full py-3 bg-amber-600 hover:bg-amber-700 disabled:bg-amber-400 text-white rounded-3xl font-bold transition-colors flex items-center justify-center gap-3 min-w-[240px]"
                  >
                    {savingSettings ? (
                      <Spinner size={20} className="text-white" />
                    ) : (
                      <Settings size={20} />
                    )}
                    {savingSettings ? "Guardando..." : "Guardar Configuración"}
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal de Edición de Parqueadero */}
      {editingLot && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 text-slate-900 rounded-3xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between p-6 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-indigo-50 text-indigo-600 rounded-2xl border border-indigo-100">
                  <Building2 size={20} />
                </div>
                <h3 className="text-xl font-extrabold text-slate-900">
                  Editar Parqueadero
                </h3>
              </div>
              <button
                onClick={() => setEditingLot(null)}
                className="text-slate-400 hover:text-slate-600 transition-colors bg-slate-50 p-2 rounded-xl border border-slate-200"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-6">
              <form
                id="edit-lot-form"
                onSubmit={handleUpdateParkingLot}
                className="space-y-6"
              >
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                      Nombre
                    </label>
                    <input
                      type="text"
                      value={editingLot.name}
                      onChange={(e) =>
                        setEditingLot({ ...editingLot, name: e.target.value })
                      }
                      className="w-full p-3.5 bg-slate-50 border border-slate-200 text-slate-900 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                      NIT
                    </label>
                    <input
                      type="text"
                      value={editingLot.nit}
                      onChange={(e) =>
                        setEditingLot({ ...editingLot, nit: e.target.value })
                      }
                      className="w-full p-3.5 bg-slate-50 border border-slate-200 text-slate-900 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                      Dirección
                    </label>
                    <input
                      type="text"
                      value={editingLot.address}
                      onChange={(e) =>
                        setEditingLot({
                          ...editingLot,
                          address: e.target.value,
                        })
                      }
                      className="w-full p-3.5 bg-slate-50 border border-slate-200 text-slate-900 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm font-semibold"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100">
                  <h4 className="font-extrabold text-slate-900 mb-4">
                    Opciones de Parqueadero
                  </h4>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <label className="flex items-center gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-2xl cursor-pointer hover:bg-slate-100 transition-colors">
                      <input
                        type="checkbox"
                        checked={
                          editingLot.features?.require_device_approval || false
                        }
                        onChange={(e) =>
                          setEditingLot({
                            ...editingLot,
                            features: {
                              ...editingLot.features,
                              require_device_approval: e.target.checked,
                            },
                          })
                        }
                        className="w-5 h-5 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                      />
                      <div>
                        <div className="font-bold text-slate-900 text-sm">
                          Seguridad de Equipos
                        </div>
                        <div className="text-xs text-slate-500">
                          Requiere aprobar dispositivos antes de ingresar
                        </div>
                      </div>
                    </label>

                    <label className="flex items-center gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-2xl cursor-pointer hover:bg-slate-100 transition-colors">
                      <input
                        type="checkbox"
                        checked={
                          editingLot.features?.whatsapp_receipts || false
                        }
                        onChange={(e) =>
                          setEditingLot({
                            ...editingLot,
                            features: {
                              ...editingLot.features,
                              whatsapp_receipts: e.target.checked,
                            },
                          })
                        }
                        className="w-5 h-5 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                      />
                      <div>
                        <div className="font-bold text-slate-900 text-sm">
                          Recibos por WhatsApp
                        </div>
                        <div className="text-xs text-slate-500">
                          Permitir el envío de recibos por WhatsApp
                        </div>
                      </div>
                    </label>

                    <label className="flex items-center gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-2xl cursor-pointer hover:bg-slate-100 transition-colors">
                      <input
                        type="checkbox"
                        checked={
                          editingLot.features?.monthly_subscribers || false
                        }
                        onChange={(e) =>
                          setEditingLot({
                            ...editingLot,
                            features: {
                              ...editingLot.features,
                              monthly_subscribers: e.target.checked,
                            },
                          })
                        }
                        className="w-5 h-5 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                      />
                      <div>
                        <div className="font-bold text-slate-900 text-sm">
                          Abonados (Mensualidades)
                        </div>
                        <div className="text-xs text-slate-500">
                          Gestión de vehículos mensuales
                        </div>
                      </div>
                    </label>

                    <label className="flex items-center gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-2xl cursor-pointer hover:bg-slate-100 transition-colors">
                      <input
                        type="checkbox"
                        checked={
                          editingLot.features?.multiple_employees || false
                        }
                        onChange={(e) =>
                          setEditingLot({
                            ...editingLot,
                            features: {
                              ...editingLot.features,
                              multiple_employees: e.target.checked,
                            },
                          })
                        }
                        className="w-5 h-5 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                      />
                      <div>
                        <div className="font-bold text-slate-900 text-sm">
                          Múltiples Empleados
                        </div>
                        <div className="text-xs text-slate-500">
                          Permite roles y cuentas extra
                        </div>
                      </div>
                    </label>

                    <label className="flex items-center gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-2xl cursor-pointer hover:bg-slate-100 transition-colors">
                      <input
                        type="checkbox"
                        checked={editingLot.features?.reports || false}
                        onChange={(e) =>
                          setEditingLot({
                            ...editingLot,
                            features: {
                              ...editingLot.features,
                              reports: e.target.checked,
                            },
                          })
                        }
                        className="w-5 h-5 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                      />
                      <div>
                        <div className="font-bold text-slate-900 text-sm">
                          Reportes Avanzados
                        </div>
                        <div className="text-xs text-slate-500">
                          Cierres de caja y analíticas
                        </div>
                      </div>
                    </label>

                    <label className="flex items-center gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-2xl cursor-pointer hover:bg-slate-100 transition-colors">
                      <input
                        type="checkbox"
                        checked={editingLot.features?.pdf_exports || false}
                        onChange={(e) =>
                          setEditingLot({
                            ...editingLot,
                            features: {
                              ...editingLot.features,
                              pdf_exports: e.target.checked,
                            },
                          })
                        }
                        className="w-5 h-5 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                      />
                      <div>
                        <div className="font-bold text-slate-900 text-sm">
                          Exportar a PDF
                        </div>
                        <div className="text-xs text-slate-500">
                          Permitir exportar recibos en PDF
                        </div>
                      </div>
                    </label>
                  </div>
                </div>
              </form>
            </div>

            <div className="p-6 border-t border-slate-100 flex justify-end gap-3 bg-slate-50 rounded-b-2xl">
              <button
                type="button"
                onClick={() => setEditingLot(null)}
                className="px-6 py-3.5 text-slate-600 hover:bg-slate-200 bg-slate-100 font-bold rounded-2xl border border-slate-200 transition-colors text-sm"
              >
                Cancelar
              </button>
              <button
                type="submit"
                form="edit-lot-form"
                disabled={isEditingLot}
                className="px-6 py-3.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-bold rounded-3xl transition-colors flex items-center justify-center gap-3 min-w-[200px]"
              >
                {isEditingLot && (
                  <Spinner size={16} className="text-white" />
                )}
                {isEditingLot ? "Guardando..." : "Guardar Cambios"}
              </button>
            </div>
          </div>
        </div>
      )}
      <ConfirmModal
        isOpen={deleteModal.isOpen}
        title="Eliminar Parqueadero"
        message={`¿Estás seguro de que deseas eliminar permanentemente el parqueadero "${deleteModal.name}"? Esta acción eliminará todos los administradores, empleados, sesiones y registros asociados. No se puede deshacer.`}
        onConfirm={handleDeleteParkingLot}
        onCancel={closeDeleteModal}
        confirmText="Eliminar permanentemente"
        isLoading={deleteModal.isLoading}
      />

      <ConfirmModal
        isOpen={resetModal.isOpen}
        title="Reiniciar Parqueadero a Cero"
        message={`¿Estás seguro de que deseas vaciar TODOS los datos operativos (sesiones, cierres de caja, abonados, movimientos e inspecciones) de "${resetModal.name}"? Los administradores y empleados NO serán eliminados. Esta acción dejará el parqueadero desde cero.`}
        onConfirm={handleResetParkingLot}
        onCancel={closeResetModal}
        confirmText="Reiniciar a cero"
        isLoading={resetModal.isLoading}
      />
    </div>
  );
}
