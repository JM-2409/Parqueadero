export function formatReceiptAmountCOP(
  value: number | string | null | undefined,
): string {
  const amount = Math.round(Number(value) || 0);
  const formattedAmount = Math.abs(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${amount < 0 ? "-$" : "$"}${formattedAmount}`;
}
