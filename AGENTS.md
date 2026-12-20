# Guía vigente del proyecto NexoPark

## Comunicación y documentación

- Comunícate con el usuario, pregunta y explica siempre en español.
- Mantén `README.md`, `CHANGELOG.md` y esta guía en español.
- Escribe en español los mensajes de confirmación de Git.

## Arquitectura

- Aplicación web con Next.js 15 App Router, React 19 y TypeScript.
- Supabase provee PostgreSQL, autenticación, almacenamiento y actualizaciones en tiempo real.
- La aplicación móvil Android usa Capacitor 7 y carga la aplicación Next.js alojada en producción.
- La URL predeterminada de Android es `https://parqueadero-three.vercel.app`; `CAPACITOR_SERVER_URL` puede reemplazarla. Mantén `cleartext: false`.
- Vercel compila con `next build`; no cambies el proyecto a exportación estática.
- La plataforma nativa y sus dependencias deben sincronizarse con `npx cap sync android`.

## Operación y tarifas

- El motor admite tres esquemas aislados: turnos fijos de 6:00 a. m. a 6:00 p. m. y de 6:00 p. m. a 6:00 a. m.; bloques configurables para visitantes con horas gratis; y tarifa Solo Noche.
- En turnos fijos, los 15 minutos de gabela aplican únicamente junto al cambio de turno. Una entrada con salida registrada debe conservar el cobro mínimo configurado por ese esquema.
- La tarifa Solo Noche cuenta las franjas nocturnas y puede configurar un mínimo para entradas y salidas durante el día.
- Al crear la sesión se captura una copia de las reglas y ajustes tarifarios. Los cambios posteriores no deben alterar el cálculo al cierre.
- La salida se registra cuando el operario usa la acción normal de salida. Terminar el turno del operario solo registra el evento de cierre de turno: no cierra sesiones abiertas, no registra salidas de vehículos y no libera cupos.
- Conserva las preferencias de tipos de vehículo y la capacidad de cada sede; no las cambies como parte de una mejora tarifaria.

## Seguridad y demostración

- Las políticas RLS deben restringir los datos al `parking_lot_id` autorizado; nunca dependas solo de filtros del cliente.
- El modo Demo se asigna únicamente a cuentas de operario vinculadas a la sede marcada `is_demo`.
- La sede demo es independiente de las sedes reales. El rol temporal de administrador no equivale a superadministrador y no puede consultar ni modificar otros parqueaderos.
- La fecha de vencimiento y el interruptor de modo Demo deben validarse tanto en servidor como en base de datos/RLS.
- Toda migración remota debe ser aditiva y no destructiva, a menos que el usuario autorice expresamente lo contrario. No ejecutar `DROP`, `TRUNCATE` ni `DELETE` como parte de una migración.
- No expongas `SUPABASE_SERVICE_ROLE_KEY` en el cliente ni la incluyas en el repositorio.

## Impresión y Android

- Reutiliza una sola plantilla ESC/POS para recibos térmicos de 58 mm.
- En Android, se puede seleccionar Bluetooth directo con `capacitor-thermal-printer` o RawBT como alternativa; el modo y la dirección de impresora son preferencias locales del dispositivo.
- Centraliza los recibos de 58 mm en `lib/thermal-printer.ts`. Antes de imprimir, limpia el texto con `limpiarTextoTermico`, alinea filas con `fila32` y formatea los valores con `formatearPesosTermico`; no incluyas la fila `Atendido:` en el ticket. Conserva el nombre del operador en los datos guardados en Supabase.
- Conserva las consultas del manifiesto Android para `ru.a402d.rawbtprinter` y `com.whatsapp`, además de los permisos Bluetooth requeridos por Android 12+.
- La app nativa omite la landing y redirige al acceso o al panel según la sesión. La navegación web mantiene la landing pública.
- Android usa `viewport-fit=cover` y márgenes seguros mínimos de 32 px arriba y 56 px abajo para paneles y menú lateral.
- La falta de conexión nativa debe presentar la pantalla de NexoPark con opción de reintento.

## Desarrollo y validación

- Sigue los patrones existentes, realiza cambios pequeños y conserva las modificaciones previas del usuario.
- Ejecuta las pruebas dirigidas y el lint de los archivos afectados; ejecuta `npm run build` para validar cambios que afecten el empaquetado.
- Antes de sincronizar Android, confirma que Capacitor apunte al dominio HTTPS correcto.
- No incluyas archivos locales del IDE (`.idea/`) en cambios de aplicación.

## Control obligatorio de versión y Releases

- Versión actual del proyecto: `3.0.2`. `package.json` es la fuente única; `lib/version.ts` exporta `APP_VERSION` para mostrarla en la interfaz. No dupliques versiones actuales como textos fijos.
- En cada tarea finalizada que modifique la aplicación y se publique en `main`, actualiza la versión con Versionado Semántico una sola vez en el commit final, no por borradores ni intentos fallidos:
  - Parche (`x.y.Z`): correcciones de errores, ajustes visuales/CSS, textos o mejoras menores.
  - Menor (`x.Y.0`): nuevas funcionalidades o módulos visibles para el usuario.
  - Mayor (`X.0.0`): rediseños grandes o cambios estructurales incompatibles.
- Sincroniza cada versión en `package.json` (`"version": "X.Y.Z"`; y su lockfile), `android/app/build.gradle` (`versionName "X.Y.Z"` e incremento de `versionCode` en `+1`), `CHANGELOG.md` (sección `## [X.Y.Z]` con fecha actual y resumen en español), `README.md` y esta referencia de versión actual en `AGENTS.md`. La interfaz debe tomar la versión de `APP_VERSION`; nunca cambies `capacitor.config.ts` para versionar.
- Valida con `npx tsc --noEmit`, `npm run lint` y las pruebas relevantes antes de publicar. Luego de validar, publica el commit en `main`, crea el tag anotado `git tag -a vX.Y.Z -m "NexoPark vX.Y.Z"` y súbelo con `git push origin vX.Y.Z`.
- Si `gh` está disponible y autenticado, publica el GitHub Release `vX.Y.Z` con las notas del `CHANGELOG.md`. Si la sesión no tiene permiso, entrega las notas exactas para publicarlas manualmente.
- En tareas exclusivamente de documentación menor, solo cuando el usuario lo indique explícitamente, se puede omitir el incremento si no aporta valor.
