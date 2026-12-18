import { object, type Json } from "./reseller";
import { escapeHtml } from "./receipt";

export type BillReceipt = {
  language: "en" | "fr";
  reference: string;
  fileName: string;
  product: string;
  total?: string;
  rows: { label: string; value: string; token?: boolean }[];
};
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const decimal = (value: unknown) =>
  (typeof value === "number" || typeof value === "string") &&
  /^\d+(?:\.\d+)?$/.test(String(value).trim()) &&
  Number.isFinite(Number(value))
    ? String(value).trim()
    : undefined;
const currency = (value: unknown) =>
  /^[A-Z]{3}$/.test(text(value).toUpperCase()) ? text(value).toUpperCase() : "";
const id = (value: unknown) =>
  /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) > 0
    ? Number(value)
    : undefined;
function precision(code: string) {
  return (
    new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions()
      .maximumFractionDigits ?? 2
  );
}
function minor(value: string, digits: number) {
  const [whole, fraction = ""] = value.split(".");
  return (
    BigInt(whole + fraction.padEnd(digits, "0").slice(0, digits)) +
    (Number(fraction[digits] || 0) >= 5 ? 1n : 0n)
  );
}
function money(value: unknown, code: unknown, language: "en" | "fr") {
  const number = decimal(value),
    iso = currency(code);
  if (!number || !iso) return "";
  const [whole, fraction = ""] = number.split(".");
  const grouped = whole
    .replace(/^0+(?=\d)/, "")
    .replace(/\B(?=(\d{3})+(?!\d))/g, language === "fr" ? "\u202f" : ",");
  const decimals = fraction.padEnd(precision(iso), "0");
  return `${grouped}${decimals ? (language === "fr" ? "," : ".") + decimals : ""} ${iso}`;
}
function date(value: unknown, language: "en" | "fr") {
  if (!text(value)) return "";
  const raw = text(value);
  const calendar = /^\d{4}-\d{2}-\d{2}$/.test(raw);
  const parsed = new Date(calendar ? `${raw}T12:00:00Z` : raw);
  if (!Number.isFinite(parsed.getTime()) || (calendar && parsed.toISOString().slice(0, 10) !== raw))
    return "";
  return new Intl.DateTimeFormat(language === "fr" ? "fr-FR" : "en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(calendar ? { timeZone: "UTC" } : { hour: "2-digit", minute: "2-digit" }),
  }).format(parsed);
}
/** Same eligibility and settled-money rules as the mobile bill receipt. Never use a quote. */
export function buildBillReceipt(
  transaction: unknown,
  expectedId: number,
  language: "en" | "fr",
  context: Json = {},
): BillReceipt | undefined {
  const tx = object(transaction),
    receipt = object(tx.receipt),
    payload = object(receipt.payload);
  if (
    !id(expectedId) ||
    id(tx.id ?? tx.transactionId) !== expectedId ||
    tx.status !== "COMPLETED" ||
    receipt.status !== "COMPLETED" ||
    receipt.canGenerateDocument !== true
  )
    return;
  const t = (en: string, fr: string) => (language === "fr" ? fr : en);
  const reference =
    text(tx.reference) ||
    text(tx.internalReference) ||
    text(payload.internalReference) ||
    String(expectedId);
  const product =
    text(context.product) ||
    text(payload.billProductName) ||
    text(payload.billProductCode) ||
    t("Bill payment", "Paiement de facture");
  const rows: BillReceipt["rows"] = [];
  const add = (label: string, value: unknown, token = false) => {
    if (text(value)) rows.push({ label, value: text(value), ...(token ? { token: true } : {}) });
  };
  add(t("Product", "Produit"), product);
  add(t("Reference", "Référence"), reference);
  add(t("Date", "Date"), date(tx.createdAt || receipt.createdAt, language));
  const subscription = object(payload.newSubscription);
  add(
    t("Customer account", "Compte du client"),
    subscription.subscriberId || payload.accountNumber || tx.accountNumber || context.accountNumber,
  );
  add(t("Package", "Forfait"), subscription.offerName || payload.offerName);
  add(t("Option", "Option"), subscription.optionName || payload.optionName);
  add(
    t("Subscription starts", "Début de l’abonnement"),
    date(payload.subscriptionStartDate || subscription.subscriptionStartDate, language),
  );
  add(
    t("Subscription expires", "Expiration de l’abonnement"),
    date(
      payload.nextExpirationDate ||
        subscription.nextExpirationDate ||
        subscription.endOfSubscription ||
        subscription.expiresAt,
      language,
    ),
  );
  add(
    t("Supplier reference", "Référence du fournisseur"),
    payload.operatorReference || payload.providerReference || tx.providerReference,
  );
  const energy =
    typeof (payload.kwh ?? payload.kWh ?? payload.KWH) === "string"
      ? String(payload.kwh ?? payload.kWh ?? payload.KWH).replace(/\s*kwh$/i, "")
      : (payload.kwh ?? payload.kWh ?? payload.KWH);
  if (decimal(energy) != null)
    add(
      t("Electricity delivered", "Électricité reçue"),
      `${new Intl.NumberFormat(language, { maximumFractionDigits: 8 }).format(Number(energy))} kWh`,
    );
  for (const key of ["tokens", "jetons", "jeton", "token"]) {
    const raw = payload[key];
    const tokens = (Array.isArray(raw) ? raw : [raw]).flatMap((value) =>
      text(value)
        ? [text(value)]
        : typeof value === "number" && Number.isSafeInteger(value) && value >= 0
          ? [String(value)]
          : [],
    );
    if (!tokens.length) continue;
    tokens.forEach((value, index) =>
      add(
        tokens.length > 1 ? `${t("Token", "Jeton")} ${index + 1}` : t("Token", "Jeton"),
        /^\d{20}$/.test(value) ? value.match(/.{4}/g)!.join(" ") : value,
        true,
      ),
    );
    break;
  }
  const invoice = object(payload.invoicePayments);
  for (const [label, value] of [
    [t("Customer reference", "Référence client"), invoice.customerReference],
    [t("Customer name", "Nom du client"), invoice.customerName],
    [t("Province", "Province"), invoice.provinceName || invoice.province],
    [t("Agency", "Agence"), invoice.agency],
    [t("Water supplier reference", "Référence du fournisseur d’eau"), invoice.providerReference],
  ])
    add(String(label), value);
  for (const item of Array.isArray(invoice.paidInvoices) ? invoice.paidInvoices : []) {
    const paid = object(item);
    add(t("Invoice", "Facture"), paid.invoiceNumber || paid.invoiceId);
    add(t("Invoice date", "Date de facture"), date(paid.invoiceDate, language));
    add(
      t("Invoice total", "Total de la facture"),
      money(paid.invoiceAmount, paid.invoiceCurrency, language),
    );
    add(
      t("Previously paid", "Déjà payé"),
      money(paid.previouslyPaidAmount, paid.invoiceCurrency, language),
    );
    add(
      t("Invoice payment", "Paiement de la facture"),
      money(paid.amount, paid.currency || invoice.currency, language),
    );
  }
  add(
    t("Remaining debt", "Dette restante"),
    money(invoice.remainingDebt, invoice.remainingDebtCurrency, language),
  );
  add(t("Payment method", "Moyen de paiement"), payload.paymentMethodName || tx.paymentMethodName);
  const payloadCurrency =
    currency(payload.currency) ||
    (payload.currency == null || payload.currency === "" ? currency(tx.currency) : "");
  const usePayload = !!payloadCurrency && decimal(payload.grossAmount) != null;
  const code = usePayload ? payloadCurrency : currency(tx.currency);
  const gross = decimal(usePayload ? payload.grossAmount : tx.grossAmount);
  const service = usePayload ? decimal(payload.amount) : undefined;
  const fees = decimal(usePayload ? payload.allFees : tx.allFees);
  const digits = code ? precision(code) : 2;
  const reconciles =
    service != null &&
    fees != null &&
    gross != null &&
    minor(service, digits) + minor(fees, digits) === minor(gross, digits);
  if (reconciles) add(t("Service amount", "Montant du service"), money(service, code, language));
  if (
    fees != null &&
    gross != null &&
    minor(fees, digits) <= minor(gross, digits) &&
    (service == null || reconciles)
  )
    add(t("Fees", "Frais"), money(fees, code, language));
  return {
    language,
    reference,
    product,
    rows,
    total: money(gross, code, language) || undefined,
    fileName: `fondeka-receipt-${reference.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 100)}-${language}.pdf`,
  };
}
export function billReceiptHtml(receipt: BillReceipt) {
  const t = (en: string, fr: string) => (receipt.language === "fr" ? fr : en);
  return `<!doctype html><html lang="${receipt.language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;padding:24px;font:15px/1.6 system-ui;color:#172431;background:white;border-top:6px solid #4b6e54}header{display:flex;justify-content:space-between;align-items:center;gap:20px;flex-wrap:wrap}h1{font-size:26px;margin:0}h2{font-size:18px}.summary{background:#f2f7f4;padding:20px;margin:24px 0;border-radius:12px}.summary strong{font-size:28px;display:block;overflow-wrap:anywhere}dl{margin:0}.row{display:grid;grid-template-columns:38% 1fr;gap:16px;padding:12px 0;border-bottom:1px solid #dce6df}dt{color:#637269}dd{margin:0;overflow-wrap:anywhere;white-space:pre-wrap}.token{font-family:monospace;font-size:17px;font-weight:bold}footer{margin-top:24px;color:#637269;font-size:12px}@media print{body{padding:32px}.row{break-inside:avoid}}</style></head><body><header><h1>Fondeka</h1><h2>${escapeHtml(t("Payment receipt", "Reçu de paiement"))}</h2></header><section class="summary">${escapeHtml(t("Confirmed", "Confirmé"))}${receipt.total ? `<strong>${escapeHtml(receipt.total)}</strong>` : ""}</section><dl>${receipt.rows.map((row) => `<div class="row"><dt>${escapeHtml(row.label)}</dt><dd${row.token ? ' class="token"' : ""}>${escapeHtml(row.value)}</dd></div>`).join("")}</dl><footer>${escapeHtml(t("Paid through Fondeka", "Payé via Fondeka"))}</footer></body></html>`;
}
