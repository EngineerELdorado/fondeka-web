"use client";
import { useContext, useEffect, useRef, useState } from "react";
import { ArrowRight, Search, ShieldCheck } from "lucide-react";
import { resellerError } from "@/lib/reseller-copy";
import { useI18n } from "@/lib/i18n";
import {
  buildSelection,
  normalizeMethods,
  parseQuote,
  type PaymentSelection,
} from "@/lib/business-tools";
import {
  billAction,
  cents,
  currency,
  object,
  parseSummary,
  resellerPath,
  rows,
  scopedMarket,
  type BillOffer,
  type BillProduct,
  type Json,
  type Opportunity,
  type ResellerAccount,
} from "@/lib/reseller";
import { resellerQuotePath, requireFreshQuote, type ResellerQuote } from "@/lib/reseller-payments";
import { type ResellerOperation } from "@/lib/reseller-operation";
import { money } from "@/lib/format";
import { ResellerServicesContext, useOperationState, useResellerRead } from "./reseller-context";
import { ErrorState, Loading } from "./ui";

const offerMoney = (offer: BillOffer, code: string) =>
  offer.priceDisplayCurrency === code && Number.isFinite(offer.priceDisplayAmount)
    ? offer.priceDisplayAmount!
    : offer.currency === code && Number.isFinite(offer.price)
      ? offer.price
      : undefined;
