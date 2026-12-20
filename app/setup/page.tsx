"use client";

import Link from "next/link";
import {
  ArrowLeft,
  GitCommit,
  Star,
  Zap,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";
import { WebOnlyHomeLink } from "@/components/ui/WebOnlyHomeLink";
import { APP_VERSION } from "@/lib/version";

export default function VersionsPage() {
  const versions = [
    {
      version: `v${APP_VERSION}`,
      date: "20 Diciembre 2026",
      title: "Recibos térmicos y mejoras de Android",
      type: "fix",
      changes: [
        "Formato ESC/POS de 58 mm unificado entre Administrador y Empleado/Operario para Bluetooth directo y RawBT.",
        "Conversión segura a ASCII y alineación de 32 columnas para evitar caracteres rotos y líneas desbordadas.",
        "Monto TOTAL PAGADO determinista y eliminación de Atendido del recibo impreso.",
        "Consolidación de los ajustes visuales de Android y actualización de la versión de la aplicación.",
      ],
    },
    {
      version: "v3.0.0",
      date: "2 Diciembre 2026",
      title: "Aplicación Android y motor tarifario",
      type: "feature",
      changes: [
        "Aplicación Android preparada con Capacitor, sesión persistente y pantalla de reconexión.",
        "Impresión térmica ESC/POS por Bluetooth directo con RawBT como alternativa.",
        "Tarifas separadas para turnos fijos con 15 minutos de gabela en los cambios, bloques para visitantes y modalidad Solo Noche.",
        "Modo Demo con vistas de operario, administrador y dueño, aislado en un parqueadero de prueba.",
      ],
    },
    {
      version: "v2.6.0",
      date: "25 Noviembre 2026",
      title: "Sesión protegida al volver atrás",
      type: "fix",
      changes: [
        "Los errores temporales de conexión o carga del perfil ya no redirigen al inicio de sesión ni aparentan cerrar la sesión activa.",
        "El acceso al panel solo se redirige cuando no hay una sesión iniciada; las fallas de verificación ahora muestran un aviso.",
        "Si vuelves atrás hasta la página de inicio, una sesión activa te devuelve a tu panel.",
        "El cierre de sesión espera la confirmación de Supabase antes de volver al inicio.",
        "No se requieren cambios en la base de datos.",
      ],
    },
    {
      version: "v2.5.0",
      date: "25 Noviembre 2026",
      title: "Panel del dueño más claro y rápido",
      type: "feature",
      changes: [
        "Resumen visual de parqueaderos activos, vencidos y suspendidos.",
        "Carga diferida de los módulos de equipos y suscripciones para acelerar el inicio del panel.",
        "Las métricas se consultan al abrir su sección para reducir las solicitudes iniciales.",
      ],
    },
    {
      version: "v2.4.0",
      date: "25 Noviembre 2026",
      title: "Caja unificada con fondo para gastos",
      type: "feature",
      changes: [
        "Caja y caja menor se reúnen en una sola sección administrativa.",
        "Las transferencias descuentan el recaudo disponible y abonan el mismo monto al fondo para gastos en una transacción.",
        "Los reversos actualizan ambos saldos y quedan registrados en el historial.",
        "Se eliminó la opción duplicada de agregar fondos manualmente desde caja menor.",
      ],
    },
    {
      version: "v2.3.0",
      date: "18 Noviembre 2026",
      title: "Página de inicio renovada y acceso más cómodo",
      type: "feature",
      changes: [
        "Actualización visual de la página principal con información ampliada sobre las funciones, novedades y planes de NexoPark.",
        "Mejoras de legibilidad, validación y accesibilidad en los formularios de contacto e inicio de sesión.",
        "El ingreso reemplaza la pantalla de acceso en el historial del navegador para conservar la sesión al volver atrás.",
        "Correcciones de presentación adaptable en las páginas públicas para computadores y dispositivos móviles.",
      ],
    },
    {
      version: "v2.2.0",
      date: "18 Noviembre 2026",
      title: "Administración más clara y operación conectada",
      type: "feature",
      changes: [
        "Navegación administrativa agrupada por áreas para facilitar el acceso a cada módulo.",
        "Actualizaciones en tiempo real para los datos de parqueaderos privados.",
        "Carga optimizada de imágenes en historiales, recibos e inspecciones.",
        "Mejoras de validación de configuración y correcciones de calidad del código.",
      ],
    },
    {
      version: "v2.1.0",
      date: "9 Noviembre 2026",
      title: "Planes y control de suscripciones",
      type: "feature",
      changes: [
        "Gestión de planes, facturas y pagos manuales desde el Superadministrador.",
        "La vigencia y el plan del parqueadero se actualizan al confirmar el pago completo.",
        "Precios públicos sincronizados con los planes activos de la plataforma.",
        "Actualización de configuración y dependencias de TypeScript.",
      ],
    },
    {
      version: "v2.0.0",
      date: "8 Noviembre 2026",
      title: "PWA, Caja Menor y Gestión Administrativa",
      type: "feature",
      changes: [
        "Persistencia del operador de turno entre recargas y cierres de la PWA.",
        "Legalización de asignaciones con varias facturas y devolución automática del saldo.",
        "Control administrativo de saldos, asignaciones y anulaciones de caja menor.",
        "Cierre de caja reservado al perfil administrador.",
        "Actualización de la activación del service worker y medición opcional con Google Analytics 4.",
      ],
    },
    {
      version: "v1.2.0",
      date: "23 Marzo 2026",
      title: "Actualización Mayor: Landing Page y Mejoras UI",
      type: "feature",
      changes: [
        "Nueva página de inicio (Landing Page) con información completa del producto, planes y formulario de contacto.",
        "Rediseño de la página de versiones (Changelog).",
        "Corrección de superposición de botones en el menú lateral de todas las vistas.",
        "Corrección de desbordamiento de pantalla en los filtros de búsqueda en dispositivos móviles.",
        "Eliminación del nombre del guardia en el recibo impreso (solo visible para administradores).",
        "Implementación de recibos con numeración consecutiva automática (ej. 1, 2, 3).",
        "Configuración de retención de historial a un máximo de 7 días.",
      ],
    },
    {
      version: "v1.1.0",
      date: "22 Marzo 2026",
      title: "Control de Turnos y Campos Personalizados",
      type: "feature",
      changes: [
        "Soporte para bypass de verificación de correo en Supabase.",
        "Subida de logo en formato Base64 con visualización circular y fallback de ícono.",
        "Rediseño del panel de tarifas con soporte para 'Tarifa Única' y 'Día/Noche'.",
        "Sistema de creación de campos personalizados (obligatorios/opcionales) para la recolección de datos extra.",
        "Modal obligatorio de 'Inicio de Turno' para registrar el nombre del empleado.",
        "Integración de campos personalizados dinámicos en el formulario de ingreso.",
        "Actualización de tablas de historial para mostrar el empleado de turno y los datos extra recolectados.",
      ],
    },
    {
      version: "v1.0.0",
      date: "15 Marzo 2026",
      title: "Lanzamiento Inicial",
      type: "release",
      changes: [
        "Sistema base de gestión de parqueaderos.",
        "Roles de usuario: Super Admin (Dueño), Administrador y Empleado.",
        "Gestión de múltiples sedes de parqueaderos.",
        "Registro de ingreso y salida de vehículos con cálculo automático de tarifas.",
        "Generación de recibos imprimibles.",
        "Panel de control para administradores con estadísticas básicas.",
      ],
    },
  ];

  const getIcon = (type: string) => {
    switch (type) {
      case "feature":
        return <Zap size={20} className="text-amber-500" />;
      case "release":
        return <Star size={20} className="text-indigo-500" />;
      case "security":
        return <ShieldCheck size={20} className="text-emerald-500" />;
      default:
        return <GitCommit size={20} className="text-slate-500" />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans">
      <div className="max-w-3xl mx-auto px-5 sm:px-6 lg:px-8 py-12">
        <WebOnlyHomeLink
          className="inline-flex items-center gap-3 text-slate-500 hover:text-indigo-600 transition-colors mb-8 font-bold"
        >
          <ArrowLeft size={20} />
          Volver al inicio
        </WebOnlyHomeLink>

        <div className="mb-12">
          <h1 className="text-4xl font-extrabold text-slate-900 tracking-tight mb-4">
            Historial de Versiones
          </h1>
          <p className="text-lg text-slate-600">
            Mantente al día con las últimas actualizaciones, mejoras y nuevas
            características de la plataforma.
          </p>
        </div>

        <div className="space-y-12">
          {versions.map((v, index) => (
            <div key={index} className="relative pl-8 md:pl-0">
              <div className="md:grid md:grid-cols-4 md:gap-8 items-start">
                <div className="hidden md:block text-right pt-1">
                  <div className="text-sm font-bold text-slate-900">
                    {v.version}
                  </div>
                  <div className="text-sm text-slate-500">{v.date}</div>
                </div>

                <div className="md:col-span-3 relative">
                  {/* Timeline line */}
                  <div className="absolute left-[-31px] md:left-[-17px] top-3 bottom-[-48px] w-px bg-slate-200 last:hidden"></div>

                  {/* Timeline dot */}
                  <div className="absolute left-[-39px] md:left-[-25px] top-1 w-4 h-4 rounded-full bg-white border-2 border-indigo-500 z-10"></div>

                  <div className="md:hidden mb-2">
                    <span className="text-sm font-bold text-slate-900 mr-2">
                      {v.version}
                    </span>
                    <span className="text-sm text-slate-500">{v.date}</span>
                  </div>

                  <div className="bg-white rounded-3xl p-6 shadow-xl border border-slate-100 border border-slate-200">
                    <div className="flex items-center gap-3 mb-4">
                      {getIcon(v.type)}
                      <h3 className="text-xl font-bold text-slate-900">
                        {v.title}
                      </h3>
                    </div>

                    <ul className="space-y-3">
                      {v.changes.map((change, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-3 text-slate-600"
                        >
                          <CheckCircle2
                            size={18}
                            className="text-emerald-500 shrink-0 mt-0.5"
                          />
                          <span className="leading-relaxed">{change}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
