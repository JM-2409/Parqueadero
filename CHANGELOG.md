# Historial de cambios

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
