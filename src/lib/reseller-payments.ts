import { parseQuote, type AccessQuote, type PaymentSelection } from "./business-tools";
import { cents, currency, object, terminalStatus, type Json } from "./reseller";
import type { OperationRecord } from "./reseller-operation";

/** Use the accepted attempt's saved instructions and quote, including after reload. */
export function resellerBankTransfer(record: OperationRecord | undefined, language: "en" | "fr") {
  if (!record || record.kind !== "fund" || !record.transactionId || record.rejected) return;
  const result = object(record.result);
  if (terminalStatus(result.paymentStatus || result.status)) return;
  const method = object(record.context?.method);
  if (method.type !== "BANK") return;
  const quote = object(record.context?.quote);
  const text = (value: unknown) => (typeof value === "string" && value.trim() ? value : undefined);
  return {
    bankName: text(method.bankName),
    accountName: text(method.bankAccountName),
    accountNumber: text(method.bankAccountNumber),
    instructions:
      text(method[language === "fr" ? "bankInstructionsFr" : "bankInstructionsEn"]) ||
      text(method.localizedBankInstructions) ||
      text(method.bankInstructions),
    reference:
      text(result.transactionReference) || text(result.internalReference) || text(result.reference),
    amount:
      cents(quote.totalToPay) != null && currency(quote.totalToPayCurrency)
        ? { value: cents(quote.totalToPay)! / 100, currency: currency(quote.totalToPayCurrency) }
        : undefined,
  };
}
export type ResellerQuote = AccessQuote & {
  requestedAmount: number;
  requestedCurrency: string;
  netAmount: number;
  netAmountCurrency: string;
  paymentAmount?: number;
  paymentCurrency?: string;
  estimatedKwh?: number | null;
};
type Request = <T>(path: string, init?: RequestInit) => Promise<T>;
export function resellerQuotePath(
  action: string,
  amount: number,
  denomination: string,
  payment: PaymentSelection,
  extra: Json = {},
) {
  const query = new URLSearchParams({
    action,
    amount: String(amount),
    currency: denomination,
    paymentMethodId: String(payment.id),
    feeApplicationMode: payment.feeApplicationMode,
    paymentCurrency: payment.currency,
  });
  if (payment.fiatWalletId) query.set("fiatWalletId", String(payment.fiatWalletId));
  if (payment.networkId) query.set("networkId", String(payment.networkId));
  for (const [key, value] of Object.entries(extra))
    if (value != null && value !== "") query.set(key, String(value));
  return `/customer-api/fees?${query}`;
}
export async function fundingQuote(
  request: Request,
  minimum: number,
  denomination: string,
  payment: PaymentSelection,
) {
  const required = cents(minimum);
  if (!(required && required > 0) || !currency(denomination))
    throw new Error("The stock funding minimum is unavailable.");
  let amount = required;
  for (let attempt = 0; attempt < 8; attempt++) {
    const raw = object(
      await request(resellerQuotePath("FUND_WALLET", amount / 100, denomination, payment)),
    );
    parseQuote(raw, ["EXCLUSIVE", "INCLUSIVE"]);
    if (
      cents(raw.requestedAmount) !== amount ||
      currency(raw.requestedCurrency) !== denomination ||
      currency(raw.netAmountCurrency) !== denomination
    )
      throw new Error("The wallet credit quote could not be verified.");
    const credit = cents(raw.netAmount);
    if (credit != null && credit >= required) return raw as unknown as ResellerQuote;
    if (credit == null || raw.appliedFeeApplicationMode !== "INCLUSIVE")
      throw new Error("This payment does not fund the full stock minimum.");
    const next = amount + required - credit;
    if (!Number.isSafeInteger(next) || next <= amount) break;
    amount = next;
  }
  throw new Error("A qualifying stock funding quote is unavailable.");
}
export const quoteFingerprint = (quote: AccessQuote) =>
  JSON.stringify([
    quote.totalToPay,
    quote.totalToPayCurrency,
    quote.fees,
    quote.feesCurrency,
    object(quote).netAmount,
    object(quote).netAmountCurrency,
  ]);
export function requireFreshQuote(quote: { at: number; value: AccessQuote }, latest: AccessQuote) {
  if (
    Date.now() - quote.at > 60000 ||
    Date.now() < quote.at ||
    quoteFingerprint(quote.value) !== quoteFingerprint(latest)
  )
    throw new Error(
      "The price changed or the quote expired. Review a new quote before confirming.",
    );
}
