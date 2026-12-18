export const resellerPath = "/customer-api/resellers";
export type Json = Record<string, unknown>;
export const object = (value: unknown): Json =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Json) : {};
export const rows = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);
export const currency = (value: unknown) =>
  typeof value === "string" && /^[A-Z]{3}$/.test(value.trim().toUpperCase())
    ? value.trim().toUpperCase()
    : "";
export function cents(value: unknown): number | undefined {
  const text = String(value ?? "")
    .trim()
    .replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return;
  const [whole, fraction = ""] = text.split(".");
  const result = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(result) ? result : undefined;
}
export function generation(value: unknown) {
  if (value == null) return 0;
  if (!(typeof value === "number" || (typeof value === "string" && /^\d+$/.test(value)))) return;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : undefined;
}
export type ResellerAccount = {
  id: number;
  countryCode?: string;
  reseller?: boolean;
  showResellerBusinessTool?: boolean;
  enableRegulatorMode?: boolean;
  fiatWallets?: {
    id?: number | null;
    currency: string;
    balance?: number;
    walletEnabled?: boolean;
  }[];
};
export type Opportunity = {
  billProductId: number;
  billProductCode: string;
  displayName?: string;
  eligible?: boolean;
  ownPurchaseEligible?: boolean;
  inviteePurchaseEligible?: boolean;
  basis: "NET_AMOUNT" | "REVENUE";
  percentage: number;
  maxPoints?: number | null;
  clientSimulationSupported?: boolean;
  pointsScale?: number;
  roundingMode?: string;
};
export type PointBalance = {
  currency: string;
  available: number;
  held: number;
  deficit: number;
  lifetimeEarned: number;
  redeemed: number;
  reversed: number;
};
export type ResellerSummary = {
  accountId: number;
  reseller: boolean;
  earningEnabled: boolean;
  pointsByCurrency: PointBalance[];
  billProducts: Opportunity[];
};
export type Onboarding = {
  accountId: number;
  reseller: boolean;
  programEnabled: boolean;
  canEnroll: boolean;
  enrollmentGeneration?: number;
  requirements: {
    version: number;
    selfServiceEnabled: boolean;
    prefundingAmount: number;
    prefundingCurrency: string;
  };
  walletBalance: number;
  remainingPrefunding: number;
  blockingReasons: string[];
  billProducts: Opportunity[];
  stockFundingInfo?: { en?: Record<string, string>; fr?: Record<string, string> };
};
export const resellerVisible = (account?: ResellerAccount) =>
  account?.showResellerBusinessTool === true && account.enableRegulatorMode !== true;
export function parseOnboarding(value: unknown, accountId: number): Onboarding {
  const a = object(value),
    r = object(a.requirements);
  if (
    a.accountId !== accountId ||
    typeof a.reseller !== "boolean" ||
    typeof a.programEnabled !== "boolean" ||
    typeof a.canEnroll !== "boolean" ||
    !Array.isArray(a.blockingReasons) ||
    !a.blockingReasons.every((v) => typeof v === "string") ||
    !Number.isSafeInteger(r.version) ||
    Number(r.version) < 0 ||
    typeof r.selfServiceEnabled !== "boolean" ||
    generation(a.enrollmentGeneration) === undefined ||
    cents(r.prefundingAmount) === undefined ||
    !currency(r.prefundingCurrency)
  )
    throw new Error("Reseller requirements could not be verified. Refresh before continuing.");
  return a as Onboarding;
}
export function parseSummary(value: unknown, accountId: number): ResellerSummary {
  const a = object(value);
  if (
    a.accountId !== accountId ||
    typeof a.reseller !== "boolean" ||
    typeof a.earningEnabled !== "boolean" ||
    !Array.isArray(a.pointsByCurrency) ||
    !Array.isArray(a.billProducts)
  )
    throw new Error("Reseller account could not be verified.");
  return a as ResellerSummary;
}
export const canEnroll = (a?: Onboarding) =>
  !!a &&
  a.reseller === false &&
  a.canEnroll === true &&
  a.programEnabled === true &&
  a.requirements.selfServiceEnabled === true &&
  cents(a.requirements.prefundingAmount) === 0 &&
  generation(a.enrollmentGeneration) !== undefined &&
  a.blockingReasons.length === 0;
