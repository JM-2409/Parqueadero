-- Garantizar que una solicitud solo referencie impresoras de su mismo parqueadero.
CREATE UNIQUE INDEX IF NOT EXISTS idx_parking_printers_id_lot_unique
  ON public.parking_printers(id, parking_lot_id);

ALTER TABLE public.printer_config_requests
  DROP CONSTRAINT IF EXISTS printer_config_requests_printer_id_fkey;

ALTER TABLE public.printer_config_requests
  ADD CONSTRAINT printer_config_requests_printer_lot_fkey
  FOREIGN KEY (printer_id, parking_lot_id)
  REFERENCES public.parking_printers(id, parking_lot_id)
  ON DELETE CASCADE;
