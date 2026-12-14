"use client";

import { getSessionVehicle, toLocalDateInput, withNormalizedVehicle } from "@/lib/utils";
import styles from "./employee.module.css";
import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import {
  Car,
  LogOut,
  LogIn,
  Search,
  CheckCircle2,
  DollarSign,
  Clock,
  User,
  History,
  Menu,
  X,
  Home,
  Camera,
  Bike,
  Truck,
  AlertTriangle,
  Printer,
  ChevronDown,
  ReceiptText,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import EmployeeHistory from "./EmployeeHistory";
import PrivateSpaces from "./PrivateSpaces";
import ReceiptModal from "./ReceiptModal";
import ExitConfirmModal from "./ExitConfirmModal";
import Image from "next/image";
import InspectionsTab from "./InspectionsTab";
import CashMinorLegalization from "./CashMinorLegalization";
import {
  calculateFee,
  formatDateKey,
  resolveSessionPricing,
  type TariffRule,
} from "@/lib/pricing";
import {
  printThermalReceipt,
  isAndroidDevice,
  printerRecordToSettings,
  type ParkingPrinter,
} from "@/lib/thermal-printer";
import EmployeePrinterSelector from "@/components/printers/EmployeePrinterSelector";
import { publicExtraData } from "@/lib/cash";

import { sanitizeInput } from "@/lib/sanitize";
import { Spinner } from "@/components/ui/Spinner";
import { SuccessMessage } from "@/components/ui/SuccessMessage";
import { getErrorMessage } from "@/lib/error";
import { cashFields, fetchCashSummary, fetchIsCashPaused } from "@/lib/cash";
import { OccupancyGauge } from "@/components/ui/OccupancyGauge";
import { useOfflineQueue } from "@/hooks/useOfflineQueue";
import { DemoViewSwitcher } from "@/components/ui/DemoViewSwitcher";
import NativePrinterSettings from "@/components/printers/NativePrinterSettings";

// Validación segura de preferencias en localStorage
const ALLOWED_PREF_KEYS = [
  "pref_autoPrint",
  "pref_sound",
  "pref_confirmEntry",
  "pref_showNotes",
];

const getSecurePref = (key: string, defaultValue: boolean): boolean => {
  if (typeof window === "undefined" || !ALLOWED_PREF_KEYS.includes(key)) return defaultValue;
  try {
    const value = localStorage.getItem(key);
    if (value === "true") return true;
    if (value === "false") return false;
    return defaultValue;
  } catch (e) {
    return defaultValue;
  }
};

const setSecurePref = (key: string, value: boolean): void => {
  if (typeof window === "undefined" || !ALLOWED_PREF_KEYS.includes(key)) return;
  try {
    localStorage.setItem(key, value ? "true" : "false");
  } catch (e) {
    console.error("Error setting preference", e);
  }
};

function getSessionPricing(
  session: { pricing_config_snapshot?: unknown; vehicles?: { type?: string } },
  tariffs: TariffRule[],
  parkingLot: any,
) {
  return resolveSessionPricing(
    session.pricing_config_snapshot,
    session.vehicles?.type || "",
    tariffs,
    {
      entry_grace_period_mins: parkingLot?.entry_grace_period_mins,
      shift_grace_period_mins: parkingLot?.shift_grace_period_mins,
      ...(parkingLot?.settings?.pricing || {}),
    },
  );
}

export default function EmployeePage() {
  const router = useRouter();
  const offline = useOfflineQueue();
  const [activeTab, setActiveTab] = useState("operation");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Shift state
  const [shiftName, setShiftName] = useState("");
  const [isShiftSet, setIsShiftSet] = useState(false);

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<any>(null);
  const [parkingLot, setParkingLot] = useState<any>(null);
  const [appSettings, setAppSettings] = useState<any>(null);
  const [activeSessions, setActiveSessions] = useState<any[]>([]);
  const [subscribers, setSubscribers] = useState<any[]>([]);
  const [blacklistedCount, setBlacklistedCount] = useState<number>(0);
  const [tariffs, setTariffs] = useState<any[]>([]);
  const [specialTariffs, setSpecialTariffs] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showConfirmEntry, setShowConfirmEntry] = useState(false);
  const [confirmExitSession, setConfirmExitSession] = useState<any | null>(null);

  // Search in Active Sessions
  const [activeSearchQuery, setActiveSearchQuery] = useState("");

  // Preferencias Opcionales
  const [showPreferences, setShowPreferences] = useState(false);
  const [prefAutoPrint, setPrefAutoPrint] = useState(false);
  const [prefSound, setPrefSound] = useState(true);
  const [prefConfirmEntry, setPrefConfirmEntry] = useState(true);
  const [prefShowNotes, setPrefShowNotes] = useState(false);
  const [prefRequirePhoto, setPrefRequirePhoto] = useState(false);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);

  // Receipt Modal
  const [selectedSession, setSelectedSession] = useState<any>(null);
  const [showReceipt, setShowReceipt] = useState(false);
  const [viewingSession, setViewingSession] = useState<any>(null);
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [activePrinter, setActivePrinter] = useState<ParkingPrinter | null>(null);
  const [showPrinterModal, setShowPrinterModal] = useState(false);

  // Form states
  const [plate, setPlate] = useState("");
  const [debouncedPlate, setDebouncedPlate] = useState("");
  const [type, setType] = useState("carros");
  const [isNewVehicle, setIsNewVehicle] = useState(true);
  const [extraData, setExtraData] = useState<Record<string, string>>({});
  const [previousObservation, setPreviousObservation] = useState<{ text?: string, photoUrl?: string } | null>(null);
  const [usePreviousObservation, setUsePreviousObservation] = useState(false);
  const [blacklistAlert, setBlacklistAlert] = useState<{
    plate: string;
    reason: string;
  } | null>(null);

  const [activeSpecialTariff, setActiveSpecialTariff] = useState<any>(null);

  // Exit form states
  const [exitPlate, setExitPlate] = useState("");
  const [fee, setFee] = useState("");

  const [isSubmittingEntry, setIsSubmittingEntry] = useState(false);
  const [isSubmittingExit, setIsSubmittingExit] = useState<string | null>(null);
  const [accumulatedRevenue, setAccumulatedRevenue] = useState(0);

  useEffect(() => {
    const loadActivePrinter = async () => {
      if (!parkingLot?.id) return;
      try {
        const { data: { user } } = await supabase.auth.getUser();
        const [printersRes, reqRes] = await Promise.all([
          supabase
            .from("parking_printers")
            .select("*")
            .eq("parking_lot_id", parkingLot.id)
            .eq("is_active", true)
            .order("is_default", { ascending: false }),
          user
            ? supabase
                .from("printer_config_requests")
                .select("printer_id, status, expires_at")
                .eq("parking_lot_id", parkingLot.id)
                .eq("employee_id", user.id)
                .eq("status", "approved")
            : Promise.resolve({ data: [], error: null }),
        ]);

        if (printersRes.error || !printersRes.data) return;
        const list = printersRes.data as ParkingPrinter[];
        const savedId =
          typeof window !== "undefined"
            ? localStorage.getItem(`active_printer_${parkingLot.id}`)
            : null;
        const now = new Date();
        const approvedReqs = (reqRes.data || []).filter(
          (r: any) => !r.expires_at || new Date(r.expires_at) > now,
        );

        const savedPrinter = savedId ? list.find((p) => p.id === savedId) : null;
        const isSavedAuthorized =
          savedPrinter &&
          (savedPrinter.is_default ||
            approvedReqs.some(
              (r: any) => r.printer_id === savedPrinter.id || r.printer_id === null,
            ));

        if (isSavedAuthorized && savedPrinter) {
          setActivePrinter(savedPrinter);
        } else {
          setActivePrinter(list.find((p) => p.is_default) || list[0] || null);
        }
      } catch {
        // Respaldo silencioso si la migración aún no se ha aplicado
      }
    };
    loadActivePrinter();
  }, [parkingLot?.id]);

  const activePrinterSettings = activePrinter
    ? printerRecordToSettings(activePrinter)
    : parkingLot?.settings?.printer;

  const fetchRevenue = useCallback(async (id: string) => {
    try {
      const summary = await fetchCashSummary(id);
      setAccumulatedRevenue(summary.revenue);
    } catch (err) {
      console.error("No se pudo calcular el recaudo del turno", err);
    }
  }, []);

  const fetchParkingLot = useCallback(
    async (id: string) => {
      const { data } = await supabase
        .from("parking_lots")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (data) {
        setParkingLot(data);
        if (data.allowed_vehicles && data.allowed_vehicles.length > 0) {
          setType(data.allowed_vehicles[0]);
        }

        if (data.settings) {
          if (typeof data.settings.autoPrint === "boolean")
            setPrefAutoPrint(data.settings.autoPrint);
          if (typeof data.settings.confirmEntry === "boolean")
            setPrefConfirmEntry(data.settings.confirmEntry);
          if (typeof data.settings.showNotes === "boolean")
            setPrefShowNotes(data.settings.showNotes);
          if (typeof data.settings.requirePhoto === "boolean")
            setPrefRequirePhoto(data.settings.requirePhoto);
        }
      }

      await fetchRevenue(id);

      const { data: appData } = await supabase
        .from("app_settings")
        .select("*")
        .limit(1)
        .maybeSingle();
      if (appData) setAppSettings(appData);

      const { data: tariffData } = await supabase
        .from("tariffs_v3")
        .select("*")
        .eq("parking_lot_id", id);
      if (tariffData) setTariffs(tariffData);

      const { data: specialData } = await supabase
        .from("special_tariffs")
        .select("*")
        .eq("parking_lot_id", id)
        .eq("is_active", true);
      if (specialData) setSpecialTariffs(specialData);

      setLoading(false);
    },
    [fetchRevenue],
  );

  const fetchActiveSessions = useCallback(async (parkingLotId: string) => {
    const { data } = await supabase
      .from("parking_sessions")
      .select("*, vehicles(*)")
      .eq("parking_lot_id", parkingLotId)
      .eq("status", "active")
      .order("receipt_number", { ascending: false })
      .order("entry_time", { ascending: false });
    setActiveSessions((data || []).map(withNormalizedVehicle));
  }, []);

  const fetchSubscribers = useCallback(async (parkingLotId: string) => {
    const { data } = await supabase
      .from("monthly_subscribers")
      .select("*")
      .eq("parking_lot_id", parkingLotId)
      .eq("is_active", true)
      .gte("end_date", toLocalDateInput())
      .lte("start_date", toLocalDateInput());

    if (data) setSubscribers(data);
  }, []);

  const fetchBlacklistedCount = useCallback(async (parkingLotId: string) => {
    const { count } = await supabase
      .from("blacklisted_vehicles")
      .select("*", { count: "exact", head: true })
      .eq("parking_lot_id", parkingLotId);
    if (count !== null) setBlacklistedCount(count);
  }, []);

  const checkUser = useCallback(async () => {
    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();
      if (sessionError) {
        console.error("Error verifying employee session:", sessionError);
        setError("No se pudo verificar la sesión por un problema de conexión. Intenta actualizar el panel.");
        setLoading(false);
        return;
      }
      if (!session) {
        router.replace("/login");
        return;
      }

      let profileData = null;
      let profileError = null;

      const { data: profileWithLots, error: errWithLots } = await supabase
        .from("profiles")
        .select("*, parking_lots(*)")
        .eq("id", session.user.id)
        .single();

      if (
        errWithLots &&
        (errWithLots.message.includes("is_suspended") ||
          errWithLots.message.includes("subscription_end_date"))
      ) {
        const { data: fallbackProfile, error: errFallback } = await supabase
          .from("profiles")
          .select(
            "*, parking_lots(id, name, nit, address, capacity, allowed_vehicles, show_revenue, created_at)",
          )
          .eq("id", session.user.id)
          .single();

        profileData = fallbackProfile;
        profileError = errFallback;
      } else {
        profileData = profileWithLots;
        profileError = errWithLots;
      }

      if (profileError) {
        console.error("Error loading employee profile:", profileError);
        setError("No se pudo cargar el perfil. Revisa tu conexión e intenta actualizar el panel.");
        setLoading(false);
        return;
      }
      if (profileData?.role !== "employee") {
        router.replace("/");
        return;
      }

      if (profileData.parking_lots && profileData.parking_lots.is_suspended) {
        await supabase.auth.signOut();
        router.replace("/login?error=suspended");
        return;
      }

      const subEnd = profileData.parking_lots?.subscription_end_date;
      if (subEnd && new Date(subEnd) < new Date()) {
        await supabase.auth.signOut();
        router.replace("/login?error=expired");
        return;
      }

      setProfile(profileData);
      fetchParkingLot(profileData.parking_lot_id);
      fetchActiveSessions(profileData.parking_lot_id);
      fetchSubscribers(profileData.parking_lot_id);
      fetchBlacklistedCount(profileData.parking_lot_id);
    } catch (err) {
      console.error("Error checking user:", err);
      setError(`No se pudo verificar el acceso: ${getErrorMessage(err)}`);
      setLoading(false);
    }
  }, [
    router,
    fetchParkingLot,
    fetchActiveSessions,
    fetchSubscribers,
    fetchBlacklistedCount,
  ]);

  const playBeep = useCallback((type: "success" | "error") => {
    if (getSecurePref("pref_sound", true)) {
      try {
        const audioCtx = new (
          window.AudioContext || (window as any).webkitAudioContext
        )();
        const oscillator = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        oscillator.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        if (type === "success") {
          oscillator.type = "sine";
          oscillator.frequency.setValueAtTime(800, audioCtx.currentTime);
          oscillator.frequency.exponentialRampToValueAtTime(
            1200,
            audioCtx.currentTime + 0.1,
          );
          gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
          gainNode.gain.exponentialRampToValueAtTime(
            0.01,
            audioCtx.currentTime + 0.1,
          );
          oscillator.start();
          oscillator.stop(audioCtx.currentTime + 0.1);
        } else {
          oscillator.type = "sawtooth";
          oscillator.frequency.setValueAtTime(300, audioCtx.currentTime);
          oscillator.frequency.exponentialRampToValueAtTime(
            150,
            audioCtx.currentTime + 0.2,
          );
          gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
          gainNode.gain.exponentialRampToValueAtTime(
            0.01,
            audioCtx.currentTime + 0.2,
          );
          oscillator.start();
          oscillator.stop(audioCtx.currentTime + 0.2);
        }
      } catch (e) {
        console.log("Audio not supported", e);
      }
    }
  }, []);

  useEffect(() => {
    try {
      const savedShift = localStorage.getItem("shiftName") || sessionStorage.getItem("shiftName");
      if (savedShift) {
        localStorage.setItem("shiftName", savedShift);
        sessionStorage.removeItem("shiftName");
        // Restaura el operador guardado únicamente después de hidratar en el navegador.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setShiftName(savedShift);
        setIsShiftSet(true);
      }
    } catch {
      setError("No se pudo recuperar el operador guardado en este dispositivo.");
    }

    setPrefAutoPrint(getSecurePref("pref_autoPrint", false));
    setPrefSound(getSecurePref("pref_sound", true));
    setPrefConfirmEntry(getSecurePref("pref_confirmEntry", true));
    setPrefShowNotes(getSecurePref("pref_showNotes", false));

    checkUser();
  }, [checkUser]);

  useEffect(() => {
    if (!parkingLot?.id) return;

    const channel = supabase
      .channel("public:parking_sessions:employee_active")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "parking_sessions",
          filter: `parking_lot_id=eq.${parkingLot.id}`,
        },
        () => {
          fetchActiveSessions(parkingLot.id);
          fetchRevenue(parkingLot.id);
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [parkingLot?.id, fetchActiveSessions, fetchRevenue]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedPlate(plate), 300);
    return () => clearTimeout(timer);
  }, [plate]);

  useEffect(() => {
    const searchVehicle = async () => {
      if (debouncedPlate.length >= 5) {
        let foundData = null;
        let newExtraData: Record<string, string> = {};

        const { data: vehicleData } = await supabase
          .from("vehicles")
          .select("*")
          .eq("parking_lot_id", parkingLot.id)
          .eq("plate", debouncedPlate.toUpperCase())
          .maybeSingle();

        if (vehicleData) {
          foundData = vehicleData;
          if (vehicleData.type) setType(vehicleData.type);
          newExtraData = { ...(vehicleData.custom_fields_data || {}) };

          if (vehicleData.brand && !newExtraData["Marca"] && !newExtraData["brand"])
            newExtraData["Marca"] = vehicleData.brand;
          if (vehicleData.color && !newExtraData["Color"] && !newExtraData["color"])
            newExtraData["Color"] = vehicleData.color;
          if (vehicleData.owner_name && !newExtraData["Propietario"] && !newExtraData["owner_name"])
            newExtraData["Propietario"] = vehicleData.owner_name;
        }

        if (parkingLot?.id) {
          const mainField = parkingLot.private_custom_fields?.find((f: any) => f.is_main)?.name;

          const { data: privateSpaces } = await supabase
            .from("private_parking_spaces")
            .select("custom_fields_data")
            .eq("parking_lot_id", parkingLot.id);

          if (privateSpaces) {
            const matchedSpace = privateSpaces.find((space) => {
              const cf = space.custom_fields_data || {};
              if (mainField && cf[mainField] && cf[mainField].toUpperCase() === debouncedPlate.toUpperCase()) {
                  return true;
              }
              const plateKey = Object.keys(cf).find(k => k.toLowerCase() === 'placa');
              if (plateKey && cf[plateKey]?.toUpperCase() === debouncedPlate.toUpperCase()) {
                return true;
              }
              return false;
            });

            if (matchedSpace) {
              foundData = matchedSpace;
              const cf = matchedSpace.custom_fields_data || {};

              Object.keys(cf).forEach(key => {
                 if (key.toLowerCase() !== 'placa' && key !== mainField && !newExtraData[key]) {
                     newExtraData[key] = cf[key];
                 }
              });
            }
          }

          let historyQuery = supabase
            .from("private_parking_history")
            .select("custom_fields_data, plate")
            .eq("parking_lot_id", parkingLot.id);

          if (mainField) {
             historyQuery = historyQuery.or(`plate.eq.${debouncedPlate.toUpperCase()},custom_fields_data->>${mainField}.ilike.${debouncedPlate}`);
          } else {
             historyQuery = historyQuery.eq("plate", debouncedPlate.toUpperCase());
          }

          const { data: historySpaces } = await historyQuery
            .order("released_at", { ascending: false })
            .limit(1)
            .maybeSingle();

          if (historySpaces) {
             foundData = historySpaces;
             const cf = historySpaces.custom_fields_data || {};
             Object.keys(cf).forEach(key => {
                 if (key.toLowerCase() !== 'placa' && key !== mainField && !newExtraData[key]) {
                     newExtraData[key] = cf[key];
                 }
              });
          }
        }

        const { data: previousSession } = await supabase
          .from("parking_sessions")
          .select("extra_data, vehicles!inner(plate)")
          .eq("parking_lot_id", parkingLot.id)
          .eq("vehicles.plate", debouncedPlate.toUpperCase())
          .not("exit_time", "is", null)
          .order("entry_time", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (previousSession && previousSession.extra_data) {
          const obs = previousSession.extra_data["Observaciones"];
          const photoUrl = previousSession.extra_data["observation_photo_url"];
          if (obs || photoUrl) {
            setPreviousObservation({ text: obs, photoUrl: photoUrl });
            setUsePreviousObservation(false);
          } else {
            setPreviousObservation(null);
            setUsePreviousObservation(false);
          }
        } else {
          setPreviousObservation(null);
          setUsePreviousObservation(false);
        }

        const matchingSpecial = specialTariffs.find(
          (st) => st.plate === debouncedPlate.toUpperCase() && st.is_active !== false
        );
        setActiveSpecialTariff(matchingSpecial || null);

        if (foundData) {
          setExtraData(newExtraData);
          setIsNewVehicle(false);
        } else {
          setIsNewVehicle(true);
          setExtraData({});
        }
      } else {
        setActiveSpecialTariff(null);
        setIsNewVehicle(true);
        setExtraData({});
        setPreviousObservation(null);
        setUsePreviousObservation(false);
      }
    };
    searchVehicle();
  }, [debouncedPlate, parkingLot?.id, parkingLot?.private_custom_fields, specialTariffs]);

  const logShiftAction = async (action: "login" | "logout", name: string) => {
    if (!parkingLot) return;
    try {
      await supabase.from("employee_logs").insert([
        {
          parking_lot_id: parkingLot.id,
          user_id: profile?.id,
          employee_name: name,
          action: action,
        },
      ]);
    } catch (e) {
      console.log("No se pudo registrar log");
    }
  };

  const handleStartShift = (e: React.FormEvent) => {
    e.preventDefault();
    const name = shiftName.trim();
    if (!name) return;
    try {
      localStorage.setItem("shiftName", name);
      sessionStorage.removeItem("shiftName");
    } catch {
      setError("No se pudo guardar el operador en este dispositivo. Revisa el almacenamiento del navegador.");
      return;
    }
    setShiftName(name);
    setIsShiftSet(true);
    void logShiftAction("login", name);
  };

  const handleEndShift = async () => {
    await logShiftAction("logout", shiftName);
    try {
      localStorage.removeItem("shiftName");
      sessionStorage.removeItem("shiftName");
    } catch {
      setError("No se pudo limpiar el operador guardado en este dispositivo.");
    }
    setIsShiftSet(false);
    setShiftName("");
    setActiveTab("operation");
  };

  const handleSearchPlate = (searchPlate: string) => {
    setPlate(searchPlate);
  };

  const handleEntrySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingEntry) return;

    setError("");
    setSuccess("");

    if (!plate || !type) {
      playBeep("error");
      setError("Placa y tipo son obligatorios");
      return;
    }

    if (activeSessions.length >= parkingLot.capacity) {
      playBeep("error");
      setError("El parqueadero está lleno. Por favor, solicite a la administración realizar un ingreso de emergencia si es necesario.");
      return;
    }

    if (prefShowNotes && prefRequirePhoto && !photoDataUrl) {
      playBeep("error");
      setError("Es obligatorio tomar una foto de observación");
      return;
    }

    if (prefConfirmEntry) {
      setShowConfirmEntry(true);
    } else {
      processEntry();
    }
  };

  const processEntry = async () => {
    if (!navigator.onLine) {
      setError("Sin conexión a internet. Requiere conexión para registrar entrada.");
      return;
    }
    setIsSubmittingEntry(true);
    setShowConfirmEntry(false);
    setError("");
    setSuccess("");

    const { data: blacklistedItem } = await supabase
      .from("blacklisted_vehicles")
      .select("reason")
      .eq("parking_lot_id", parkingLot.id)
      .eq("plate", plate.toUpperCase())
      .maybeSingle();

    if (blacklistedItem) {
      setBlacklistAlert({
        plate: plate.toUpperCase(),
        reason: blacklistedItem.reason,
      });
      setIsSubmittingEntry(false);
      return;
    }

    if (parkingLot?.custom_fields) {
      for (const field of parkingLot.custom_fields) {
        if (field.required && !extraData[field.name]) {
          setError(`El campo ${field.name} es obligatorio`);
          setIsSubmittingEntry(false);
          return;
        }
      }
    }

    let vehicleId = null;

    if (isNewVehicle) {
      const { data: newVehicle, error: vehicleError } = await supabase
        .from("vehicles")
        .insert([
          {
            parking_lot_id: parkingLot.id,
            plate: sanitizeInput(plate.toUpperCase()),
            type,
            brand: sanitizeInput(
              extraData["Marca"] || extraData["brand"] || "",
            ),
            color: sanitizeInput(
              extraData["Color"] || extraData["color"] || "",
            ),
            owner_name: sanitizeInput(
              extraData["Propietario"] || extraData["owner_name"] || "",
            ),
            custom_fields_data: extraData,
          },
        ])
        .select()
        .single();

      if (vehicleError) {
        setError("Error al registrar vehículo: " + vehicleError.message);
        setIsSubmittingEntry(false);
        return;
      }
      vehicleId = newVehicle.id;
    } else {
      const { data: existingVehicle } = await supabase
        .from("vehicles")
        .select("id, brand, color, owner_name, custom_fields_data")
        .eq("parking_lot_id", parkingLot.id)
        .eq("plate", plate.toUpperCase())
        .maybeSingle();

      if (existingVehicle) {
        vehicleId = existingVehicle.id;

        const mergedCustomFields = {
          ...(existingVehicle.custom_fields_data || {}),
          ...extraData,
        };

        await supabase
          .from("vehicles")
          .update({
            type,
            brand: sanitizeInput(
              extraData["Marca"] ||
                extraData["brand"] ||
                existingVehicle.brand ||
                "",
            ),
            color: sanitizeInput(
              extraData["Color"] ||
                extraData["color"] ||
                existingVehicle.color ||
                "",
            ),
            owner_name: sanitizeInput(
              extraData["Propietario"] ||
                extraData["owner_name"] ||
                existingVehicle.owner_name ||
                "",
            ),
            custom_fields_data: mergedCustomFields,
          })
          .eq("id", vehicleId);
      }
    }

    if (vehicleId) {
      const sanitizedExtraData: Record<string, any> = {};
      Object.keys(extraData).forEach((key) => {
        if (typeof extraData[key] === "string") {
          sanitizedExtraData[key] = sanitizeInput(extraData[key]);
        } else {
          sanitizedExtraData[key] = extraData[key];
        }
      });

      if (prefShowNotes) {
        if (photoFile) {
          const mimeType = (photoFile.type || "image/jpeg").toLowerCase();
          const EXTENSION_MAP: Record<string, string> = {
            "image/jpeg": "jpg",
            "image/png": "png",
            "image/webp": "webp",
            "image/gif": "gif",
          };

          if (!EXTENSION_MAP[mimeType] || mimeType === "image/svg+xml" || mimeType === "text/html") {
            playBeep("error");
            setError("Formato de imagen no seguro o inválido. Use JPG, PNG, WEBP o GIF.");
            setIsSubmittingEntry(false);
            return;
          }

          const fileExt = EXTENSION_MAP[mimeType];
          const fileName = `${Date.now()}-${crypto.randomUUID()}.${fileExt}`;
          const filePath = `${parkingLot.id}/${fileName}`;

          try {
            const arrayBuffer = await photoFile.arrayBuffer();
            const { data: uploadData, error: uploadError } =
              await supabase.storage
                .from("observations")
                .upload(filePath, arrayBuffer, {
                  contentType: photoFile.type || "image/jpeg",
                });

            if (!uploadError && uploadData) {
              const { data: publicUrlData } = supabase.storage
                .from("observations")
                .getPublicUrl(filePath);
              sanitizedExtraData["observation_photo_url"] =
                publicUrlData.publicUrl;
            } else {
              console.error("Error uploading photo", uploadError);
            }
          } catch (err) {
            console.error("Failed to process photo buffer", err);
          }
        } else if (usePreviousObservation && previousObservation?.photoUrl) {
          sanitizedExtraData["observation_photo_url"] = previousObservation.photoUrl;
        }
      }

      const { data: lotData } = await supabase
        .from("parking_lots")
        .select("receipt_sequence")
        .eq("id", parkingLot.id)
        .single();

      const nextSeq = (lotData?.receipt_sequence || 0) + 1;
      const receiptNumber = nextSeq;

      const { data: existingSession } = await supabase
        .from("parking_sessions")
        .select("id")
        .eq("parking_lot_id", parkingLot.id)
        .eq("receipt_number", receiptNumber)
        .maybeSingle();

      if (existingSession) {
        playBeep("error");
        setError("El número de ticket ya está registrado");
        setIsSubmittingEntry(false);
        return;
      }

      await supabase
        .from("parking_lots")
        .update({ receipt_sequence: nextSeq })
        .eq("id", parkingLot.id);

      const { error: sessionError } = await supabase
        .from("parking_sessions")
        .insert([
          {
            parking_lot_id: parkingLot.id,
            vehicle_id: vehicleId,
            entry_employee_id: profile?.id,
            status: "active",
            entry_employee_name: shiftName,
            extra_data: sanitizedExtraData,
            receipt_number: receiptNumber,
            pricing_config_snapshot: {
              version: 1,
              vehicle_type: type,
              rules: tariffs.filter((rule) => rule.vehicle_type === type),
              settings: {
                ...parkingLot.settings?.pricing,
                entry_grace_period_mins: parkingLot.entry_grace_period_mins,
                shift_grace_period_mins: parkingLot.shift_grace_period_mins,
              },
            },
          },
        ]);

      if (sessionError) {
        playBeep("error");
        setError("Error al registrar ingreso: " + sessionError.message);
      } else {
        playBeep("success");
        setSuccess("Ingreso registrado exitosamente");

        if (prefAutoPrint) {
          const entryIso = new Date().toISOString();
          const newSessionPreview = {
            id: "mocked-id",
            entry_employee_name: shiftName,
            status: "active",
            entry_time: entryIso,
            vehicles: { plate: plate.toUpperCase(), type },
            receipt_number: receiptNumber,
            extra_data: sanitizedExtraData,
          };
          setViewingSession(newSessionPreview);
          setShowReceipt(true);

          if (
            (parkingLot?.settings?.printer?.mode ?? "rawbt") === "rawbt" &&
            isAndroidDevice()
          ) {
            const extraForPrint: Record<string, string> = {};
            for (const [k, v] of Object.entries(publicExtraData(sanitizedExtraData))) {
              if (k !== "observation_photo_url" && v !== undefined && v !== null && v !== "") {
                extraForPrint[k] = String(v);
              }
            }
            printThermalReceipt(
              {
                receiptNumber: receiptNumber?.toString() || "-",
                parkingLotName: parkingLot?.name || appSettings?.app_name || "Parqueadero",
                nit: parkingLot?.nit,
                address: parkingLot?.address,
                phone: parkingLot?.phone_contact,
                plate: plate.toUpperCase(),
                vehicleType: type,
                entryTime: entryIso,
                employeeName: shiftName,
                customFields: extraForPrint,
              },
              activePrinterSettings,
            );
          }
        }

        setPlate("");
        setDebouncedPlate("");
        setExtraData({});
        setPhotoDataUrl(null);
        setPhotoFile(null);
        if (photoInputRef.current) photoInputRef.current.value = "";
        setIsNewVehicle(true);
        await fetchActiveSessions(parkingLot.id);
        setTimeout(() => setSuccess(""), 3000);
      }
    }
    setIsSubmittingEntry(false);
  };

  const handleExit = async (session: any) => {
    if (!navigator.onLine) {
      setError("Sin conexión a internet. Requiere conexión para registrar salida.");
      return;
    }
    setConfirmExitSession(withNormalizedVehicle(session));
  };

  const executeExit = async (sessionId: string) => {
    setConfirmExitSession(null);
    if (!navigator.onLine) {
      setError("Sin conexión a internet. Requiere conexión para registrar salida.");
      return;
    }

    if (isSubmittingExit === sessionId) return;
    setIsSubmittingExit(sessionId);
    setError("");
    setSuccess("");

    let sessionToExit = activeSessions.find((s) => s.id === sessionId);
    if (!sessionToExit) {
      const { data: dbSession } = await supabase
        .from("parking_sessions")
        .select("*, vehicles(*)")
        .eq("id", sessionId)
        .single();
      if (dbSession) {
        sessionToExit = withNormalizedVehicle(dbSession);
      }
    }

    if (!sessionToExit) {
      setIsSubmittingExit(null);
      setError("No se pudo encontrar la sesión");
      return;
    }

    const vehicle = getSessionVehicle(sessionToExit);
    const entryTime = new Date(sessionToExit.entry_time);
    const exitTime = new Date();
    const { rules, settings: sessionPricingSettings } = getSessionPricing(
      sessionToExit,
      tariffs,
      parkingLot,
    );

    const { data: subscriber } = await supabase
      .from("monthly_subscribers")
      .select("id")
      .eq("parking_lot_id", parkingLot.id)
      .eq("plate", vehicle.plate)
      .eq("is_active", true)
      .gte("end_date", toLocalDateInput())
      .lte("start_date", toLocalDateInput())
      .maybeSingle();

    let finalFee = 0;
    if (!subscriber) {
      const vehicleSpecialTariffs = specialTariffs.filter(
        (st) => st.plate === vehicle.plate.toUpperCase(),
      );

      // Fetch completed sessions for this specific vehicle to get past paid dates for daily special tariff calculation
      const { data: pastSessions } = await supabase
        .from("parking_sessions")
        .select("entry_time, exit_time")
        .eq("parking_lot_id", parkingLot.id)
        .eq("vehicle_id", sessionToExit.vehicle_id)
        .eq("status", "completed")
        .not("exit_time", "is", null);

      const pastPaidDates: string[] = [];
      if (pastSessions) {
        pastSessions.forEach((ps) => {
          if (ps.entry_time) {
            const dateKey = formatDateKey(new Date(ps.entry_time));
            pastPaidDates.push(dateKey);
          }
        });
      }

      finalFee = calculateFee(
        entryTime,
        exitTime,
        rules,
        sessionPricingSettings,
        vehicleSpecialTariffs,
        pastPaidDates,
      );
    }

    let receiptNumber = sessionToExit.receipt_number;

    if (!receiptNumber) {
      const { data: lotData } = await supabase
        .from("parking_lots")
        .select("receipt_sequence")
        .eq("id", parkingLot.id)
        .single();
      const nextSeq = (lotData?.receipt_sequence || 0) + 1;
      await supabase
        .from("parking_lots")
        .update({ receipt_sequence: nextSeq })
        .eq("id", parkingLot.id);
      receiptNumber = nextSeq;
    }

    const durationMinutes = Math.round(
      (exitTime.getTime() - entryTime.getTime()) / 60000,
    );

    // Se consulta la pausa en el momento del cobro: el administrador pudo
    // activarla o desactivarla después de que se abrió esta pantalla.
    const isPaused = await fetchIsCashPaused(
      parkingLot.id,
      Boolean(parkingLot?.features?.is_cash_paused),
    );
    const cash = cashFields(!isPaused, sessionToExit.extra_data);

    const { data: updatedSession, error: updateError } = await supabase
      .from("parking_sessions")
      .update({
        status: "completed",
        exit_time: exitTime.toISOString(),
        fee: finalFee,
        total_charged: finalFee,
        receipt_number: receiptNumber,
        duration_minutes: durationMinutes,
        exit_employee_id: profile?.id,
        exit_employee_name: shiftName,
        ...cash,
      })
      .eq("id", sessionId)
      .select("*, vehicles(*)")
      .single();

    if (updateError) {
      setError("Error al registrar salida: " + updateError.message);
    } else {
      setSuccess("Salida registrada exitosamente");
      setExitPlate("");
      setFee("");
      await fetchRevenue(parkingLot.id);
      await fetchActiveSessions(parkingLot.id);
      setSelectedSession(updatedSession ? withNormalizedVehicle(updatedSession) : updatedSession);

      if (
        parkingLot?.features?.whatsapp_receipts &&
        parkingLot?.settings?.auto_send_whatsapp &&
        sessionToExit.extra_data &&
        (sessionToExit.extra_data.whatsapp || sessionToExit.extra_data.telefono || sessionToExit.extra_data.celular)
      ) {
        const phoneNumber = sessionToExit.extra_data.whatsapp || sessionToExit.extra_data.telefono || sessionToExit.extra_data.celular;

        try {
          const baseUrl = window.location.origin;
          const hours = Math.floor(durationMinutes / 60);
          const minutes = durationMinutes % 60;

          const params = new URLSearchParams({
            receiptNumber: receiptNumber.toString(),
            plate: vehicle.plate,
            type: vehicle.type,
            total: finalFee.toString(),
            entry: entryTime.toLocaleString(),
            exit: exitTime.toLocaleString(),
            duration: `${hours}h ${minutes}m`,
            logoUrl: parkingLot?.logo_url || appSettings?.logo_url || "",
            lotName: parkingLot.name,
          });

          const imageUrl = `${baseUrl}/api/receipt-image?${params.toString()}`;

          fetch('/api/whatsapp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              to: phoneNumber,
              mediaUrl: imageUrl,
              text: `¡Gracias por su visita!`
            })
          }).catch(err => {
            console.error('Failed to auto-send whatsapp receipt', err);
          });
        } catch (err) {
          console.error('Error preparing auto-whatsapp data:', err);
        }
      }
      setShowReceipt(true);
      setTimeout(() => setSuccess(""), 3000);
    }
    setIsSubmittingExit(null);
  };

  const handleLogout = async () => {
    try {
      await handleEndShift();
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;
      router.replace("/");
    } catch (err: unknown) {
      console.error("Error signing out employee:", err);
      setError(`No se pudo cerrar la sesión: ${getErrorMessage(err)}`);
    }
  };

  const savePref = (key: string, value: boolean) => {
    setSecurePref(key, value);
    if (key === "pref_autoPrint") setPrefAutoPrint(value);
    if (key === "pref_sound") setPrefSound(value);
    if (key === "pref_confirmEntry") setPrefConfirmEntry(value);
    if (key === "pref_showNotes") setPrefShowNotes(value);
  };

  const filteredActiveSessions = activeSessions.filter(s =>
    getSessionVehicle(s).plate.toLowerCase().includes(activeSearchQuery.toLowerCase())
  );

  if (loading)
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center gap-4 bg-slate-50">
        <div className="p-5 rounded-2xl bg-indigo-50 border border-indigo-200">
          <Car size={36} className="text-indigo-600" />
        </div>
        <div className="text-center">
          <p className="font-bold text-lg text-slate-900">Cargando portal de operario</p>
          <p className="text-sm mt-1 text-slate-600">Un momento por favor...</p>
        </div>
        <Spinner size={24} className="text-indigo-600" />
      </div>
    );

  // SHIFT MODAL
  if (!isShiftSet) {
    return (
      <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 max-w-md w-full shadow-2xl">
          <div className="w-16 h-16 bg-indigo-100 text-indigo-700 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <User size={32} />
          </div>
          <h2 className="text-2xl font-black text-center text-slate-900 mb-2">
            Inicio de Turno
          </h2>
          <p className="text-center text-slate-600 mb-6 text-sm">
            Por favor, ingresa tu nombre para registrar quién está operando el sistema.
          </p>
          {error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}

          <form onSubmit={handleStartShift}>
            <input
              type="text"
              value={shiftName || ""}
              onChange={(e) => setShiftName(e.target.value)}
              placeholder="Ej. Juan Pérez"
              className="w-full p-4 bg-white border border-slate-300 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none text-lg text-center text-slate-900 placeholder-slate-400 mb-4 font-semibold"
              required
            />
            <button
              type="submit"
              className={`${styles.btnPrimary} py-4 text-lg w-full shadow-md bg-indigo-700 hover:bg-indigo-800 text-white font-bold rounded-2xl`}
            >
              Comenzar Turno
            </button>
          </form>
        </div>
      </div>
    );
  }

  // BLACKLIST MODAL
  if (blacklistAlert) {
    return (
      <div className="fixed inset-0 bg-red-950/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
        <div className="bg-white rounded-3xl p-8 md:p-10 max-w-lg w-full shadow-2xl border-2 border-red-500">
          <div className="w-20 h-20 bg-red-100 text-red-600 rounded-2xl flex items-center justify-center mx-auto mb-6 border border-red-200">
            <X size={48} strokeWidth={3} />
          </div>
          <h2 className="text-3xl font-black text-center text-slate-900 mb-2 uppercase tracking-tight">
            ¡ALERTA ROJA!
          </h2>
          <h3 className="text-lg font-bold text-center text-red-600 mb-6 uppercase">
            Entrada Restringida Módulo De Seguridad
          </h3>

          <div className="bg-red-50 p-6 rounded-2xl border border-red-200 mb-8">
            <p className="text-center text-slate-700 mb-2 font-semibold text-sm">
              El vehículo con placa:
            </p>
            <div className="text-center mb-4">
              <span className="inline-block px-5 py-3 bg-white border border-red-300 text-red-700 font-mono text-3xl font-black tracking-widest rounded-2xl shadow-sm">
                {blacklistAlert.plate}
              </span>
            </div>
            <p className="text-center text-slate-700 font-semibold text-sm">
              Motivo del veto:
            </p>
            <p className="text-center text-red-700 font-bold text-base mt-1">
              {blacklistAlert.reason}
            </p>
          </div>

          <button
            onClick={() => {
              setBlacklistAlert(null);
              setPlate("");
            }}
            className="w-full py-4 bg-red-600 hover:bg-red-700 text-white rounded-2xl font-bold text-base uppercase tracking-wider transition-colors shadow-lg"
          >
            Entendido, Rechazar Ingreso
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`native-safe-area-root ${activeTab === "operation" ? "native-operation-root" : ""} h-[100dvh] min-h-[100svh] bg-slate-50 text-slate-900 flex flex-col md:flex-row w-full overflow-hidden font-sans`}>
      {/* Mobile Top Header */}
      <div className="native-safe-area-header md:hidden bg-white text-slate-900 p-3 sm:p-4 flex justify-between items-center shadow-sm border-b border-slate-200 z-30 shrink-0">
        <div className="flex items-center gap-3 font-bold text-lg">
          <Car size={24} className="text-indigo-700" />
          <span className="truncate max-w-[200px] font-extrabold text-slate-900">
            {parkingLot?.name}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-label={isMobileMenuOpen ? "Cerrar menú" : "Abrir menú"}
            aria-expanded={isMobileMenuOpen}
            className="p-3 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-2xl transition-colors active:scale-95 border border-slate-300"
          >
            {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>

      {/* Sidebar Overlay for Mobile */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-40 md:hidden transition-opacity"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div
        className={`native-safe-area-sidebar native-employee-drawer ${isMobileMenuOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full"} md:translate-x-0 fixed md:relative top-0 left-0 z-50 transition-transform duration-300 w-72 bg-white border-r border-slate-200 text-slate-800 flex-shrink-0 flex flex-col h-full`}
      >
        <div className="native-safe-area-sidebar-header p-6 flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-3 font-extrabold text-xl text-slate-900">
            <Car size={28} className="text-indigo-700" />
            <span>Operación</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              className="md:hidden text-slate-500 hover:text-slate-900"
              onClick={() => setIsMobileMenuOpen(false)}
            >
              <X size={24} />
            </button>
          </div>
        </div>

        <div className="native-employee-drawer-shift p-4 border-b border-slate-200">
          <div className="flex items-center justify-between mb-1.5">
            <p className="text-[11px] text-slate-500 uppercase tracking-wider font-extrabold">
              Turno Actual
            </p>
            <button
              onClick={() => void handleEndShift()}
              className="text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded border border-slate-300 transition-colors font-bold"
            >
              Terminar Turno / Cambiar Operador
            </button>
          </div>
          <div className="flex items-center gap-3 text-slate-900 bg-indigo-50 border border-indigo-200 p-3 rounded-2xl shadow-sm">
            <User size={16} className="text-indigo-700 shrink-0" />
            <span className="font-bold truncate text-slate-900">{shiftName}</span>
          </div>
        </div>

        <nav className="native-employee-drawer-nav p-4 flex flex-col gap-2.5 flex-1 overflow-y-auto">
          <button
            onClick={() => {
              setActiveTab("operation");
              setIsMobileMenuOpen(false);
            }}
            aria-current={["operation", "entry", "exit"].includes(activeTab) ? "page" : undefined}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl transition-all font-bold ${["operation", "entry", "exit"].includes(activeTab) ? "bg-indigo-50 text-indigo-900 border border-indigo-200 shadow-sm" : "hover:bg-slate-100 text-slate-700"}`}
          >
            <Car size={20} className="text-indigo-700" />
            <span className="whitespace-nowrap">Operación</span>
          </button>
          <button
            onClick={() => {
              setActiveTab("history");
              setIsMobileMenuOpen(false);
            }}
            aria-current={activeTab === "history" ? "page" : undefined}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl transition-all font-bold ${activeTab === "history" ? "bg-indigo-50 text-indigo-900 border border-indigo-200 shadow-sm" : "hover:bg-slate-100 text-slate-700"}`}
          >
            <History size={20} className="text-indigo-700" />
            <span className="whitespace-nowrap">Historial</span>
          </button>
          <button
            onClick={() => {
              setActiveTab("cash_minor");
              setIsMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl transition-all font-bold ${activeTab === "cash_minor" ? "bg-indigo-50 text-indigo-900 border border-indigo-200 shadow-sm" : "hover:bg-slate-100 text-slate-700"}`}
          >
            <ReceiptText size={20} className="text-indigo-700" />
            <span className="whitespace-nowrap">Legalizar caja menor</span>
          </button>
          <button
            onClick={() => {
              setActiveTab("private");
              setIsMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl transition-all font-bold ${activeTab === "private" ? "bg-indigo-50 text-indigo-900 border border-indigo-200 shadow-sm" : "hover:bg-slate-100 text-slate-700"}`}
          >
            <Home size={20} className="flex-shrink-0 text-indigo-700" />
            <span className="whitespace-nowrap">Parq. Privados</span>
          </button>

          <button
            onClick={() => {
              setActiveTab("inspections");
              setIsMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl transition-all font-bold ${activeTab === "inspections" ? "bg-indigo-50 text-indigo-900 border border-indigo-200 shadow-sm" : "hover:bg-slate-100 text-slate-700"}`}
          >
            <Camera size={20} className="flex-shrink-0 text-indigo-700" />
            <span className="whitespace-nowrap">Revista</span>
          </button>
        </nav>

        <div className="native-safe-area-logout native-employee-drawer-footer p-4 mt-auto border-t border-slate-200">
          <div className="mb-4 px-1">
            <p className="text-xs text-slate-600 mb-1 font-semibold">Ocupación</p>
            <div className="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden border border-slate-300">
              <div
                className={`h-2.5 rounded-full transition-all duration-500 ${
                  activeSessions.length >= (parkingLot?.capacity || 1)
                    ? "bg-red-500"
                    : activeSessions.length >= (parkingLot?.capacity || 1) * 0.8
                      ? "bg-amber-500"
                      : "bg-emerald-500"
                }`}
                style={{
                  width: `${Math.min((activeSessions.length / (parkingLot?.capacity || 1)) * 100, 100)}%`,
                }}
              ></div>
            </div>
            <p className="text-xs text-right mt-1 text-slate-800 font-bold">
              {activeSessions.length} / {parkingLot?.capacity || 0}
            </p>
          </div>

          {parkingLot?.show_revenue && (
            <div className="mb-4 px-1">
              <p className="text-xs text-slate-600 mb-1 font-semibold">Recaudo del Turno</p>
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-center">
                <span className="text-xl font-black text-emerald-800">
                  {new Intl.NumberFormat("es-CO", {
                    style: "currency",
                    currency: "COP",
                    minimumFractionDigits: 0,
                  }).format(accumulatedRevenue)}
                </span>
              </div>
            </div>
          )}

          <button
            onClick={() => setShowPrinterModal(true)}
            className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-2xl text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 transition-colors w-full mb-1 text-sm font-semibold"
          >
            <span className="flex items-center gap-3">
              <Printer size={18} />
              <span>Impresora</span>
            </span>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 truncate max-w-[110px]">
              {activePrinter?.name || "Predet."}
            </span>
          </button>

          <button
            onClick={() => setShowPreferences(true)}
            className="flex items-center gap-3 px-4 py-2.5 rounded-2xl text-slate-700 hover:bg-slate-100 transition-colors w-full mb-1 text-sm font-semibold"
          >
            <Menu size={18} />
            <span>Preferencias</span>
          </button>
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 px-4 py-2.5 rounded-2xl text-red-600 hover:bg-red-50 transition-colors w-full text-sm font-semibold"
          >
            <LogOut size={18} />
            <span>Cerrar Sesión</span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className={`native-safe-area-content ${activeTab === "operation" ? "native-operation-main" : ""} flex-1 overflow-y-auto overflow-x-hidden bg-slate-50 relative`}>
        <div className={`max-w-7xl mx-auto w-full px-3 py-4 sm:p-5 lg:p-6 pb-24 md:pb-8 ${activeTab === "operation" ? "native-operation-content" : ""}`}>
          {profile?.test_mode_enabled === true &&
            parkingLot?.is_demo === true && (
              <div className="mb-4 flex justify-end">
                <DemoViewSwitcher expiresAt={profile.test_mode_expires_at} />
              </div>
            )}
          {error && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-700 rounded-3xl flex items-center gap-3">
              <X size={20} className="flex-shrink-0" />
              <p>{error}</p>
            </div>
          )}

          {success && <SuccessMessage message={success} />}

          {activeTab === "operation" && (
            <section className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="mb-6">
                <p className="text-sm font-bold uppercase tracking-wider text-indigo-700">
                  Panel de operación
                </p>
                <h1 className="mt-1 text-3xl font-black tracking-tight text-slate-900">
                  ¿Qué deseas hacer?
                </h1>
                <p className="mt-2 text-slate-600">
                  Selecciona una acción para continuar con la atención de vehículos.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("entry")}
                  className="group flex min-h-48 flex-col items-start justify-between rounded-3xl border-2 border-indigo-200 bg-white p-6 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-500 hover:shadow-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-200"
                >
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-700">
                    <LogIn size={30} />
                  </span>
                  <span className="mt-5">
                    <span className="block text-2xl font-black text-slate-900">
                      Registrar entrada
                    </span>
                    <span className="mt-1 block text-sm text-slate-600">
                      Ingresar un vehículo al parqueadero
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("exit")}
                  className="group flex min-h-48 flex-col items-start justify-between rounded-3xl border-2 border-emerald-200 bg-white p-6 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-500 hover:shadow-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200"
                >
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                    <LogOut size={30} />
                  </span>
                  <span className="mt-5 flex w-full items-end justify-between gap-3">
                    <span>
                      <span className="block text-2xl font-black text-slate-900">
                        Registrar salida
                      </span>
                      <span className="mt-1 block text-sm text-slate-600">
                        Buscar un vehículo que está dentro
                      </span>
                    </span>
                    <span className="shrink-0 rounded-full bg-emerald-50 px-3 py-1 text-sm font-extrabold text-emerald-800">
                      {activeSessions.length}
                    </span>
                  </span>
                </button>
              </div>
            </section>
          )}

          {/* TAB: OPERATION */}
          {(activeTab === "entry" || activeTab === "exit") && (() => {
            const totalCap = parkingLot?.capacity || 100;
            const allowedVehiclesList = (parkingLot?.allowed_vehicles && parkingLot.allowed_vehicles.length > 0)
              ? parkingLot.allowed_vehicles
              : ["carros", "motos", "bicicletas"];

            const numTypes = allowedVehiclesList.length || 1;
            const capPerType = Math.max(1, Math.round(totalCap / numTypes));

            const occupancyData: Record<string, { occupied: number; capacity: number }> = {};

            allowedVehiclesList.forEach((vType: string) => {
              const normalized = vType.toLowerCase();
              const count = activeSessions.filter((s) => {
                const sessionType = s.vehicles?.type?.toLowerCase() || "";
                return sessionType === normalized || sessionType === normalized.slice(0, -1);
              }).length;

              occupancyData[normalized] = {
                occupied: count,
                capacity: capPerType,
              };
            });

            return (
              <div className="flex flex-col gap-4 lg:gap-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <button
                  type="button"
                  onClick={() => setActiveTab("operation")}
                  className="w-fit rounded-xl px-3 py-2 text-sm font-bold text-indigo-700 transition hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  ← Volver a operaciones
                </button>

                {/* Offline & Queue Status Banner */}
                {(!offline.isOnline || offline.pendingCount > 0) && (
                  <div className={`p-4 rounded-2xl border flex items-center justify-between gap-4 ${
                    !offline.isOnline
                      ? "bg-amber-50 border-amber-200 text-amber-800"
                      : "bg-blue-50 border-blue-200 text-blue-800"
                  }`}>
                    <div className="flex items-center gap-3">
                      <div className="w-3 h-3 rounded-full animate-ping bg-amber-500 shrink-0" />
                      <div>
                        <p className="font-bold text-sm">
                          {!offline.isOnline
                            ? "Modo Sin Conexión (Offline)"
                            : `Conexión Restablecida: ${offline.pendingCount} registro(s) pendiente(s)`}
                        </p>
                        <p className="text-xs opacity-90">
                          {!offline.isOnline
                            ? "Las entradas/salidas se guardarán localmente y se sincronizarán al recuperar señal."
                            : "Haz clic en sincronizar para subir los registros a la base de datos."}
                        </p>
                      </div>
                    </div>
                    {offline.isOnline && offline.pendingCount > 0 && (
                      <button
                        onClick={offline.triggerSync}
                        disabled={offline.isSyncing}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl transition-colors shrink-0"
                      >
                        {offline.isSyncing ? "Sincronizando..." : "Sincronizar Ahora"}
                      </button>
                    )}
                  </div>
                )}

                <OccupancyGauge
                  data={occupancyData}
                  allowedVehicles={parkingLot?.allowed_vehicles}
                />

                <div>
                  <h1 className="text-2xl font-black text-slate-900">
                    {activeTab === "entry" ? "Registrar entrada" : "Registrar salida"}
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    {activeTab === "entry"
                      ? "Ingresa la placa y los datos del vehículo que llega."
                      : `${activeSessions.length} vehículo(s) dentro del parqueadero. Busca la placa y registra su salida.`}
                  </p>
                </div>

              <div className="flex flex-col xl:flex-row gap-4 lg:gap-6">
                {/* Entry Form */}
                {activeTab === "entry" && (
                <div className="order-2 xl:order-1 xl:w-[380px] shrink-0 bg-white p-4 sm:p-6 lg:p-8 rounded-3xl shadow-sm border border-slate-200 h-fit">
                  <div className="flex items-center gap-4 mb-8">
                    <div className="p-3.5 bg-indigo-50 text-indigo-700 rounded-2xl border border-indigo-200">
                      <LogIn size={24} />
                    </div>
                    <h2 className="text-2xl font-black text-slate-900 tracking-tight">
                      Nuevo Ingreso
                    </h2>
                  </div>

                  <form onSubmit={handleEntrySubmit} className="space-y-5">
                    <div>
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-2">
                        Placa *
                      </label>
                      <div className="relative flex items-center gap-3">
                        <div className="relative flex-1 group">
                          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                            <div className="w-8 h-6 bg-amber-400 rounded-sm flex items-center justify-center shadow-md border border-amber-500">
                              <span className="text-[10px] font-black text-slate-950 tracking-tighter">
                                COL
                              </span>
                            </div>
                          </div>
                          <input
                            type="text"
                            value={plate || ""}
                            onChange={(e) => handleSearchPlate(e.target.value.toUpperCase())}
                            className="w-full pl-14 pr-4 py-4 md:py-5 bg-white border-2 border-slate-300 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none uppercase font-mono text-2xl sm:text-3xl font-black tracking-widest text-slate-900 transition-all shadow-sm placeholder:text-slate-400 placeholder:font-normal placeholder:tracking-normal text-center"
                            placeholder="ABC-123"
                            maxLength={7}
                            required
                          />
                        </div>
                      </div>
                      {!isNewVehicle && plate.length >= 5 && (
                        <p className="text-xs font-bold text-emerald-700 mt-2 flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 border border-emerald-200 rounded-xl w-fit">
                          <CheckCircle2 size={14} /> Vehículo registrado anteriormente
                        </p>
                      )}

                      {activeSpecialTariff && plate.length >= 5 && (
                        <div className="mt-2 p-3 bg-amber-50 border border-amber-300 rounded-2xl animate-in fade-in slide-in-from-top-2">
                          <div className="flex items-center gap-2 text-amber-800 font-extrabold text-xs">
                            <DollarSign size={16} className="text-amber-600" />
                            <span>¡VEHÍCULO CON TARIFA ESPECIAL!</span>
                          </div>
                          <p className="text-xs font-black text-amber-950 mt-1">
                            {activeSpecialTariff.rate_type === "dia"
                              ? `$${Number(activeSpecialTariff.amount).toLocaleString("es-CO")} / Día (00:00 - 24:00)`
                              : `$${Number(activeSpecialTariff.amount).toLocaleString("es-CO")} (${activeSpecialTariff.rate_type})`}
                          </p>
                          {activeSpecialTariff.description && (
                            <p className="text-[11px] text-amber-800 italic mt-0.5">
                              Nota: &quot;{activeSpecialTariff.description}&quot;
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-2">
                        Tipo de Vehículo *
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        {parkingLot?.allowed_vehicles?.map((v: string) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => setType(v)}
                            className={`p-4 md:p-5 rounded-2xl border flex flex-col items-center justify-center gap-3 transition-all active:scale-95 font-bold ${
                              type === v
                                ? "bg-indigo-50 border-indigo-500 text-indigo-900 shadow-md scale-[1.02]"
                                : "bg-white border-slate-300 text-slate-700 hover:bg-slate-100"
                            }`}
                          >
                            {v.toLowerCase() === "carros" ? (
                              <Car size={32} />
                            ) : v.toLowerCase() === "motos" ? (
                              <Bike size={32} />
                            ) : (
                              <Truck size={32} />
                            )}
                            <span className="font-extrabold capitalize text-base md:text-lg">
                              {v}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Custom Fields */}
                    {parkingLot?.custom_fields?.map(
                      (field: any, idx: number) => (
                        <div key={idx}>
                          <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-1">
                            {field.name} {field.required && "*"}
                          </label>
                          <input
                            type="text"
                            value={extraData[field.name] || ""}
                            onChange={(e) => {
                              const val = field.name.toLowerCase().includes("placa")
                                ? e.target.value.toUpperCase()
                                : e.target.value;
                              setExtraData({
                                ...extraData,
                                [field.name]: val,
                              });
                            }}
                            className="w-full p-3.5 bg-white border border-slate-300 text-slate-900 placeholder-slate-400 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm font-semibold"
                            placeholder={`Ingresar ${field.name.toLowerCase()}`}
                            required={field.required}
                          />
                        </div>
                      ),
                    )}

                    {prefShowNotes && (
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                            Observaciones{" "}
                            {prefRequirePhoto
                              ? "(Obligatorio con foto)"
                              : "(Opcional)"}
                          </label>
                          {previousObservation && (
                            <label className="flex items-center gap-2 text-xs text-indigo-700 font-bold cursor-pointer bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-xl">
                              <input
                                type="checkbox"
                                checked={usePreviousObservation}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setUsePreviousObservation(checked);
                                  if (checked) {
                                    setExtraData({
                                      ...extraData,
                                      ["Observaciones"]: previousObservation.text || "",
                                    });
                                    if (previousObservation.photoUrl) {
                                      setPhotoDataUrl(previousObservation.photoUrl);
                                      setPhotoFile(null);
                                    }
                                  } else {
                                    setExtraData({
                                      ...extraData,
                                      ["Observaciones"]: "",
                                    });
                                    if (photoDataUrl === previousObservation.photoUrl) {
                                      setPhotoDataUrl(null);
                                    }
                                  }
                                }}
                                className="w-4 h-4 text-indigo-600 rounded focus:ring-indigo-500 border-slate-300"
                              />
                              Usar novedad anterior
                            </label>
                          )}
                        </div>
                        <textarea
                          value={extraData["Observaciones"] || ""}
                          onChange={(e) =>
                            setExtraData({
                              ...extraData,
                              ["Observaciones"]: e.target.value,
                            })
                          }
                          className="w-full p-3.5 bg-white border border-slate-300 text-slate-900 placeholder-slate-400 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none resize-none mb-3 text-sm font-semibold"
                          placeholder="Daños, rayones o notas importantes..."
                          rows={2}
                          required={prefRequirePhoto && !usePreviousObservation}
                        />
                        {prefRequirePhoto && (
                          <div className="flex flex-col gap-3">
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              ref={photoInputRef}
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  setPhotoFile(file);
                                  const reader = new FileReader();
                                  reader.onloadend = () => {
                                    setPhotoDataUrl(reader.result as string);
                                  };
                                  reader.readAsDataURL(file);
                                }
                              }}
                            />
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => photoInputRef.current?.click()}
                                className="flex-1 py-3 px-5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-2xl font-bold transition-colors flex items-center justify-center gap-3 border border-slate-300 shadow-sm"
                              >
                                <Camera size={20} />
                                {photoDataUrl
                                  ? "Volver a tomar foto"
                                  : "Tomar foto"}
                              </button>
                            </div>
                            {photoDataUrl && (
                              <div className="mt-2 relative rounded-2xl overflow-hidden border border-slate-300 max-h-48 flex justify-center bg-slate-100">
                                <Image
                                  src={photoDataUrl}
                                  alt="Observación"
                                  width={400}
                                  height={300}
                                  className="w-auto h-full max-h-48 object-contain"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPhotoDataUrl(null);
                                    setPhotoFile(null);
                                    if (photoInputRef.current)
                                      photoInputRef.current.value = "";
                                  }}
                                  className="absolute top-3 right-2 p-1.5 bg-rose-600 text-white rounded-full hover:bg-rose-700 transition-colors shadow-md"
                                  title="Eliminar foto"
                                >
                                  <X size={14} />
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isSubmittingEntry}
                      className={`${styles.btnPrimary} mt-6 py-4 md:py-5 text-lg w-full active:scale-[0.98] shadow-md bg-indigo-700 hover:bg-indigo-800 text-white font-bold rounded-2xl`}
                    >
                      {isSubmittingEntry ? (
                        <Spinner size={24} className="text-white" />
                      ) : (
                        <LogIn size={24} />
                      )}
                      {isSubmittingEntry ? "Registrando..." : "Dar Ingreso"}
                    </button>
                  </form>
                </div>
                )}

                {/* Active Sessions */}
                {activeTab === "exit" && (
                <div className="order-1 xl:order-2 flex-1 bg-white p-4 sm:p-6 lg:p-8 rounded-3xl shadow-sm border border-slate-200 min-w-0">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
                    <div className="flex items-center gap-4">
                      <div className="p-3.5 bg-emerald-50 text-emerald-700 rounded-2xl border border-emerald-200">
                        <Car size={24} />
                      </div>
                      <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-3">
                        Parqueadero
                        <span className="bg-slate-100 border border-slate-300 text-slate-800 text-xs font-extrabold px-3 py-1 rounded-full">
                          {activeSessions.length}
                        </span>
                      </h2>
                    </div>
                    <div className="relative w-full sm:w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                        <input
                            type="text"
                            placeholder="Buscar placa activa..."
                            value={activeSearchQuery}
                            onChange={(e) => setActiveSearchQuery(e.target.value.toUpperCase())}
                            className="w-full pl-9 pr-4 py-2.5 bg-white border border-slate-300 text-slate-900 placeholder-slate-400 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none text-base sm:text-sm font-bold"
                        />
                    </div>
                  </div>

                  {filteredActiveSessions.length === 0 ? (
                    <div className="text-center py-16 border-2 border-dashed border-slate-300 rounded-3xl bg-slate-50">
                      <Car size={48} className="mx-auto text-slate-400 mb-4" />
                      <p className="text-slate-600 font-bold">
                        {activeSearchQuery ? "No se encontraron vehículos con esa placa." : "No hay vehículos en el parqueadero."}
                      </p>
                    </div>
                  ) : (
                    <div className="grid gap-4">
                      {filteredActiveSessions.map((session) => (
                        <div
                          key={session.id}
                          className={`border p-4.5 rounded-3xl flex flex-col justify-between gap-4 transition-all bg-white ${viewingSession?.id === session.id ? "border-indigo-500 shadow-md ring-1 ring-indigo-500/50 bg-indigo-50/20" : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"}`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div
                              className="flex items-center gap-4 cursor-pointer flex-1 group"
                              onClick={() =>
                                setViewingSession(
                                  viewingSession?.id === session.id
                                    ? null
                                    : session,
                                )
                              }
                            >
                              <div className="w-20 h-16 bg-amber-50 rounded-2xl flex items-center justify-center font-mono font-black text-lg text-amber-900 border border-amber-300 shadow-sm shrink-0 group-hover:border-indigo-500 transition-colors">
                                {session.vehicles.plate}
                              </div>
                              <div>
                                <div className="flex items-center gap-3">
                                  <p className="font-black text-slate-900 capitalize text-base">
                                    {session.vehicles.type}
                                  </p>
                                  {subscribers.some(
                                    (sub) =>
                                      sub.plate === session.vehicles.plate,
                                  ) && (
                                    <span className="bg-indigo-100 border border-indigo-300 text-indigo-800 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                                      Abonado
                                    </span>
                                  )}
                                  {specialTariffs.some(
                                    (st) =>
                                      st.plate === session.vehicles.plate.toUpperCase() &&
                                      st.is_active !== false
                                  ) && (
                                    <span className="bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                                      Tarifa Especial
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 text-xs text-slate-600 mt-1.5">
                                  <Clock size={14} className="text-indigo-700" />
                                  <span>
                                    {new Date(
                                      session.entry_time,
                                    ).toLocaleString("es-CO", {
                                      day: "2-digit",
                                      month: "2-digit",
                                      year: "numeric",
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })}
                                  </span>
                                  <span
                                    className={`ml-2 text-xs font-bold transition-colors ${viewingSession?.id === session.id ? "text-indigo-700" : "text-slate-500 group-hover:text-indigo-700"}`}
                                  >
                                    {viewingSession?.id === session.id
                                      ? "(Ocultar detalles)"
                                      : "(Ver detalles)"}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto mt-4 sm:mt-0 border-t sm:border-0 pt-4 sm:pt-0 border-slate-200">
                              <div className="flex items-center gap-3">
                                <span className="text-xs font-extrabold text-slate-500 uppercase tracking-wider hidden sm:block">
                                  Cobro:
                                </span>
                                <div className="bg-slate-50 border border-slate-300 rounded-2xl py-2.5 px-4 flex items-center shadow-inner w-full sm:w-auto overflow-hidden">
                                  <span className="text-slate-600 font-bold mr-1.5 text-sm">
                                    $
                                  </span>
                                  <span
                                    className={`text-lg font-black truncate tracking-tight ${subscribers.some((sub) => sub.plate === session.vehicles.plate) ? "text-emerald-700" : "text-slate-900"}`}
                                  >
                                    {(subscribers.some(
                                      (sub) =>
                                        sub.plate === session.vehicles.plate,
                                    )
                                      ? 0
                                      : calculateFee(
                                          new Date(session.entry_time),
                                          new Date(),
                                          getSessionPricing(session, tariffs, parkingLot).rules,
                                          getSessionPricing(session, tariffs, parkingLot).settings,
                                          specialTariffs.filter(
                                            (st) => st.plate === session.vehicles.plate.toUpperCase()
                                          ),
                                        )
                                    ).toLocaleString("es-CO")}
                                  </span>
                                </div>
                              </div>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleExit(session);
                                }}
                                disabled={isSubmittingExit === session.id}
                                className={`${styles.btnPrimary} px-6 py-3.5 flex items-center justify-center gap-3 w-full sm:w-auto whitespace-nowrap shrink-0 bg-indigo-700 hover:bg-indigo-800 text-white font-bold rounded-2xl shadow-sm`}
                              >
                                {isSubmittingExit === session.id ? (
                                  <>
                                    <Spinner
                                      size={16}
                                      className="text-white"
                                    />
                                    <span className="inline">Saliendo...</span>
                                  </>
                                ) : (
                                  "Dar Salida"
                                )}
                              </button>
                            </div>
                          </div>

                          {/* Dropdown Extra Data / Entry Summary */}
                          {viewingSession?.id === session.id && (
                            <div className="mt-2 text-sm border-t border-slate-200 pt-3 flex flex-col gap-3 animate-in fade-in slide-in-from-top-3">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="flex justify-between items-center bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
                                  <span className="text-slate-600 font-medium">
                                    Registrado por:
                                  </span>
                                  <span className="font-bold text-slate-900">
                                    {session.entry_employee_name || "N/A"}
                                  </span>
                                </div>
                                <div className="flex justify-between items-center bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
                                  <span className="text-slate-600 font-medium">
                                    Hora Entrada:
                                  </span>
                                  <span className="font-bold text-slate-900 text-right">
                                    {new Date(
                                      session.entry_time,
                                    ).toLocaleString("es-CO", {
                                      day: "2-digit",
                                      month: "2-digit",
                                      year: "numeric",
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })}
                                  </span>
                                </div>
                                <div className="flex justify-between items-center bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
                                  <span className="text-slate-600 font-medium">
                                    Tiquete de Ingreso:
                                  </span>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setViewingSession(session);
                                    }}
                                    className="text-indigo-700 font-bold hover:underline text-sm flex items-center gap-1.5"
                                    title="Imprimir Tiquete de Ingreso"
                                  >
                                    <Printer size={15} />
                                    <span>Ver / Imprimir</span>
                                  </button>
                                </div>
                              </div>

                              {/* Custom Fields */}
                              {((session.vehicles.custom_fields_data &&
                                Object.keys(session.vehicles.custom_fields_data)
                                  .length > 0) ||
                                (session.extra_data &&
                                  Object.keys(session.extra_data).length >
                                    0)) && (
                                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 mt-2">
                                  <span className="text-slate-600 block mb-2 font-bold text-xs uppercase tracking-wider">
                                    Datos Extra:
                                  </span>
                                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                    {Object.entries({
                                      ...session.vehicles.custom_fields_data,
                                      ...session.extra_data,
                                    }).map(([k, v]) => (
                                      <div
                                        key={k}
                                        className="text-xs bg-white p-3 rounded-xl border border-slate-200"
                                      >
                                        <span className="font-extrabold block text-slate-500 uppercase mb-[2px] text-[10px] tracking-wide">
                                          {k}
                                        </span>
                                        <span className="text-slate-900 font-bold">
                                          {v as string}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                )}
              </div>
            </div>
            );
          })()}

          {/* TAB: HISTORY */}
          {activeTab === "history" && parkingLot && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <EmployeeHistory
                parkingLot={parkingLot}
                tariffs={tariffs}
                onExitSession={handleExit}
              />
            </div>
          )}

          {activeTab === "cash_minor" && parkingLot && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <CashMinorLegalization parkingLotId={parkingLot.id} employeeName={shiftName} />
            </div>
          )}

          {/* TAB: INSPECTIONS */}
          {activeTab === "inspections" && parkingLot && profile && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <InspectionsTab parkingLot={parkingLot} profile={profile} />
            </div>
          )}

          {activeTab === "private" && parkingLot && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <PrivateSpaces parkingLotId={parkingLot.id} />
            </div>
          )}

          {showPrinterModal && parkingLot?.id && (
            <EmployeePrinterSelector
              parkingLotId={parkingLot.id}
              selectedPrinterId={activePrinter?.id || null}
              onSelectPrinter={(printer) => {
                setActivePrinter(printer);
                if (typeof window !== "undefined") {
                  if (printer) {
                    localStorage.setItem(`active_printer_${parkingLot.id}`, printer.id);
                  } else {
                    localStorage.removeItem(`active_printer_${parkingLot.id}`);
                  }
                }
              }}
              onClose={() => setShowPrinterModal(false)}
            />
          )}

          {/* Receipt Modal */}
          {showReceipt && selectedSession && (
            <ReceiptModal
              session={selectedSession}
              appSettings={appSettings}
              parkingLot={parkingLot}
              printerSettings={activePrinterSettings}
              onClose={() => setShowReceipt(false)}
            />
          )}

          {/* Info Modal */}
          {viewingSession && (
            <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in duration-200 print:absolute print:inset-0 print:bg-transparent print:p-0 print:block">
              <div
                id="printable-receipt"
                className="bg-white rounded-3xl w-full max-w-md overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200 print:shadow-none print:max-w-none print:w-full print:p-0 flex flex-col print:h-auto print:block print:m-0"
              >
                <div className="bg-white border-b border-slate-200 p-4 flex justify-between items-center text-slate-900 print:border-none print:pb-2 print:mb-4 print:border-b print:border-dashed print:border-slate-300">
                  <div className="flex flex-col w-full text-center sm:text-left print:text-center">
                    <div className="hidden print:flex flex-col items-center justify-center mb-4">
                      {parkingLot?.logo_url || appSettings?.logo_url ? (
                        <Image
                          src={parkingLot?.logo_url || appSettings?.logo_url}
                          alt="Logo"
                          width={80}
                          height={80}
                          className="w-16 h-16 md:w-20 md:h-20 rounded-full object-cover mx-auto mb-2 border-2 border-slate-100 shadow-xl"
                        />
                      ) : (
                        <div className="w-16 h-16 md:w-20 md:h-20 bg-indigo-700 text-white rounded-full flex items-center justify-center mx-auto mb-2 shadow-xl border border-slate-100">
                          <Car size={32} />
                        </div>
                      )}
                      <h2 className="text-lg md:text-xl font-bold text-slate-900 uppercase tracking-wider">
                        {appSettings?.app_name || parkingLot?.name || "Parqueadero"}
                      </h2>
                    </div>
                    <h3 className="text-lg font-bold font-mono text-slate-900">
                      Tiquete Vehículo - {viewingSession.vehicles.plate}
                    </h3>
                  </div>
                  <button
                    onClick={() => setViewingSession(null)}
                    className="p-1 hover:bg-slate-100 rounded-3xl transition-colors print:hidden text-slate-500 hover:text-slate-900"
                  >
                    <X size={20} />
                  </button>
                </div>

                <div className="p-6 space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-slate-50 p-3 rounded-3xl border border-slate-200">
                      <p className="text-xs text-slate-500 font-bold mb-1">
                        Tipo
                      </p>
                      <p className="font-extrabold text-slate-900 capitalize">
                        {viewingSession.vehicles.type}
                      </p>
                    </div>
                    <div className="bg-slate-50 p-3 rounded-3xl border border-slate-200">
                      <p className="text-xs text-slate-500 font-bold mb-1">
                        Hora Ingreso
                      </p>
                      <p className="font-extrabold text-slate-900">
                        {new Date(viewingSession.entry_time).toLocaleString("es-CO", {
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                    {viewingSession.entry_employee_name && (
                      <div className="bg-slate-50 p-3 rounded-3xl border border-slate-200 col-span-2">
                        <p className="text-xs text-slate-500 font-bold mb-1">
                          Registrado por
                        </p>
                        <p className="font-extrabold text-slate-900">
                          {viewingSession.entry_employee_name}
                        </p>
                      </div>
                    )}
                  </div>

                  {viewingSession.extra_data &&
                    Object.keys(viewingSession.extra_data).length > 0 && (
                      <div className="bg-indigo-50/50 p-4 rounded-3xl border border-indigo-100 space-y-2 mt-4">
                        <h4 className="font-extrabold text-indigo-900 text-sm mb-3">
                          Información Adicional
                        </h4>
                        {Object.entries(viewingSession.extra_data).map(
                          ([k, v]) => {
                            if (k === "observation_photo_url") {
                              return (
                                <div
                                  key={k}
                                  className="flex flex-col gap-3 border-b border-indigo-100 pb-2 last:border-0 last:pb-0"
                                >
                                  <span className="text-slate-600 font-bold">
                                    Foto de Observación
                                  </span>
                                  <a
                                    href={v as string}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="block relative h-48 w-full max-h-48 overflow-hidden rounded-3xl border border-indigo-200 bg-white"
                                  >
                                    <Image
                                      src={v as string}
                                      alt="Observación"
                                      fill
                                      className="object-cover"
                                    />
                                  </a>
                                </div>
                              );
                            }
                            return (
                              <div
                                key={k}
                                className="flex justify-between items-center text-sm border-b border-indigo-100 pb-2 last:border-0 last:pb-0"
                              >
                                <span className="text-slate-600 font-bold">
                                  {k}
                                </span>
                                <span className="text-slate-900 font-extrabold">
                                  {v as string}
                                </span>
                              </div>
                            );
                          },
                        )}
                      </div>
                    )}
                </div>

                <div className="p-4 bg-slate-50 border-t border-slate-200 print:hidden flex gap-3">
                  <button
                    onClick={() => {
                      const extraForPrint: Record<string, string> = {};
                      for (const [k, v] of Object.entries({
                        ...(viewingSession.vehicles?.custom_fields_data || {}),
                        ...publicExtraData(viewingSession.extra_data),
                      })) {
                        if (k !== "observation_photo_url" && v !== undefined && v !== null && v !== "") {
                          extraForPrint[k] = String(v);
                        }
                      }
                      printThermalReceipt(
                        {
                          receiptNumber: viewingSession.receipt_number?.toString() || "-",
                          parkingLotName: parkingLot?.name || appSettings?.app_name || "Parqueadero",
                          nit: parkingLot?.nit,
                          address: parkingLot?.address,
                          phone: parkingLot?.phone_contact,
                          plate: viewingSession.vehicles.plate || "-",
                          vehicleType: viewingSession.vehicles.type || "-",
                          entryTime: viewingSession.entry_time,
                          employeeName: viewingSession.entry_employee_name,
                          customFields: extraForPrint,
                        },
                        activePrinterSettings,
                      );
                    }}
                    className="flex-1 py-3 bg-indigo-700 text-white rounded-3xl font-bold transition-colors hover:bg-indigo-800 flex justify-center items-center gap-3 shadow-md"
                  >
                    <Printer size={18} />
                    Imprimir Térmico
                  </button>
                  <button
                    onClick={() => {
                      const sessionId = viewingSession.id;
                      setViewingSession(null);
                      setExitPlate(sessionId);
                      const sessionPricing = getSessionPricing(
                        viewingSession,
                        tariffs,
                        parkingLot,
                      );
                      const currentFee = calculateFee(
                        new Date(viewingSession.entry_time),
                        new Date(),
                        sessionPricing.rules,
                        sessionPricing.settings,
                      ).toString();
                      setFee(currentFee);
                    }}
                    className="flex-1 py-3 bg-white border border-slate-300 text-slate-900 rounded-3xl font-bold transition-colors hover:bg-slate-100 flex justify-center items-center gap-3"
                  >
                    Cerrar Detalle
                  </button>
                </div>
              </div>
            </div>
          )}

          {confirmExitSession && (
            <ExitConfirmModal
              session={confirmExitSession}
              parkingLot={parkingLot}
              tariffs={tariffs}
              specialTariffs={specialTariffs}
              subscribers={subscribers}
              isLoading={isSubmittingExit === confirmExitSession.id}
              onCancel={() => setConfirmExitSession(null)}
              onConfirm={() => executeExit(confirmExitSession.id)}
            />
          )}

          {showConfirmEntry && (
            <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <div className="bg-white rounded-3xl w-full max-w-sm shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                <div className="p-6 text-center">
                  <div className="w-16 h-16 bg-amber-100 text-amber-700 rounded-full flex items-center justify-center mx-auto mb-4 border border-amber-200 shadow-md">
                    <AlertTriangle size={32} />
                  </div>
                  <h3 className="font-bold text-slate-900 text-xl mb-2">
                    Confirmar Ingreso
                  </h3>
                  <p className="text-sm text-slate-600 font-bold">
                    ¿Estás seguro de registrar el ingreso de la placa{" "}
                    <span className="text-slate-900 font-bold uppercase">
                      {plate}
                    </span>
                    ?
                  </p>
                </div>
                <div className="p-5 bg-slate-50 border-t border-slate-200 flex gap-3 justify-center">
                  <button
                    onClick={() => setShowConfirmEntry(false)}
                    className={`${styles.btnSecondary} w-full`}
                    disabled={isSubmittingEntry}
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={processEntry}
                    className={`${styles.btnPrimary} w-full flex items-center justify-center gap-3 active:scale-95 bg-indigo-700 hover:bg-indigo-800 text-white font-bold rounded-xl`}
                    disabled={isSubmittingEntry}
                  >
                    {isSubmittingEntry ? (
                      <Spinner size={20} className="text-white" />
                    ) : (
                      <CheckCircle2 size={18} />
                    )}
                    Confirmar
                  </button>
                </div>
              </div>
            </div>
          )}
          {showPreferences && (
            <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <div className="bg-white rounded-3xl w-full max-w-md max-h-[85dvh] shadow-2xl overflow-y-auto animate-in fade-in zoom-in-95 duration-200">
                <div className="bg-slate-50 border-b border-slate-200 text-slate-900 p-5 flex justify-between items-center">
                  <h3 className="font-bold text-lg flex items-center gap-3 text-slate-900">
                    <Menu size={20} />
                    Preferencias Adicionales
                  </h3>
                  <button
                    onClick={() => setShowPreferences(false)}
                    className="text-slate-400 hover:text-slate-900 transition-colors"
                  >
                    <X size={24} />
                  </button>
                </div>
                <div className="p-6 space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-bold text-slate-900 text-sm">
                        Sonidos de Notificación
                      </p>
                      <p className="text-xs text-slate-500">
                        Pitidos al guardar ingresos y mostrar errores
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        className="sr-only peer"
                        checked={prefSound}
                        onChange={(e) =>
                          savePref("pref_sound", e.target.checked)
                        }
                      />
                      <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-700"></div>
                    </label>
                  </div>
                  <NativePrinterSettings />
                </div>
                <div className="p-4 bg-slate-50 border-t border-slate-200">
                  <button
                    onClick={() => setShowPreferences(false)}
                    className={`${styles.btnPrimary} w-full bg-indigo-700 hover:bg-indigo-800 text-white font-bold rounded-xl`}
                  >
                    Cerrar y Guardar
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
