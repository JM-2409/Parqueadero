import { describe, expect, it } from "vitest";
import { formatReceiptAmountCOP } from "./receipt-format";

describe("formatReceiptAmountCOP", () => {
  it("usa separador colombiano con punto y sin espacios", () => {
    expect(formatReceiptAmountCOP(55000)).toBe("$55.000");
    expect(formatReceiptAmountCOP("1234567")).toBe("$1.234.567");
  });

  it("redondea montos y conserva el signo negativo", () => {
    expect(formatReceiptAmountCOP(55000.6)).toBe("$55.001");
    expect(formatReceiptAmountCOP(-55000)).toBe("-$55.000");
  });

  it("trata valores nulos o no numéricos como cero", () => {
    expect(formatReceiptAmountCOP(null)).toBe("$0");
    expect(formatReceiptAmountCOP("invalido")).toBe("$0");
  });
});
