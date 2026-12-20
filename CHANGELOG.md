# Historial de cambios

## [3.0.2] — 20 de diciembre de 2026

### Impresión del recibo

- Se renombra `Imprimir` a `Imprimir / PDF` para distinguir la impresión de página del `Ticket Térmico POS`.
- Se corrige `@media print` para centrar el recibo, ocultar barras fijas nativas de Android y eliminar el desbordamiento que generaba una segunda página en blanco.
- El recibo de salida visual/imprimible y la imagen compartida por WhatsApp muestran `TOTAL PAGADO` con miles separados por punto colombiano (`$55.000`).

### Versionado

- Se agrega a `AGENTS.md` el procedimiento obligatorio de Versionado Semántico, sincronización de archivos de versión, tags anotados y GitHub Releases en cada publicación a `main`.

## [3.0.1] — 20 de diciembre de 2026

### Impresión térmica

- Se unifica el formato ESC/POS de 58 mm para Administrador y Empleado/Operario en `lib/thermal-printer.ts`, compartido por Bluetooth directo y RawBT.
- Se convierten tildes, `ñ`, espacios invisibles como `\u00A0` y puntuación tipográfica a ASCII imprimible; las filas de 58 mm quedan limitadas a 32 bytes/caracteres y la placa grande a 16 caracteres.
- El monto usa formato determinista y la fila `TOTAL PAGADO:` queda alineada. Se elimina `Atendido:` del ticket y se conserva el registro del operador en Supabase.

### Versión y Android

- Se centraliza la versión visible de la aplicación en `package.json` (`3.0.1`) y se actualiza Android a `versionCode 2` / `versionName "3.0.1"`.
- Se consolidan los ajustes visuales de Android incluidos en `main` después de `v3.0.0`: `e36be5a` (márgenes seguros y landing), `03e8330` (barras y márgenes), `f1af7dc` (barra inferior), `24ce72a` (scroll y pie), `0be652d` (login y vista Operario) y `d2e5375` (menú y cierre de sesión).
- No se requieren cambios en Supabase.

## v3.0.0 — 2 de diciembre de 2026

### Aplicación Android

- Se prepara NexoPark para Android con Capacitor 7 y el identificador `com.nexopark.app`.
- La URL predeterminada de producción es `https://parqueadero-three.vercel.app`; también se puede establecer con `CAPACITOR_SERVER_URL`.
- La sesión de Supabase se conserva con preferencias nativas y se muestra una pantalla de reintento cuando se pierde la conexión.
- En Android, la aplicación omite la landing pública y dirige al usuario al acceso o al panel activo. La landing permanece igual para navegadores web.
- Se agregan permisos Bluetooth y consultas de paquetes para RawBT y WhatsApp.
- Se aplican márgenes seguros en Android para separar encabezados, contenido, gráficas y menú lateral de las barras del sistema; los enlaces de regreso a la landing no se renderizan en la app nativa.

### Motor tarifario e impresión

- Se separan las tarifas de turnos fijos, bloques de visitantes con horas gratis y Solo Noche.
- Los turnos fijos aplican 15 minutos de gabela solo en los bordes de los cambios de turno.
- La configuración vigente al ingreso queda guardada en la sesión y el cobro se liquida al registrar la salida.
- El cierre del turno de un operario no registra salidas de vehículos, no cierra sesiones y no libera cupos.
- Se añade impresión ESC/POS por Bluetooth directo y RawBT como alternativa, conservando el formato compartido del recibo.

### Modo Demo y aislamiento

- Se incorpora una sede de demostración independiente con acceso temporal para cuentas de operario.
- Se habilitan vistas de operario, administrador y dueño para la demostración.
- Las políticas de Supabase limitan las operaciones al `parking_lot_id` asignado; el modo temporal no concede privilegios de superadministrador.