export function ResellerSale({
  country,
  account,
  opportunities,
  client,
  blocked = false,
}: {
  country: string;
  account: ResellerAccount;
  opportunities: Opportunity[];
  client: ResellerOperation;
  blocked?: boolean;
}) {
  const { t, language } = useI18n();
  const catalogue = useResellerRead<BillProduct[]>(
    `/customer-api/bill-products?countryCode=${country}`,
  );
  const [selected, setSelected] = useState("");
  const [choosingProduct, setChoosingProduct] = useState(true);
  const [stage, setStage] = useState(0);
  const state = useOperationState(client);
  const products = rows<BillProduct>(catalogue.data).filter(
    (p) =>
      p.available && p.isActive !== false && opportunities.some((o) => o.billProductId === p.id),
  );
  const product = products.find((p) => String(p.id) === selected);
  if (state.record) return null;
  if (catalogue.error)
    return (
      <ErrorState
        message={resellerError(catalogue.error, language)}
        retry={() => void catalogue.refetch()}
      />
    );
  if (catalogue.loading) return <Loading rows={3} />;
  return (
    <section className="panel reseller-form">
      <ol className="reseller-steps" aria-label={t("Sale steps", "Étapes de la vente")}>
        <li className={stage === 0 ? "active" : ""} aria-current={stage === 0 ? "step" : undefined}>
          1 · {t("Product", "Produit")}
        </li>
        <li className={stage === 1 ? "active" : ""} aria-current={stage === 1 ? "step" : undefined}>
          2 · {t("Customer", "Client")}
        </li>
        <li className={stage === 2 ? "active" : ""} aria-current={stage === 2 ? "step" : undefined}>
          3 · {t("Review and pay", "Vérifier et payer")}
        </li>
      </ol>
      <h2>
        {choosingProduct
          ? t("Choose a product", "Choisissez un produit")
          : stage === 2
            ? t("Review with your customer", "Vérifiez avec votre client")
            : product?.displayName || t("Customer details", "Informations du client")}
      </h2>
      {choosingProduct && (
        <>
          <label>
            {t("Product", "Produit")}
            <select
              value={selected}
              disabled={blocked || state.busy || !!state.record}
              onChange={(e) => setSelected(e.target.value)}
            >
              <option value="">{t("Choose a product", "Choisissez un produit")}</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.displayName || p.code}
                </option>
              ))}
            </select>
          </label>
          {!products.length && (
            <p>
              {t(
                "No eligible products can be sold in this country.",
                "Aucun produit éligible ne peut être vendu dans ce pays.",
              )}
            </p>
          )}
          <div className="reseller-actions">
            <button
              className="button primary"
              disabled={!product || blocked || state.busy || !!state.record}
              onClick={() => {
                setChoosingProduct(false);
                setStage(1);
              }}
            >
              {t("Continue", "Continuer")}
              <ArrowRight size={16} />
            </button>
          </div>
        </>
      )}
      {product && !choosingProduct && (
        <BillSale
          key={product.id}
          product={product}
          country={country}
          account={account}
          client={client}
          blocked={blocked}
          onStage={setStage}
          onBack={() => {
            setChoosingProduct(true);
            setStage(0);
          }}
        />
      )}
    </section>
  );
}
function BillSale({
  product,
  country,
  account,
  client,
  blocked,
  onStage,
  onBack,
}: {
  product: BillProduct;
  country: string;
  account: ResellerAccount;
  client: ResellerOperation;
  blocked: boolean;
  onStage: (stage: number) => void;
  onBack: () => void;
}) {
  const { t, language } = useI18n();
  const services = useContext(ResellerServicesContext);
  const state = useOperationState(client);
  const wallets = (account.fiatWallets || []).filter(
    (w) => w.walletEnabled !== false && currency(w.currency),
  );
  const walletKey = (wallet: { id?: number | null; currency: string }) =>
    wallet.id == null ? `legacy:${wallet.currency}` : `wallet:${wallet.id}`;
  const [walletId, setWallet] = useState("");
  const wallet = wallets.find((w) => walletKey(w) === walletId) || wallets[0];
  const code = wallet?.currency || "";
  const [number, setNumber] = useState("");
  const [province, setProvince] = useState("");
  const [lookup, setLookup] = useState<{ key: string; details: Json }>();
  const [offerId, setOffer] = useState("");
  const [optionId, setOption] = useState("");
  const [subscription, setSubscription] = useState("");
  const [tvMode, setTvMode] = useState("renew");
  const [invoiceId, setInvoice] = useState("");
  const [liquidId, setLiquid] = useState("");
  const [amount, setAmount] = useState("");
  const [email, setEmail] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [quote, setQuote] = useState<{ key: string; value: ResellerQuote; at: number }>();
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const lookupKey = JSON.stringify([product.id, number.trim(), province, code]);
  const currentKey = useRef(lookupKey);
  currentKey.current = lookupKey;
  const details = lookup?.key === lookupKey ? lookup.details : undefined;
  const metadata = object(details?.metadata);
  const provinces = useResellerRead<Json[]>(
    product.provinceSelectionAllowed
      ? `/customer-api/bill-payments/bill-products/${product.id}/provinces`
      : null,
  );
  const tv = ["TV", "TELEVISION"].includes(product.type || product.category || "");
  const manual = (details?.tvSubscriptionFlow || product.tvSubscriptionFlow) === "MANUAL_SELECTION";
  const offers = useResellerRead<BillOffer[]>(
    code && (details || product.giftCard)
      ? `/customer-api/bill-products/${product.id}/offers?displayCurrency=${code}`
      : null,
  );
  const offer = rows<BillOffer>(offers.data).find((o) => String(o.id) === offerId);
  const options = useResellerRead<BillOffer[]>(
    tv && offer
      ? `/customer-api/bill-products/offers/${offer.id}/options?displayCurrency=${code}`
      : null,
  );
  const option = rows<BillOffer>(options.data).find((o) => String(o.id) === optionId);
  const subscriptions = rows<Json>(details?.subscriptions);
  const currentSubscription = subscriptions.find((s) => s.subscriptionNumber === subscription);
  const renewal =
    tvMode === "renew"
      ? subscriptions.find((s) => s.subscriptionNumber === subscription && s.canBeRenewed === true)
      : undefined;
  const liquidAccounts = rows<Json>(details?.liquidAccounts);
  const liquid = liquidAccounts.find((_, index) => String(index) === liquidId);
  const invoices = rows<Json>(metadata.invoices).filter(
    (i) => i.payable === true && typeof i.invoiceId === "string" && Number(i.paymentBalance) > 0,
  );
  const invoice = invoices.find((i) => i.invoiceId === invoiceId);
  const providerFields = rows<Json>(metadata.requiredFields)
    .map<Json & { key: string }>((field) => ({
      ...field,
      key: String(field.key || field.name || field.field || ""),
    }))
    .filter((field) => field.key);
  let action = "",
    contractError = "";
  try {
    action = billAction(product);
  } catch (e) {
    contractError = e instanceof Error ? e.message : "";
  }
  const methods = useResellerRead<unknown>(
    action && code
      ? `/customer-api/payment_methods?type=COLLECTION&action=${action}&currency=${code}&billProductId=${product.id}&countryCode=${country}`
      : null,
  );
  let method: ReturnType<typeof normalizeMethods>["paymentMethods"][number] | undefined;
  try {
    if (methods.data)
      method = normalizeMethods(methods.data).paymentMethods.find(
        (m) =>
          m.type === "BALANCE" &&
          m.walletEnabled !== false &&
          m.currency === code &&
          (!m.fiatWalletId || m.fiatWalletId === wallet?.id),
      );
  } catch (e) {
    contractError = e instanceof Error ? e.message : "";
  }
  let selection: PaymentSelection | undefined;
  try {
    if (method)
      selection = { ...buildSelection(method, code, ""), fiatWalletId: wallet?.id ?? undefined };
  } catch {
    /* No payable wallet. */
  }
  const gift = object(offer?.giftCardProduct);
  const recipientAmount = (cents(amount) ?? 0) / 100;
  const giftMap = object(gift.fixedRecipientToSenderDenominationsMap);
  const giftSenderRaw = Number(
    giftMap[String(recipientAmount)] ??
      (gift.recipientCurrencyCode === gift.senderCurrencyCode
        ? recipientAmount
        : gift.recipientCurrencyToSenderCurrencyExchangeRate
          ? recipientAmount * Number(gift.recipientCurrencyToSenderCurrencyExchangeRate)
          : NaN),
  );
  const giftSender = Number.isFinite(giftSenderRaw) ? Number(giftSenderRaw.toFixed(2)) : NaN;
  const fixed = offer && !product.giftCard ? offerMoney(offer, code) : undefined;
  const optionAmount = option ? offerMoney(option, code) : undefined;
  const renewalAmount = renewal
    ? Number(
        renewal.priceDisplayCurrency === code
          ? renewal.priceDisplayAmount
          : renewal.currency === code
            ? renewal.price
            : NaN,
      )
    : undefined;
  const principal = product.giftCard
    ? giftSender
    : tv && renewal
      ? renewalAmount
      : fixed != null
        ? Number((fixed + (optionAmount ?? 0)).toFixed(2))
        : (cents(amount) ?? 0) / 100;
  const inputCode = product.giftCard
    ? currency(gift.senderCurrencyCode)
    : invoice
      ? currency(invoice.paymentCurrency)
      : currency(
          metadata.amountCurrencyCode || metadata.currency || metadata.localTransactionCurrencyCode,
        ) || code;
  const queryExtra: Json = {
    billProductId: product.id,
    accountNumber: number.trim(),
    ...(province ? { provinceId: Number(province) } : {}),
    ...(invoiceId ? { invoiceId } : {}),
    ...(tv
      ? {
          operationType: manual ? "TV_SUBSCRIBE" : renewal ? "TV_RENEW" : "TV_CHANGE",
          subscriberId: number.trim(),
          offerCode: offer?.code,
          optionCode: option?.code,
          subscriptionNumber: renewal?.subscriptionNumber || subscription || undefined,
        }
      : {}),
  };
  const fieldsReady = providerFields.every(
    (field) => field.required === false || fields[field.key]?.trim(),
  );
  const needsInvoice = metadata.requiresInvoice === true || offer?.requiresInvoice === true;
  const min = Number(metadata.minAmount),
    max = Number(metadata.maxAmount);
  const inLimits =
    principal != null &&
    Number.isFinite(principal) &&
    principal > 0 &&
    (!Number.isFinite(min) || principal >= min) &&
    (!Number.isFinite(max) || max <= 0 || principal <= max);
  const fixedGift = rows<number>(gift.fixedRecipientDenominations);
  const giftValid =
    !product.giftCard ||
    (Number.isSafeInteger(gift.productId) &&
      recipientAmount > 0 &&
      (fixedGift.length
        ? fixedGift.includes(recipientAmount)
        : recipientAmount >= Number(gift.minRecipientDenomination) &&
          recipientAmount <= Number(gift.maxRecipientDenomination)) &&
      (!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)));
  const customerReady =
    product.giftCard ||
    (!!details && !!number.trim() && (!product.provinceSelectionAllowed || !!province));
  const ready =
    !!selection &&
    customerReady &&
    inLimits &&
    fieldsReady &&
    giftValid &&
    (!needsInvoice || !!invoice) &&
    (!liquidAccounts.length || !!liquid) &&
    (!tv ||
      (manual
        ? offer && option && fixed != null && optionAmount != null
        : currentSubscription &&
          (tvMode === "renew"
            ? renewal
            : offer && option && fixed != null && optionAmount != null)));
  const key = JSON.stringify([
    tvMode,
    lookupKey,
    offerId,
    optionId,
    subscription,
    invoiceId,
    liquidId,
    amount,
    email,
    fields,
    selection,
  ]);
  const reviewed = quote?.key === key ? quote : undefined;
  const activeStage = reviewed ? 2 : 1;
  useEffect(() => onStage(activeStage), [activeStage, onStage]);
  const locked = blocked || busy || state.busy || !!state.record;
  const lookupUrl = () =>
    `/customer-api/bill-payments/bill-products/${product.id}/accounts/${encodeURIComponent(number.trim())}?${new URLSearchParams({ displayCurrency: code, ...(province ? { provinceId: province } : {}) })}`;
  async function getQuote() {
    if (!selection || !ready || principal == null)
      throw new Error(
        t(
          "Complete the customer and product details first.",
          "Complétez d’abord les informations du client et du produit.",
        ),
      );
    const raw = object(
      await services.request(
        resellerQuotePath(action, principal, inputCode, selection, queryExtra),
      ),
    );
    parseQuote(raw, ["EXCLUSIVE", "INCLUSIVE"]);
    if (
      raw.totalToPayCurrency !== code ||
      Number(raw.totalToPay) > Number(method?.balance ?? wallet?.balance ?? -1)
    )
      throw new Error(
        t(
          "Your wallet cannot cover this purchase and its fees.",
          "Votre portefeuille ne peut pas couvrir cet achat et ses frais.",
        ),
      );
    return raw as unknown as ResellerQuote;
  }
  return (
    <div className="reseller-sale-fields">
      {!reviewed && (
        <>
          <label>
            {t("Pay from wallet", "Payer depuis le portefeuille")}
            <select
              value={wallet ? walletKey(wallet) : ""}
              disabled={locked}
              onChange={(e) => {
                setWallet(e.target.value);
                setLookup(undefined);
                setQuote(undefined);
              }}
            >
              <option value="" disabled>
                {t("Choose a wallet", "Choisissez un portefeuille")}
              </option>
              {wallets.map((w) => (
                <option key={walletKey(w)} value={walletKey(w)}>
                  {w.currency} · {w.balance == null ? "—" : money(w.balance, w.currency)}
                </option>
              ))}
            </select>
          </label>
          {!product.giftCard && (
            <>
              {product.provinceSelectionAllowed && (
                <label>
                  {t("Province", "Province")}
                  <select
                    value={province}
                    disabled={locked || provinces.loading}
                    onChange={(e) => {
                      setProvince(e.target.value);
                      setLookup(undefined);
                    }}
                  >
                    <option value="">{t("Choose a province", "Choisissez une province")}</option>
                    {provinces.data?.map((p) => (
                      <option key={String(p.id)} value={String(p.id)}>
                        {String(p.name)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="reseller-account-search">
                <label>
                  {t(
                    "Customer account or meter number",
                    "Numéro de compte ou de compteur du client",
                  )}
                  <input
                    value={number}
                    maxLength={128}
                    autoComplete="off"
                    disabled={locked}
                    onChange={(e) => {
                      setNumber(e.target.value);
                      setLookup(undefined);
                    }}
                  />
                </label>
                <button
                  className="button secondary"
                  disabled={
                    !number.trim() ||
                    !wallet ||
                    locked ||
                    (product.provinceSelectionAllowed && !province)
                  }
                  onClick={async () => {
                    const captured = lookupKey;
                    setBusy(true);
                    setError("");
                    try {
                      const result = object(await services.request(lookupUrl()));
                      if (alive.current && currentKey.current === captured) {
                        setLookup({ key: captured, details: result });
                        setInvoice("");
                        setFields({});
                        setOffer("");
                        setOption("");
                        setSubscription("");
                        setLiquid("");
                        setQuote(undefined);
                      }
                    } catch (e) {
                      if (alive.current) setError(e instanceof Error ? e.message : "");
                    } finally {
                      if (alive.current) setBusy(false);
                    }
                  }}
                >
                  <Search size={16} />
                  {t("Look up account", "Rechercher le compte")}
                </button>
              </div>
              {details && (
                <div className="info-box">
                  <h3>{String(details.name || details.accountNumber || number)}</h3>
                  {details.address != null && <p>{String(details.address)}</p>}
                  {metadata.meterVerified === false && (
                    <p>
                      <strong>{t("Meter not verified", "Compteur non vérifié")}</strong> ·{" "}
                      {t(
                        "Confirm the city and meter number with your customer.",
                        "Confirmez la ville et le numéro de compteur avec votre client.",
                      )}
                    </p>
                  )}
                  {metadata.network != null && (
                    <p>
                      {t("Network", "Réseau")}: {String(metadata.network)}
                    </p>
                  )}
                  {metadata.notice != null && <p>{String(metadata.notice)}</p>}
                  {subscriptions.map((s, i) => (
                    <p key={i}>
                      {String(s.mainOffer || "")}{" "}
                      {s.endOfSubscription ? `· ${String(s.endOfSubscription)}` : ""}
                    </p>
                  ))}
                </div>
              )}
            </>
          )}
          {liquidAccounts.length > 0 && (
            <label>
              {t("Customer service", "Service du client")}
              <select
                value={liquidId}
                disabled={locked}
                onChange={(e) => setLiquid(e.target.value)}
              >
                <option value="">{t("Choose a service", "Choisissez un service")}</option>
                {liquidAccounts.map((a, i) => (
                  <option value={i} key={i}>
                    {String(a.name || a.accountNumber || a.serviceId || i + 1)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {tv && !manual && details && (
            <label>
              {t("Subscription action", "Action sur l’abonnement")}
              <select
                value={tvMode}
                disabled={locked}
                onChange={(e) => {
                  setTvMode(e.target.value);
                  setSubscription("");
                  setOffer("");
                  setOption("");
                }}
              >
                <option value="renew">
                  {t("Renew current package", "Renouveler le forfait actuel")}
                </option>
                <option value="change">{t("Change package", "Changer de forfait")}</option>
              </select>
            </label>
          )}
          {tv && !manual && details && !subscriptions.length && (
            <p className="info-box">
              {t(
                "No current subscription was returned for this account. Check the subscriber number or contact support.",
                "Aucun abonnement actuel n’a été retourné pour ce compte. Vérifiez le numéro d’abonné ou contactez l’assistance.",
              )}
            </p>
          )}
          {tv && !manual && subscriptions.length > 0 && (
            <label>
              {t("Current subscription", "Abonnement actuel")}
              <select
                value={subscription}
                disabled={locked}
                onChange={(e) => {
                  setSubscription(e.target.value);
                  setOffer("");
                  setOption("");
                }}
              >
                <option value="">{t("Choose a subscription", "Choisissez un abonnement")}</option>
                {subscriptions
                  .filter((s) => s.subscriptionNumber && (tvMode === "change" || s.canBeRenewed))
                  .map((s) => (
                    <option key={String(s.subscriptionNumber)} value={String(s.subscriptionNumber)}>
                      {String(s.mainOffer || s.subscriptionNumber)}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {!renewal && rows<BillOffer>(offers.data).length > 0 && (
            <label>
              {tv
                ? t("Package", "Forfait")
                : t("Offer or denomination", "Offre ou montant prédéfini")}
              <select
                value={offerId}
                disabled={locked}
                onChange={(e) => {
                  setOffer(e.target.value);
                  setOption("");
                  setAmount("");
                }}
              >
                <option value="">{t("Choose an offer", "Choisissez une offre")}</option>
                {offers.data?.map((o) => (
                  <option value={o.id} key={o.id}>
                    {o.displayName || o.name || o.code}
                    {offerMoney(o, code) != null ? ` · ${money(offerMoney(o, code)!, code)}` : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          {tv && offer && (
            <label>
              {t("Option", "Option")}
              <select
                value={optionId}
                disabled={locked || options.loading}
                onChange={(e) => setOption(e.target.value)}
              >
                <option value="">
                  {t(
                    "Choose an option, including no extra option",
                    "Choisissez une option, y compris sans supplément",
                  )}
                </option>
                {options.data?.map((o) => (
                  <option value={o.id} key={o.id}>
                    {o.displayName || o.name || o.code}
                    {offerMoney(o, code) != null ? ` · ${money(offerMoney(o, code)!, code)}` : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(metadata.invoiceSelectionAllowed === true || needsInvoice) && (
            <label>
              {t("Invoice", "Facture")}
              <select
                value={invoiceId}
                disabled={locked}
                onChange={(e) => {
                  setInvoice(e.target.value);
                  const invoice = invoices.find((i) => i.invoiceId === e.target.value);
                  if (invoice) setAmount(String(invoice.paymentBalance));
                }}
              >
                <option value="">
                  {needsInvoice
                    ? t("Choose an invoice", "Choisissez une facture")
                    : t("Pay the account", "Payer le compte")}
                </option>
                {invoices.map((i) => (
                  <option key={String(i.invoiceId)} value={String(i.invoiceId)}>
                    {String(i.invoiceNumber || i.invoiceId)} ·{" "}
                    {money(Number(i.paymentBalance), String(i.paymentCurrency))}
                  </option>
                ))}
              </select>
            </label>
          )}
          {providerFields.map((field) => (
            <label key={field.key}>
              {String(field.label || field.displayName || field.title || field.key)}
              {field.required === false ? ` · ${t("Optional", "Facultatif")}` : ""}
              <input
                value={fields[field.key] || ""}
                disabled={locked}
                maxLength={254}
                onChange={(e) =>
                  setFields((previous) => ({ ...previous, [field.key]: e.target.value }))
                }
              />
            </label>
          ))}
          {(product.giftCard || (!!details && !tv && fixed == null)) && (
            <label>
              {product.giftCard
                ? `${t("Gift card value", "Valeur de la carte cadeau")} (${String(gift.recipientCurrencyCode || "")})`
                : `${t("Bill amount", "Montant de la facture")} (${inputCode})`}
              {product.giftCard && fixedGift.length ? (
                <select
                  value={amount}
                  disabled={locked}
                  onChange={(e) => setAmount(e.target.value)}
                >
                  <option value="">{t("Choose an amount", "Choisissez un montant")}</option>
                  {fixedGift.map((a) => (
                    <option value={a} key={a}>
                      {a}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  inputMode="decimal"
                  value={amount}
                  disabled={locked}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                />
              )}
            </label>
          )}
          {product.giftCard && (
            <label>
              {t("Recipient email (optional)", "E-mail du destinataire (facultatif)")}
              <input
                type="email"
                value={email}
                disabled={locked}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
          )}
        </>
      )}
      {(contractError ||
        methods.error ||
        offers.error ||
        options.error ||
        provinces.error ||
        error) && (
        <p className="form-error" role="alert">
          {resellerError(
            contractError ||
              methods.error ||
              offers.error ||
              options.error ||
              provinces.error ||
              error,
            language,
          )}
        </p>
      )}
      {reviewed && (
        <section className="reseller-review info-box">
          <dl className="detail-list">
            <div>
              <dt>{t("Customer", "Client")}</dt>
              <dd>{product.giftCard ? email || "—" : number}</dd>
            </div>
            <div>
              <dt>{t("Product", "Produit")}</dt>
              <dd>{product.displayName}</dd>
            </div>
            {offer && (
              <div>
                <dt>{t("Package", "Forfait")}</dt>
                <dd>{offer.displayName || offer.name || offer.code}</dd>
              </div>
            )}
            {option && (
              <div>
                <dt>{t("Option", "Option")}</dt>
                <dd>{option.displayName || option.name || option.code}</dd>
              </div>
            )}
            <div>
              <dt>{t("Pay from wallet", "Payer depuis le portefeuille")}</dt>
              <dd>{code}</dd>
            </div>
            <div>
              <dt>{t("Bill amount", "Montant de la facture")}</dt>
              <dd>{money(principal || 0, inputCode)}</dd>
            </div>
            <div>
              <dt>{t("Fees", "Frais")}</dt>
              <dd>{money(reviewed.value.fees, reviewed.value.feesCurrency)}</dd>
            </div>
            <div>
              <dt>{t("Wallet debit", "Débit du portefeuille")}</dt>
              <dd>
                <strong>
                  {money(reviewed.value.totalToPay, reviewed.value.totalToPayCurrency)}
                </strong>
              </dd>
            </div>
            {action === "PAY_ELECTRICITY_BILL" && reviewed.value.estimatedKwh != null && (
              <div>
                <dt>{t("Estimated electricity", "Électricité estimée")}</dt>
                <dd>{reviewed.value.estimatedKwh} kWh</dd>
              </div>
            )}
          </dl>
          <p>
            {t(
              "Commissions are confirmed after the purchase completes. Give the customer the receipt or token only after completion.",
              "Les commissions sont confirmées une fois l’achat terminé. Remettez le reçu ou le jeton au client uniquement après confirmation.",
            )}
          </p>
        </section>
      )}
      <div className="reseller-actions">
        <button
          className="button secondary"
          disabled={locked}
          onClick={() => (reviewed ? setQuote(undefined) : onBack())}
        >
          {t("Back", "Retour")}
        </button>
        {!reviewed && customerReady && (
          <button
            className="button primary"
            disabled={!ready || locked || !!contractError}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                const result = await getQuote();
                if (alive.current) setQuote({ key, value: result, at: Date.now() });
              } catch (e) {
                if (alive.current) setError(e instanceof Error ? e.message : "");
              } finally {
                if (alive.current) setBusy(false);
              }
            }}
          >
            {busy ? t("Checking…", "Vérification…") : t("Review sale", "Vérifier la vente")}
            <ArrowRight size={16} />
          </button>
        )}
        {reviewed && (
          <button
            className="button primary"
            disabled={!reviewed || !ready || locked}
            onClick={async () => {
              if (!reviewed || !selection || !ready) return;
              const body: Json = {
                operationType: tv
                  ? manual
                    ? "TV_SUBSCRIBE"
                    : renewal
                      ? "TV_RENEW"
                      : "TV_CHANGE"
                  : "PAY",
                paymentMethod: selection,
                activeFiatWalletId: wallet?.id ?? undefined,
              };
              if (tv)
                Object.assign(body, {
                  subscriberId: number.trim(),
                  offerCode: offer?.code,
                  optionCode: option?.code,
                  subscriptionNumber: renewal?.subscriptionNumber || subscription || undefined,
                });
              if (!manual)
                Object.assign(body, {
                  accountNumber: number.trim(),
                  amount: reviewed.value.paymentAmount || principal,
                  currency: reviewed.value.paymentCurrency || code,
                  requestedAmount: principal,
                  requestedCurrency: inputCode,
                  inputCurrencyCode: inputCode,
                  ...(province ? { provinceId: Number(province) } : {}),
                  ...(invoiceId ? { invoiceId } : {}),
                  amountId: offer?.providerAmountId,
                  useLocalAmount: offer?.useLocalAmount ?? metadata.useLocalAmount,
                  serviceId: liquid?.serviceId || details?.serviceId || metadata.serviceId,
                  customerId: liquid?.customerId || metadata.customerId,
                  providerFields: providerFields.map<Json & { key: string }>((field) => ({
                    key: field.key,
                    value: fields[field.key]?.trim() || "",
                  })),
                });
              if (product.giftCard)
                body.giftCardRequest = {
                  productId: gift.productId,
                  unitPrice: recipientAmount,
                  ...(email ? { recipientEmail: email.trim() } : {}),
                };
              await client.submit(
                `/customer-api/bill-payments/bill-products/${product.id}/pay`,
                body,
                async () => {
                  const fresh = parseSummary(
                    await services.request(scopedMarket(`${resellerPath}/me`, country)),
                    account.id,
                  );
                  if (
                    !fresh.reseller ||
                    !fresh.earningEnabled ||
                    !fresh.billProducts.some(
                      (p) => p.billProductId === product.id && p.eligible && p.ownPurchaseEligible,
                    )
                  )
                    throw new Error(
                      t(
                        "Reseller eligibility changed. Refresh before selling.",
                        "L’éligibilité revendeur a changé. Actualisez avant de vendre.",
                      ),
                    );
                  requireFreshQuote(reviewed, await getQuote());
                },
                { product: product.displayName, accountNumber: number, quote: reviewed.value },
              );
              if (!client.getSnapshot().record && alive.current) setQuote(undefined);
            }}
          >
            {state.busy ? (
              <span className="spinner" aria-hidden="true" />
            ) : (
              <ShieldCheck size={17} />
            )}
            {state.busy ? t("Submitting…", "Envoi…") : t("Confirm and pay", "Confirmer et payer")}
          </button>
        )}
      </div>
    </div>
  );
}
