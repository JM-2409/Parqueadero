-- Índices de soporte para claves foráneas sin índice cubriente.
CREATE INDEX IF NOT EXISTS idx_employee_logs_user_id_fk
  ON public.employee_logs(user_id);

CREATE INDEX IF NOT EXISTS idx_parking_printers_created_by_fk
  ON public.parking_printers(created_by);

CREATE INDEX IF NOT EXISTS idx_parking_sessions_entry_employee_id_fk
  ON public.parking_sessions(entry_employee_id);

CREATE INDEX IF NOT EXISTS idx_parking_sessions_exit_employee_id_fk
  ON public.parking_sessions(exit_employee_id);

CREATE INDEX IF NOT EXISTS idx_printer_config_requests_printer_id_fk
  ON public.printer_config_requests(printer_id);

CREATE INDEX IF NOT EXISTS idx_printer_config_requests_reviewed_by_fk
  ON public.printer_config_requests(reviewed_by);

-- Evaluar auth.uid() una sola vez por consulta, conservando el acceso actual.
DROP POLICY IF EXISTS "cash_minor_assignments_same_lot" ON public.cash_minor_assignments;
CREATE POLICY "cash_minor_assignments_same_lot"
  ON public.cash_minor_assignments
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.parking_lot_id = cash_minor_assignments.parking_lot_id
        AND p.role = ANY (ARRAY['admin'::text, 'employee'::text])
    )
  );

DROP POLICY IF EXISTS "cash_minor_balance_same_lot" ON public.cash_minor_balances;
CREATE POLICY "cash_minor_balance_same_lot"
  ON public.cash_minor_balances
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.parking_lot_id = cash_minor_balances.parking_lot_id
        AND p.role = ANY (ARRAY['admin'::text, 'employee'::text])
    )
  );

DROP POLICY IF EXISTS "cash_minor_history_same_lot" ON public.cash_minor_history;
CREATE POLICY "cash_minor_history_same_lot"
  ON public.cash_minor_history
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.parking_lot_id = cash_minor_history.parking_lot_id
        AND p.role = ANY (ARRAY['admin'::text, 'employee'::text])
    )
  );

DROP POLICY IF EXISTS "cash_minor_invoices_same_lot" ON public.cash_minor_invoices;
CREATE POLICY "cash_minor_invoices_same_lot"
  ON public.cash_minor_invoices
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.cash_minor_assignments a
      JOIN public.profiles p ON p.parking_lot_id = a.parking_lot_id
      WHERE a.id = cash_minor_invoices.assignment_id
        AND p.id = (SELECT auth.uid())
        AND p.role = ANY (ARRAY['admin'::text, 'employee'::text])
    )
  );

DROP POLICY IF EXISTS "cash_withdrawals_read_own_lot" ON public.cash_withdrawals;
CREATE POLICY "cash_withdrawals_read_own_lot"
  ON public.cash_withdrawals
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.parking_lot_id = cash_withdrawals.parking_lot_id
        AND p.role = ANY (ARRAY['admin'::text, 'employee'::text])
    )
  );
