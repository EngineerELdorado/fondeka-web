"use client";
import { useContext, useState } from "react";
import { resellerError } from "@/lib/reseller-copy";
import { useI18n } from "@/lib/i18n";
import {
  buildSelection,
  methodKey,
  normalizeMethods,
  type PaymentSelection,
} from "@/lib/business-tools";
import { fundingQuote, requireFreshQuote, type ResellerQuote } from "@/lib/reseller-payments";
import {
  canFund,
  generation,
  parseOnboarding,
  resellerPath,
  scopedMarket,
  type Onboarding,
} from "@/lib/reseller";
import { type ResellerOperation } from "@/lib/reseller-operation";
import { money } from "@/lib/format";
import { countryDialCode } from "@/lib/payment-country";
import { ResellerServicesContext, useOperationState, useResellerRead } from "./reseller-context";
import { PaymentMethodPicker } from "./payment-method-picker";
import { PaymentCountrySelector } from "./payment-country-selector";
import { MobileMoneyPhoneInput } from "./mobile-money-phone-input";
import { ErrorState, Loading, Modal } from "./ui";

export function ResellerFunding({
  onboarding,
  country,
  paymentCountry: initialCountry,
  client,
  blocked = false,
  onClose,
}: {
  onboarding: Onboarding;
  country: string;
  paymentCountry: string;
  client: ResellerOperation;
  blocked?: boolean;
  onClose: () => void;
}) {
  const { t, language } = useI18n();
  const services = useContext(ResellerServicesContext);
  const state = useOperationState(client);
  const [paymentCountry, setPaymentCountry] = useState(initialCountry);
  const [selectedKey, setSelectedKey] = useState("");
  const [phone, setPhone] = useState(() => countryDialCode(initialCountry));
  const dialCode = countryDialCode(paymentCountry);
  const hasPhoneNumber = phone.replace(/\D/g, "").length > dialCode.replace(/\D/g, "").length;
  const [network, setNetwork] = useState("");
  const [quote, setQuote] = useState<{ key: string; value: ResellerQuote; at: number }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const methods = useResellerRead<unknown>(
    paymentCountry
      ? scopedMarket(`${resellerPath}/enrollment-payment-methods`, paymentCountry)
      : null,
  );
  let list: ReturnType<typeof normalizeMethods>["paymentMethods"] = [],
    methodsError = methods.error;
  try {
    if (methods.data)
      list = normalizeMethods(methods.data).paymentMethods.filter((m) =>
        ["MOBILE_MONEY", "CRYPTO", "BANK"].includes(m.type),
      );
  } catch (failure) {
    methodsError = failure instanceof Error ? failure.message : "";
  }
  const selected = list.find((m) => methodKey(m) === selectedKey);
  const networks = useResellerRead<{ id: number; name: string; displayName?: string }[]>(
    selected?.type === "CRYPTO"
      ? `/customer-api/crypto-networks/payment-methods/${selected.id}/networks`
      : null,
  );
  const denomination = onboarding.requirements.prefundingCurrency;
  let selection: PaymentSelection | undefined;
  try {
    if (
      selected &&
      (selected.type !== "MOBILE_MONEY" || hasPhoneNumber) &&
      (selected.type !== "CRYPTO" || networks.data?.some((n) => String(n.id) === network))
    )
      selection = buildSelection(
        selected,
        selected.type === "CRYPTO" ? denomination : selected.currency || denomination,
        phone,
        network ? Number(network) : undefined,
      );
  } catch {
    /* The picker displays the missing input. */
  }
  const key = JSON.stringify([
    country,
    paymentCountry,
    selection,
    onboarding.requirements,
    generation(onboarding.enrollmentGeneration),
  ]);
  const reviewed = quote?.key === key ? quote : undefined;
  const locked = blocked || busy || state.busy || !state.ready || state.blocked;
  return (
    <Modal
      title={
        reviewed
          ? t("Review payment", "Vérifier le paiement")
          : t("Activate reseller", "Activer le compte revendeur")
      }
      onClose={onClose}
      busy={busy || state.busy}
      className="reseller-funding-dialog"
    >
      <div className="reseller-form">
        <ol className="reseller-steps" aria-label={t("Activation steps", "Étapes d’activation")}>
          <li className={!reviewed ? "active" : ""} aria-current={!reviewed ? "step" : undefined}>
            1 · {t("Payment method", "Moyen de paiement")}
          </li>
          <li className={reviewed ? "active" : ""} aria-current={reviewed ? "step" : undefined}>
            2 · {t("Review", "Vérification")}
          </li>
        </ol>
        {!reviewed && (
          <>
            <div className="reseller-funding-minimum">
              <span>{t("Starting stock", "Stock de départ")}</span>
              <strong>{money(onboarding.requirements.prefundingAmount, denomination)}</strong>
            </div>
            <p className="muted">
              {t(
                "This payment must cover the full minimum, even if your wallet already has funds.",
                "Ce paiement doit couvrir tout le minimum, même si votre portefeuille contient déjà des fonds.",
              )}
            </p>
            <PaymentCountrySelector
              value={paymentCountry}
              disabled={locked}
              onChange={(value) => {
                setPaymentCountry(value);
                setPhone(countryDialCode(value));
                setSelectedKey("");
                setQuote(undefined);
              }}
            />
            {methods.loading ? (
              <Loading rows={2} />
            ) : methodsError ? (
              <ErrorState
                message={resellerError(methodsError, language)}
                retry={() => void methods.refetch()}
              />
            ) : list.length ? (
              <fieldset disabled={locked}>
                <PaymentMethodPicker
                  methods={list}
                  selectedKey={selectedKey}
                  onSelect={(value) => {
                    setSelectedKey(value);
                    setQuote(undefined);
                    setNetwork("");
                  }}
                />
                {selected?.type === "MOBILE_MONEY" && (
                  <MobileMoneyPhoneInput value={phone} disabled={locked} onChange={setPhone} />
                )}
              </fieldset>
            ) : (
              <p>
                {t(
                  "No funding method is available in this country.",
                  "Aucun moyen d’approvisionnement n’est disponible dans ce pays.",
                )}
              </p>
            )}
            {selected?.type === "CRYPTO" && (
              <label>
                {t("Crypto network", "Réseau crypto")}
                <select
                  value={network}
                  disabled={locked || networks.loading}
                  onChange={(e) => setNetwork(e.target.value)}
                >
                  <option value="">{t("Choose a network", "Choisissez un réseau")}</option>
                  {networks.data?.map((n) => (
                    <option value={n.id} key={n.id}>
                      {n.displayName || n.name}
                    </option>
                  ))}
                </select>
                {networks.error && <span className="form-error">{networks.error}</span>}
              </label>
            )}
          </>
        )}
        {(error || (!state.record && state.error)) && (
          <p className="form-error" role="alert">
            {resellerError(error || state.error || "", language)}
          </p>
        )}
        {reviewed && (
          <div className="reseller-review">
            <dl className="detail-list">
              <div>
                <dt>{t("Payment method", "Moyen de paiement")}</dt>
                <dd>{selected?.name}</dd>
              </div>
              {selection?.accountRef && (
                <div>
                  <dt>{t("Phone number", "Numéro de téléphone")}</dt>
                  <dd>{selection.accountRef}</dd>
                </div>
              )}
              {selected?.type === "CRYPTO" && (
                <div>
                  <dt>{t("Network", "Réseau")}</dt>
                  <dd>
                    {networks.data?.find((n) => n.id === selection?.networkId)?.displayName ||
                      networks.data?.find((n) => n.id === selection?.networkId)?.name}
                  </dd>
                </div>
              )}
              <div>
                <dt>{t("Wallet credit", "Crédit du portefeuille")}</dt>
                <dd>{money(reviewed.value.netAmount, reviewed.value.netAmountCurrency)}</dd>
              </div>
              <div>
                <dt>{t("Fees", "Frais")}</dt>
                <dd>{money(reviewed.value.fees, reviewed.value.feesCurrency)}</dd>
              </div>
              <div>
                <dt>{t("Total to pay", "Total à payer")}</dt>
                <dd>{money(reviewed.value.totalToPay, reviewed.value.totalToPayCurrency)}</dd>
              </div>
            </dl>
            {selected?.type === "BANK" && (
              <p className="info-box">
                {t(
                  "Next, follow the bank transfer instructions. Activation starts after the funds are received and confirmed.",
                  "À l’étape suivante, suivez les instructions du virement bancaire. L’activation commence après réception et confirmation des fonds.",
                )}
              </p>
            )}
            <p>
              {t(
                "After you activate, the person who invited you will stop earning from your purchases. Earlier purchases are not backfilled or reassigned.",
                "Après votre activation, la personne qui vous a invité cessera de gagner des commissions sur vos achats. Les achats antérieurs ne sont ni recalculés ni réattribués.",
              )}
            </p>
          </div>
        )}
        <div className="reseller-actions">
          {reviewed ? (
            <button
              className="button secondary"
              disabled={locked}
              onClick={() => {
                setQuote(undefined);
                setError("");
              }}
            >
              {t("Back", "Retour")}
            </button>
          ) : (
            <button className="button secondary" disabled={locked} onClick={onClose}>
              {t("Cancel", "Annuler")}
            </button>
          )}
          {!reviewed && (
            <button
              className="button primary"
              disabled={!selection || locked}
              onClick={async () => {
                if (!selection || busy) return;
                setBusy(true);
                setError("");
                try {
                  setQuote({
                    key,
                    value: await fundingQuote(
                      services.request,
                      onboarding.requirements.prefundingAmount,
                      denomination,
                      selection,
                    ),
                    at: Date.now(),
                  });
                } catch (e) {
                  setError(e instanceof Error ? e.message : "");
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? t("Checking…", "Vérification…") : t("Continue", "Continuer")}
            </button>
          )}
          {reviewed && (
            <button
              className="button primary"
              disabled={!selection || !reviewed || locked}
              onClick={async () => {
                if (!selection || !reviewed) return;
                await client.submit(
                  scopedMarket(`${resellerPath}/enrollment-payments`, country),
                  {
                    requirementsVersion: onboarding.requirements.version,
                    enrollmentGeneration: generation(onboarding.enrollmentGeneration),
                    amount: reviewed.value.requestedAmount,
                    paymentMethod: {
                      id: selection.id,
                      accountRef: selection.accountRef,
                      networkId: selection.networkId,
                      feeApplicationMode: selection.feeApplicationMode,
                    },
                  },
                  async () => {
                    const fresh = parseOnboarding(
                      await services.request(scopedMarket(`${resellerPath}/onboarding`, country)),
                      onboarding.accountId,
                    );
                    if (
                      !canFund(fresh) ||
                      fresh.requirements.version !== onboarding.requirements.version ||
                      generation(fresh.enrollmentGeneration) !==
                        generation(onboarding.enrollmentGeneration)
                    )
                      throw new Error(
                        "Reseller requirements changed. Refresh and review them again.",
                      );
                    requireFreshQuote(
                      reviewed,
                      await fundingQuote(
                        services.request,
                        fresh.requirements.prefundingAmount,
                        fresh.requirements.prefundingCurrency,
                        selection,
                      ),
                    );
                  },
                  { method: selected, quote: reviewed.value },
                );
                if (client.getSnapshot().record) onClose();
                else setQuote(undefined);
              }}
            >
              {state.busy
                ? t("Confirming…", "Confirmation…")
                : selected?.type === "BANK"
                  ? t("Get transfer instructions", "Voir les instructions de virement")
                  : t("Confirm payment", "Confirmer le paiement")}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
