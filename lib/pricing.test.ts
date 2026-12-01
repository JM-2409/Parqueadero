import { expect, test, describe } from "vitest";
import { calculateFee, formatDateKey, TariffRule, PricingSettings, SpecialTariff } from "./pricing";

describe("calculateFee", () => {
  const entryTime = new Date("2024-05-20T10:00:00-05:00");
  const exitTime = new Date("2024-05-20T11:00:00-05:00");

  test("interpreta los días de facturación en la zona horaria del parqueadero", () => {
    expect(formatDateKey(new Date("2025-03-01T02:00:00Z"))).toBe("2025-02-28");
  });

  test("should return 0 when rules is an empty array", () => {
    const rules: TariffRule[] = [];
    const result = calculateFee(entryTime, exitTime, rules);
    expect(result).toBe(0);
  });

  test("should return 0 when rules is null", () => {
    // Intentionally passing null to test error handling
    const result = calculateFee(entryTime, exitTime, null as unknown as TariffRule[]);
    expect(result).toBe(0);
  });

  test("should return 0 when rules is undefined", () => {
    // Intentionally passing undefined to test error handling
    const result = calculateFee(entryTime, exitTime, undefined as unknown as TariffRule[]);
    expect(result).toBe(0);
  });

  test("should return 0 when exitTime is before entryTime", () => {
    const rules: TariffRule[] = [
      { vehicle_type: "car", rate_type: "hora", amount: 1000 }
    ];
    const earlierExitTime = new Date(entryTime.getTime() - 1000);
    const result = calculateFee(entryTime, earlierExitTime, rules);
    expect(result).toBe(0);
  });

  test("happy path: should calculate fee correctly for hourly rate", () => {
    const rules: TariffRule[] = [
      { vehicle_type: "car", rate_type: "hora", amount: 1000 }
    ];
    const result = calculateFee(entryTime, exitTime, rules);
    expect(result).toBe(1000);
  });

  // Pruebas para tarifas por minuto
  test("should calculate fee for minute rate", () => {
    const rules: TariffRule[] = [
      { vehicle_type: "car", rate_type: "minuto", amount: 50 }
    ];
    const exitMins = new Date("2024-05-20T10:30:00-05:00"); // 30 minutos
    const result = calculateFee(entryTime, exitMins, rules);
    expect(result).toBe(1500); // 30 mins * 50
  });

  // Pruebas para tarifas por segundo
  test("should calculate fee for second rate", () => {
    const rules: TariffRule[] = [
      { vehicle_type: "car", rate_type: "segundo", amount: 1 }
    ];
    const exitSecs = new Date("2024-05-20T10:05:00-05:00"); // 5 minutos = 300 segundos
    const result = calculateFee(entryTime, exitSecs, rules);
    expect(result).toBe(300); // 300 segundos * 1
  });

  // Pruebas para tiempo de gracia de entrada
  test("should apply entry grace period correctly (0 fee)", () => {
    const rules: TariffRule[] = [
      { vehicle_type: "car", rate_type: "hora", amount: 1000 }
    ];
    const settings: PricingSettings = { entry_grace_period_mins: 15 };
    const earlyExit = new Date("2024-05-20T10:14:00-05:00"); // 14 mins (< 15 mins)
    const result = calculateFee(entryTime, earlyExit, rules, settings);
    expect(result).toBe(0);
  });

  test("should NOT apply entry grace period if time exceeded", () => {
    const rules: TariffRule[] = [
      { vehicle_type: "car", rate_type: "hora", amount: 1000 }
    ];
    const settings: PricingSettings = { entry_grace_period_mins: 15 };
    const lateExit = new Date("2024-05-20T10:16:00-05:00"); // 16 mins (> 15 mins)
    const result = calculateFee(entryTime, lateExit, rules, settings);
    expect(result).toBe(1000); // Se cobra 1 hora completa
  });

  // Pruebas de topes de turnos (Día y Noche) sin tiempos de gracia (para simplificar)
  test("should apply day shift limit (tope de día)", () => {
    // Entra a las 8 AM, sale a las 4 PM (8 horas)
    const entryDay = new Date("2024-05-20T08:00:00-05:00");
    const exitDay = new Date("2024-05-20T16:00:00-05:00");
    const rules: TariffRule[] = [
      { vehicle_type: "car", rate_type: "hora", amount: 1000 },
      { vehicle_type: "car", rate_type: "dia", amount: 5000 } // Tope de día 5000
    ];
    const result = calculateFee(entryDay, exitDay, rules, { shift_grace_period_mins: 0 });
    // 8 horas * 1000 = 8000, debe toparse a 5000
    expect(result).toBe(5000);
  });

  test("should apply night shift limit (tope de noche)", () => {
    // Entra a las 8 PM, sale a las 2 AM (6 horas)
    const entryNight = new Date("2024-05-20T20:00:00-05:00");
    const exitNight = new Date("2024-05-21T02:00:00-05:00");
    const rules: TariffRule[] = [
      { vehicle_type: "car", rate_type: "hora", amount: 1000 },
      { vehicle_type: "car", rate_type: "noche", amount: 4000 } // Tope de noche 4000
    ];
    const result = calculateFee(entryNight, exitNight, rules, { shift_grace_period_mins: 0 });
    // 6 horas * 1000 = 6000, debe toparse a 4000
    expect(result).toBe(4000);
  });

  // Pruebas cruzando turnos (Día -> Noche)
  test("should calculate correctly across day and night shifts", () => {
    // Turno día por defecto es 6:00 a 18:00
    // Entra a las 14:00 (4 horas del turno día)
    // Sale a las 22:00 (4 horas del turno noche)
    const crossEntry = new Date("2024-05-20T14:00:00-05:00");
    const crossExit = new Date("2024-05-20T22:00:00-05:00");
    const rules: TariffRule[] = [
      { vehicle_type: "car", rate_type: "hora", amount: 1000 },
      { vehicle_type: "car", rate_type: "dia", amount: 3000 },
      { vehicle_type: "car", rate_type: "noche", amount: 3500 }
    ];
    const result = calculateFee(crossEntry, crossExit, rules, { shift_grace_period_mins: 0 });

    // Segmento Día (14:00 a 18:00): 4 horas = 4000, se topa a 3000
    // Segmento Noche (18:00 a 22:00): 4 horas = 4000, se topa a 3500
    // Total: 3000 + 3500 = 6500
    expect(result).toBe(6500);
  });

  // Pruebas de bloque de 12 horas
  test("should calculate block of 12h accurately", () => {
    // El bloque evalúa intervalos de 12h. Si entra 10 AM y sale 25 horas después (11 AM sig dia).
    const entryBlock = new Date("2024-05-20T10:00:00-05:00");
    const exitBlock = new Date("2024-05-21T11:00:00-05:00"); // 25 horas
    const rules: TariffRule[] = [
      { vehicle_type: "car", rate_type: "hora", amount: 1000 },
      { vehicle_type: "car", rate_type: "bloque_12h", amount: 5000 }
    ];
    const result = calculateFee(entryBlock, exitBlock, rules, { shift_grace_period_mins: 0 });

    // Bloque 1 (10 AM a 10 PM) = 12 horas. 12000 -> topado a 5000
    // Bloque 2 (10 PM a 10 AM) = 12 horas. 12000 -> topado a 5000
    // Bloque 3 (10 AM a 11 AM) = 1 hora. 1000 -> topado a 5000? no, se cobra 1000.
    // Total = 5000 + 5000 + 1000 = 11000.
    expect(result).toBe(11000);
  });

  // Pruebas de Shift Grace Period (Gabela de Turnos)
  test("should charge a complete turn when entering inside the shift grace period", () => {
    // Turno día empieza a las 06:00
    // Entra 05:45 (dentro del grace period de 15 min), sale a las 10:00.
    // Se debería ajustar la entrada a las 06:00
    const entryEarly = new Date("2024-05-20T05:45:00-05:00");
    const exitShift = new Date("2024-05-20T10:00:00-05:00");
    const rules: TariffRule[] = [
      { vehicle_type: "car", rate_type: "hora", amount: 1000 },
      { vehicle_type: "car", rate_type: "dia", amount: 5000, start_time: "06:00", end_time: "18:00" },
      { vehicle_type: "car", rate_type: "noche", amount: 4000, start_time: "18:00" }
    ];
    // Por defecto shift_grace_period_mins es 15
    const result = calculateFee(entryEarly, exitShift, rules);

    // La entrada se ajusta al inicio del turno y nunca baja de la tarifa fija del día.
    expect(result).toBe(5000);
  });

  test("should not add the next full turn when exiting inside the shift grace period", () => {
    // Turno de día termina (y noche empieza) a las 18:00.
    // Entra 15:00, sale 18:10 (dentro del grace period de 15 min de salida para noche).
    // Se debería ajustar la salida a las 18:00.
    const entryShift = new Date("2024-05-20T15:00:00-05:00");
    const exitLate = new Date("2024-05-20T18:10:00-05:00");
    const rules: TariffRule[] = [
      { vehicle_type: "car", rate_type: "hora", amount: 1000 },
      { vehicle_type: "car", rate_type: "dia", amount: 5000, start_time: "06:00" },
      { vehicle_type: "car", rate_type: "noche", amount: 4000, start_time: "18:00" }
    ];
    const result = calculateFee(entryShift, exitLate, rules);

    // Se ajusta la salida a 18:00 y se factura únicamente el turno día.
    expect(result).toBe(5000);
  });

  describe("esquemas de tarifas aislados", () => {
    const shifts: TariffRule[] = [
      { vehicle_type: "carros", rate_type: "dia", amount: 3000, start_time: "06:00", end_time: "18:00" },
      { vehicle_type: "carros", rate_type: "noche", amount: 5000, start_time: "18:00" },
    ];

    test("cobra un turno día mínimo si entra y sale antes del cambio aunque aplique la gracia inicial", () => {
      expect(
        calculateFee(
          new Date("2025-03-01T17:45:00-05:00"),
          new Date("2025-03-01T17:59:00-05:00"),
          shifts,
          { entry_grace_period_mins: 15 },
        ),
      ).toBe(3000);
    });

    test("entrada en gabela que cruza el cambio cobra solo el turno nuevo", () => {
      expect(
        calculateFee(
          new Date("2025-03-01T17:45:00-05:00"),
          new Date("2025-03-01T18:10:00-05:00"),
          shifts,
        ),
      ).toBe(5000);
    });

    test("la gabela de salida evita el nuevo turno hasta el minuto 15 y no fuera de los bordes", () => {
      const entry = new Date("2025-03-01T18:00:00-05:00");
      expect(
        calculateFee(entry, new Date("2025-03-02T06:15:00-05:00"), shifts),
      ).toBe(5000);
      expect(
        calculateFee(entry, new Date("2025-03-02T06:16:00-05:00"), shifts),
      ).toBe(8000);
      expect(
        calculateFee(
          new Date("2025-03-02T00:00:00-05:00"),
          new Date("2025-03-02T01:00:00-05:00"),
          shifts,
        ),
      ).toBe(5000);
    });

    test("cobra al menos un turno cuando el registro de salida tiene la misma hora de ingreso", () => {
      const timestamp = new Date("2025-03-01T20:00:00-05:00");
      expect(calculateFee(timestamp, timestamp, shifts)).toBe(5000);
    });

    test("aplica bloques de visitantes con gracia recurrente o única", () => {
      const rules: TariffRule[] = [
        { vehicle_type: "carros", rate_type: "bloque", amount: 5000 },
      ];
      const entry = new Date("2025-03-01T08:00:00-05:00");
      const recurrent = { pricing_mode: "visitor_blocks" as const, free_hours: 3, block_hours: 12, block_grace_variant: "recurring" as const };
      const entryOnly = { ...recurrent, block_grace_variant: "entry_only" as const };

      expect(
        calculateFee(entry, new Date("2025-03-01T11:00:00-05:00"), rules, recurrent),
      ).toBe(0);
      expect(
        calculateFee(entry, new Date("2025-03-02T00:00:00-05:00"), rules, recurrent),
      ).toBe(5000);
      expect(
        calculateFee(entry, new Date("2025-03-02T03:00:00-05:00"), rules, recurrent),
      ).toBe(10000);
      expect(
        calculateFee(entry, new Date("2025-03-02T03:00:00-05:00"), rules, entryOnly),
      ).toBe(10000);
    });

    test("tarifa de solo noche ignora el día y respeta el mínimo configurable", () => {
      const settings = { pricing_mode: "night_only" as const };
      const dayEntry = new Date("2025-03-01T10:00:00-05:00");
      expect(
        calculateFee(dayEntry, new Date("2025-03-01T17:00:00-05:00"), shifts, settings),
      ).toBe(0);
      expect(
        calculateFee(dayEntry, new Date("2025-03-01T17:00:00-05:00"), shifts, {
          ...settings,
          night_minimum_same_day: true,
        }),
      ).toBe(5000);
      expect(
        calculateFee(
          new Date("2025-03-01T17:00:00-05:00"),
          new Date("2025-03-02T06:15:00-05:00"),
          shifts,
          settings,
        ),
      ).toBe(5000);
      expect(
        calculateFee(
          new Date("2025-03-01T17:00:00-05:00"),
          new Date("2025-03-03T08:00:00-05:00"),
          shifts,
          settings,
        ),
      ).toBe(10000);
    });
  });

  describe("Tarifas Especiales por Placa", () => {
    const rules: TariffRule[] = [
      { vehicle_type: "car", rate_type: "hora", amount: 2000 },
      { vehicle_type: "car", rate_type: "dia", amount: 15000 }
    ];

    test("debe aplicar tarifa especial diaria ($5.000) dentro del rango de vigencia", () => {
      const entry = new Date("2025-03-01T08:00:00-05:00");
      const exit = new Date("2025-03-01T18:00:00-05:00");
      const specialTariffs: SpecialTariff[] = [
        {
          plate: "ABC123",
          rate_type: "dia",
          amount: 5000,
          start_date: "2025-03-01T00:00:00-05:00",
          is_active: true
        }
      ];

      const fee = calculateFee(entry, exit, rules, undefined, specialTariffs);
      expect(fee).toBe(5000);
    });

    test("debe cobrar $0 en segundo ingreso el mismo día si la fecha ya fue pagada previa", () => {
      const entry = new Date("2025-03-01T14:00:00-05:00");
      const exit = new Date("2025-03-01T16:00:00-05:00");
      const specialTariffs: SpecialTariff[] = [
        {
          plate: "ABC123",
          rate_type: "dia",
          amount: 5000,
          start_date: "2025-03-01T00:00:00-05:00",
          is_active: true
        }
      ];
      const pastPaidDates = ["2025-03-01"];

      const fee = calculateFee(entry, exit, rules, undefined, specialTariffs, pastPaidDates);
      expect(fee).toBe(0);
    });

    test("debe realizar cálculo mixto (tarifa normal antes de fecha especial + tarifa especial)", () => {
      // Ingresa el 28 de Feb a las 18:00 (6 horas antes del 1 de marzo)
      // Sale el 1 de Marzo a las 12:00
      const entry = new Date("2025-02-28T18:00:00-05:00");
      const exit = new Date("2025-03-01T12:00:00-05:00");
      const specialTariffs: SpecialTariff[] = [
        {
          plate: "ABC123",
          rate_type: "dia",
          amount: 5000,
          start_date: "2025-03-01T00:00:00-05:00",
          is_active: true
        }
      ];

      // Segmento 1: 28 Feb 18:00 a 1 Mar 00:00 (6 horas * 2000 = 12000, max dia 15000 => 12000)
      // Segmento 2: 1 Mar 00:00 a 1 Mar 12:00 (Tarifa especial dia => 5000)
      // Total: 12000 + 5000 = 17000
      const fee = calculateFee(entry, exit, rules, { shift_grace_period_mins: 0 }, specialTariffs);
      expect(fee).toBe(17000);
    });
  });
});
