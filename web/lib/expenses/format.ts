const nf = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** "1,234.56 USD" — statement amounts keep cents, unlike fmtMoney. */
export function fmtAmount(v: number, currency: string): string {
  return `${nf.format(v)} ${currency}`;
}

export function fmtSigned(v: number, direction: "expense" | "income", currency: string): string {
  return `${direction === "expense" ? "−" : "+"}${fmtAmount(v, currency)}`;
}

export function monthStart(isoDate: string): string {
  return `${isoDate.slice(0, 7)}-01`;
}
