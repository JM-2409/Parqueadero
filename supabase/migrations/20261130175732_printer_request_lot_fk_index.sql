CREATE INDEX IF NOT EXISTS idx_printer_config_requests_printer_lot_fk
  ON public.printer_config_requests(printer_id, parking_lot_id);

DROP INDEX IF EXISTS public.idx_printer_config_requests_printer_id_fk;