export const canFund = (a?: Onboarding) =>
  !!a &&
  a.reseller === false &&
  a.canEnroll !== true &&
  a.programEnabled === true &&
  a.requirements.selfServiceEnabled === true &&
  (cents(a.requirements.prefundingAmount) ?? 0) > 0 &&
  !!currency(a.requirements.prefundingCurrency) &&
  generation(a.enrollmentGeneration) !== undefined &&
  a.blockingReasons.length > 0 &&
  a.blockingReasons.every((reason) => reason === "PREFUNDING_REQUIRED");
export const suspended = (a?: Onboarding) => !!a?.blockingReasons.includes("SUSPENDED");
export function products(summary?: ResellerSummary, onboarding?: Onboarding) {
  const enrolled = (onboarding?.reseller ?? summary?.reseller) === true;
  const seen = new Set<number>();
  return rows<Opportunity>(enrolled ? summary?.billProducts : onboarding?.billProducts)
    .filter((p) => {
      if (
        !Number.isSafeInteger(p.billProductId) ||
        p.billProductId < 1 ||
        seen.has(p.billProductId) ||
        !(Number(p.percentage) > 0) ||
        !["NET_AMOUNT", "REVENUE"].includes(p.basis) ||
        (enrolled
          ? p.eligible !== true
          : p.ownPurchaseEligible !== true && p.inviteePurchaseEligible !== true)
      )
        return false;
      seen.add(p.billProductId);
      return true;
    })
    .map((p) => ({
      ...p,
      displayName:
        p.displayName ||
        onboarding?.billProducts.find((x) => x.billProductId === p.billProductId)?.displayName ||
        p.billProductCode,
    }));
}
export function historyPage(value: unknown, page: number) {
  const a = object(value),
    content = Array.isArray(value) ? value : a.content;
  if (!Array.isArray(content) || content.some((item) => !Number.isSafeInteger(object(item).id)))
    throw new Error("Commission history is unavailable.");
  return {
    items: content as Json[],
    page,
    hasMore:
      typeof a.last === "boolean"
        ? !a.last
        : typeof a.totalPages === "number"
          ? page + 1 < a.totalPages
          : content.length === 20,
  };
}
export function scopedMarket(path: string, countryCode: string) {
  if (!/^[A-Z]{2}$/.test(countryCode)) throw new Error("Choose a country.");
  return `${path}?countryCode=${countryCode}`;
}
export function fundingResolved(value: unknown) {
  const a = object(value);
  return (
    (a.enrollmentStatus === "ACTIVATED" && a.paymentStatus === "COMPLETED") ||
    (a.enrollmentStatus === "NOT_ACTIVATED" &&
      ["COMPLETED", "FAILED", "CANCELED", "REFUNDED"].includes(String(a.paymentStatus)))
  );
}
export const terminalStatus = (value: unknown) =>
  ["COMPLETED", "FAILED", "CANCELED", "CANCELLED", "REFUNDED", "EXPIRED"].includes(String(value));
export type BillProduct = {
  id: number;
  code: string;
  displayName: string;
  type?: string;
  category?: string;
  serviceType?: string;
  available: boolean;
  isActive?: boolean;
  giftCard?: boolean;
  provinceSelectionAllowed?: boolean;
  tvSubscriptionFlow?: "MANUAL_SELECTION" | "SUBSCRIPTION_LOOKUP";
};
export type BillOffer = {
  id: number;
  code: string;
  name?: string;
  displayName?: string;
  price: number;
  currency: string;
  priceDisplayAmount?: number;
  priceDisplayCurrency?: string;
  providerAmountId?: number;
  requiresInvoice?: boolean;
  useLocalAmount?: boolean;
  giftCardProduct?: Json;
};
export function billAction(product: BillProduct) {
  if (product.giftCard) return "BUY_GIFT_CARD";
  const type = product.type || product.category || product.serviceType;
  if (["ELECTRICITY", "ELECTRICITY_BILL"].includes(type || "")) return "PAY_ELECTRICITY_BILL";
  if (["WATER", "WATER_BILL"].includes(type || "")) return "PAY_WATER_BILL";
  if (["TV", "TELEVISION", "TV_SUBSCRIPTION"].includes(type || "")) return "PAY_TV_SUBSCRIPTION";
  if (["INTERNET", "INTERNET_BILL"].includes(type || "")) return "PAY_INTERNET_BILL";
  throw new Error("The payment contract for this product is unavailable. Please contact support.");
}
