// Payment modes shown when recording money. The old "card" value only appears on earlier entries.
export const METHODS = [["cash", "Cash"], ["upi", "UPI"], ["credit_card", "Credit card"], ["debit_card", "Debit card"], ["bank", "Bank"]] as const;
const LABEL: Record<string, string> = { cash: "Cash", upi: "UPI", card: "Card", credit_card: "Credit card", debit_card: "Debit card", bank: "Bank transfer", other: "Other" };
export const methodLabel = (m: string) => LABEL[m] ?? m;
