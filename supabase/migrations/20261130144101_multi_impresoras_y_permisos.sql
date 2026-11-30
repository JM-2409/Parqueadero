-- Migración: Soporte multi-impresora por parqueadero y control de permisos para empleados
-- Versión: 2.6.0

-- 1. Tabla de impresoras configuradas por parqueadero (solo Admin y Superadmin pueden modificar)
CREATE TABLE IF NOT EXISTS public.parking_printers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parking_lot_id uuid NOT NULL REFERENCES public.parking_lots(id) ON DELETE CASCADE,
  name text NOT NULL,
  connection_type text NOT NULL CHECK (
    connection_type IN ('rawbt', 'bluetooth', 'usb', 'network', 'thermal_html', 'standard')
  ),
  paper_width text NOT NULL DEFAULT '58mm' CHECK (paper_width IN ('58mm', '80mm')),
  model text,
  host text,
  port integer CHECK (port IS NULL OR (port BETWEEN 1 AND 65535)),
  feed_lines integer NOT NULL DEFAULT 4 CHECK (feed_lines BETWEEN 1 AND 10),
  auto_cut boolean NOT NULL DEFAULT false,
  footer_text text DEFAULT E'Conserve este recibo\nGracias por su visita',
  show_employee boolean NOT NULL DEFAULT true,
  show_custom_fields boolean NOT NULL DEFAULT true,
  is_default boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_parking_printers_lot_id
  ON public.parking_printers(parking_lot_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_parking_printers_single_default
  ON public.parking_printers(parking_lot_id)
  WHERE is_default = true;

ALTER TABLE public.parking_printers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "parking_printers_read_own_lot" ON public.parking_printers;
CREATE POLICY "parking_printers_read_own_lot"
  ON public.parking_printers
  FOR SELECT TO authenticated
  USING (
    internal.get_user_role() = 'superadmin'
    OR parking_lot_id = internal.get_user_parking_lot()
  );

DROP POLICY IF EXISTS "parking_printers_admin_manage" ON public.parking_printers;
CREATE POLICY "parking_printers_admin_manage"
  ON public.parking_printers
  FOR ALL TO authenticated
  USING (
    internal.get_user_role() = 'superadmin'
    OR (
      parking_lot_id = internal.get_user_parking_lot()
      AND internal.get_user_role() = 'admin'
    )
  )
  WITH CHECK (
    internal.get_user_role() = 'superadmin'
    OR (
      parking_lot_id = internal.get_user_parking_lot()
      AND internal.get_user_role() = 'admin'
    )
  );

-- 2. Tabla de solicitudes de permiso de empleados para configurar/seleccionar impresora
CREATE TABLE IF NOT EXISTS public.printer_config_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parking_lot_id uuid NOT NULL REFERENCES public.parking_lots(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  printer_id uuid REFERENCES public.parking_printers(id) ON DELETE CASCADE,
  device_label text NOT NULL,
  request_reason text,
  status text NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'approved', 'rejected', 'revoked')
  ),
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_printer_requests_lot_status
  ON public.printer_config_requests(parking_lot_id, status);

CREATE INDEX IF NOT EXISTS idx_printer_requests_employee
  ON public.printer_config_requests(employee_id, parking_lot_id);

ALTER TABLE public.printer_config_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "printer_requests_select_own_or_admin" ON public.printer_config_requests;
CREATE POLICY "printer_requests_select_own_or_admin"
  ON public.printer_config_requests
  FOR SELECT TO authenticated
  USING (
    internal.get_user_role() = 'superadmin'
    OR (
      parking_lot_id = internal.get_user_parking_lot()
      AND (
        internal.get_user_role() = 'admin'
        OR employee_id = (select auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS "printer_requests_insert_employee" ON public.printer_config_requests;
CREATE POLICY "printer_requests_insert_employee"
  ON public.printer_config_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    internal.get_user_role() = 'superadmin'
    OR (
      parking_lot_id = internal.get_user_parking_lot()
      AND (
        internal.get_user_role() = 'admin'
        OR (
          employee_id = (select auth.uid())
          AND status = 'pending'
        )
      )
    )
  );

DROP POLICY IF EXISTS "printer_requests_admin_update_delete" ON public.printer_config_requests;
CREATE POLICY "printer_requests_admin_update_delete"
  ON public.printer_config_requests
  FOR UPDATE TO authenticated
  USING (
    internal.get_user_role() = 'superadmin'
    OR (
      parking_lot_id = internal.get_user_parking_lot()
      AND internal.get_user_role() = 'admin'
    )
  )
  WITH CHECK (
    internal.get_user_role() = 'superadmin'
    OR (
      parking_lot_id = internal.get_user_parking_lot()
      AND internal.get_user_role() = 'admin'
    )
  );

DROP POLICY IF EXISTS "printer_requests_admin_delete" ON public.printer_config_requests;
CREATE POLICY "printer_requests_admin_delete"
  ON public.printer_config_requests
  FOR DELETE TO authenticated
  USING (
    internal.get_user_role() = 'superadmin'
    OR (
      parking_lot_id = internal.get_user_parking_lot()
      AND internal.get_user_role() = 'admin'
    )
  );

-- 3. Habilitar Realtime para que el empleado reciba aprobación al instante
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'printer_config_requests'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.printer_config_requests;
  END IF;
END $$;
