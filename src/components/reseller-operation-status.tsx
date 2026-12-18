"use client";
import { useEffect } from "react";
import { CircleX, Clock3, RefreshCw, ShieldCheck } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { object, terminalStatus } from "@/lib/reseller";
import { operationResolved, type ResellerOperation } from "@/lib/reseller-operation";
import { resellerError, resellerLabel } from "@/lib/reseller-copy";
import { money } from "@/lib/format";
import { resellerBankTransfer } from "@/lib/reseller-payments";
import { useOperationState } from "./reseller-context";
import { CryptoPaymentInstructions } from "./crypto-payment-instructions";
import { ResellerReceipt } from "./reseller-receipt";

export function ResellerOperationStatus({
  client,
  refresh,
  onOpen,
}: {
  client: ResellerOperation;
  refresh: () => Promise<void>;
  onOpen?: () => void;
}) {
  const state = useOperationState(client);
  const { t, language } = useI18n();
  const record = state.record;
  const result = record?.result;
  const resolved = operationResolved(record);
  const needsReceipt =
    record?.kind === "sale" &&
    record.result?.status === "COMPLETED" &&
    (object(record.result.receipt).status !== "COMPLETED" ||
      object(record.result.receipt).canGenerateDocument !== true);
  useEffect(() => {
    if (!record?.transactionId || (resolved && !needsReceipt)) return;
    const check = () => {
      if (document.visibilityState === "visible") void client.check();
    };
    const first = setTimeout(check, 0);
    const timer = resolved ? undefined : setInterval(check, 5000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [client, record?.transactionId, resolved, needsReceipt]);
  if (!record && !state.error) return null;
  if (!record)
    return (
      <div className="activation-error" role="alert">
        <p>{resellerError(state.error || "", language)}</p>
        {(!state.ready || state.blocked) && (
          <button
            className="button secondary"
            disabled={state.busy}
            onClick={() => void client.initialize()}
          >
            {t("Retry loading recovery", "Réessayer la récupération")}
          </button>
        )}
      </div>
    );
  const payment = object(result?.payment);
  const crypto = object(result?.cryptoDetails || payment.cryptoDetails);
  const receipt = object(result?.receipt);
  const bank = resellerBankTransfer(record, language);
  const payload = object(receipt.payload);
  const gift = object(result?.giftCardPurchaseReceipt || payload.giftCardPurchaseReceipt);
  const subscription = object(result?.newSubscription || payload.newSubscription);
  const tokens = [result?.tokens, receipt.tokens, payload.tokens].find(Array.isArray) as
    unknown[] | undefined;
  const status = String(result?.paymentStatus || result?.status || "");
  const sale = record.kind === "sale";
  const quote = object(record.context?.quote);
  const succeeded =
    status === "COMPLETED" && (record?.kind !== "fund" || result?.enrollmentStatus === "ACTIVATED");
  return (
    <section className="panel reseller-operation" aria-live="polite">
      <div className="reseller-section-heading">
        <span className="tool-icon mint">
          {succeeded ? (
            <ShieldCheck size={23} />
          ) : sale && resolved ? (
            <CircleX size={23} />
          ) : sale && !state.error && (record.transactionId || state.busy) ? (
            <span className="spinner" aria-hidden="true" />
          ) : (
            <Clock3 size={23} />
          )}
        </span>
        <div>
          <h2>
            {sale && !succeeded
              ? resolved
                ? t("Sale failed", "Échec de la vente")
                : !record.transactionId
                  ? state.busy
                    ? t("Submitting your payment…", "Envoi du paiement…")
                    : t("Confirmation unavailable", "Confirmation indisponible")
                  : t("Sale processing", "Vente en cours")
              : record?.rejected
                ? t("Request rejected", "Demande refusée")
                : succeeded
                  ? record?.kind === "fund"
                    ? t("Reseller account activated", "Compte revendeur activé")
                    : record?.kind === "redeem"
                      ? t(
                          "Commissions moved to your wallet",
                          "Commissions transférées dans votre portefeuille",
                        )
                      : t("Sale completed", "Vente terminée")
                  : resolved
                    ? t("Operation finished", "Opération terminée")
                    : bank
                      ? t("Make your bank transfer", "Effectuez votre virement bancaire")
                      : t("Operation in progress", "Opération en cours")}
          </h2>
          <p className="muted">
            {sale
              ? succeeded
                ? t(
                    "The sale is complete. Share the confirmed receipt or token with your customer.",
                    "La vente est terminée. Remettez le reçu ou le jeton confirmé à votre client.",
                  )
                : resolved
                  ? t(
                      "Check the details below before starting another sale. A failed payment does not necessarily mean it was refunded.",
                      "Vérifiez les détails ci-dessous avant une nouvelle vente. Un échec ne signifie pas forcément que le paiement a été remboursé.",
                    )
                  : !record.transactionId && !state.busy
                    ? t(
                        "The outcome is unconfirmed. Your request is saved. Contact support before paying again.",
                        "Le résultat n’est pas confirmé. Votre demande est enregistrée. Contactez l’assistance avant de payer à nouveau.",
                      )
                    : t(
                        "Your sale is being confirmed. You can close this window and return to check its status. Do not pay again.",
                        "Votre vente est en cours de confirmation. Vous pouvez fermer cette fenêtre et revenir consulter son statut. Ne payez pas à nouveau.",
                      )
              : record?.kind === "fund" &&
                  status === "COMPLETED" &&
                  result?.enrollmentStatus !== "ACTIVATED"
                ? t(
                    "Your payment completed. Your wallet credit and reseller activation are separate; check the activation status below.",
                    "Votre paiement est terminé. Le crédit du portefeuille et l’activation revendeur sont distincts ; vérifiez le statut d’activation ci-dessous.",
                  )
                : !resolved
                  ? bank
                    ? t(
                        "Follow the instructions below. Activation waits for confirmed receipt of the funds.",
                        "Suivez les instructions ci-dessous. L’activation attend la réception confirmée des fonds.",
                      )
                    : t(
                        "Confirmation is pending. Keep this operation and do not pay again.",
                        "Confirmation en cours. Conservez cette opération et ne payez pas à nouveau.",
                      )
                  : t(
                      "Refresh your account to continue.",
                      "Actualisez votre compte pour continuer.",
                    )}
          </p>
        </div>
      </div>
      {sale && (
        <>
          <ol
            className="reseller-steps reseller-payment-steps"
            aria-label={t("Payment progress", "Progression du paiement")}
          >
            {[
              record.transactionId ? t("Submitted", "Envoyée") : t("Sending", "Envoi"),
              t("Processing", "En cours"),
              resolved && !succeeded ? t("Failed", "Échec") : t("Completed", "Terminée"),
            ].map((label, index) => {
              const current = resolved ? 2 : record.transactionId ? 1 : 0;
              return (
                <li
                  key={index}
                  className={index === current ? "active" : ""}
                  aria-current={index === current ? "step" : undefined}
                >
                  {index + 1} · {label}
                </li>
              );
            })}
          </ol>
          <dl className="detail-list reseller-sale-summary">
            {[
              [t("Product", "Produit"), record.context?.product || result?.billProductCode],
              [t("Customer", "Client"), record.context?.accountNumber || result?.accountNumber],
              [
                t("Total", "Total"),
                quote.totalToPay != null && quote.totalToPayCurrency
                  ? money(Number(quote.totalToPay), String(quote.totalToPayCurrency))
                  : undefined,
              ],
              [
                t("Reference", "Référence"),
                result?.internalReference || result?.reference || result?.transactionReference,
              ],
            ].map(([label, value]) =>
              value == null || value === "" ? null : (
                <div key={String(label)}>
                  <dt>{String(label)}</dt>
                  <dd>{String(value)}</dd>
                </div>
              ),
            )}
          </dl>
          {resolved &&
          !succeeded &&
          (result?.errorMessage || result?.failureMessage || result?.displayMessage) ? (
            <p className="form-error" role="alert">
              {String(result.errorMessage || result.failureMessage || result.displayMessage)}
            </p>
          ) : null}
        </>
      )}
      {state.error && (
        <p className="form-error" role="alert">
          {resellerError(state.error, language)}
        </p>
      )}
      {record && (
        <details
          className="reseller-disclosure"
          open={
            (resolved && !succeeded) ||
            (record.kind === "fund" && status === "COMPLETED" && !succeeded)
          }
        >
          <summary>{t("Operation details", "Détails de l’opération")}</summary>
          <dl className="detail-list">
            <div>
              <dt>{t("Reference", "Référence")}</dt>
              <dd>
                {String(
                  result?.transactionReference ||
                    result?.internalReference ||
                    result?.reference ||
                    record.transactionId ||
                    "—",
                )}
              </dd>
            </div>
            <div>
              <dt>{t("Status", "Statut")}</dt>
              <dd>
                {resellerLabel(status, language) ||
                  t("Awaiting confirmation", "En attente de confirmation")}
              </dd>
            </div>
            {result?.enrollmentStatus != null && (
              <div>
                <dt>{t("Activation", "Activation")}</dt>
                <dd>{resellerLabel(result.enrollmentStatus, language)}</dd>
              </div>
            )}
            {result?.reason != null && (
              <div>
                <dt>{t("Details", "Détails")}</dt>
                <dd>{resellerLabel(result.reason, language)}</dd>
              </div>
            )}
            {result?.redeemedPoints != null && (
              <div>
                <dt>{t("Wallet credit", "Crédit du portefeuille")}</dt>
                <dd>{money(Number(result.redeemedPoints), String(result.redeemedCurrency))}</dd>
              </div>
            )}
            {result?.message != null && (
              <div>
                <dt>{t("Details", "Détails")}</dt>
                <dd>{String(result.message)}</dd>
              </div>
            )}
            {result?.refunded != null && (
              <div>
                <dt>{t("Refunded", "Remboursé")}</dt>
                <dd>{result.refunded ? t("Yes", "Oui") : t("No", "Non")}</dd>
              </div>
            )}
            {sale && receipt.humanMessage != null && (
              <div>
                <dt>{t("Biller message", "Message du fournisseur")}</dt>
                <dd>{String(receipt.humanMessage)}</dd>
              </div>
            )}
          </dl>
        </details>
      )}
      {bank && (
        <div className="info-box">
          <h3>{t("Bank transfer instructions", "Instructions de virement bancaire")}</h3>
          <dl className="detail-list">
            {[
              [t("Bank", "Banque"), bank.bankName],
              [t("Account name", "Titulaire du compte"), bank.accountName],
              [t("Account number", "Numéro de compte"), bank.accountNumber],
              [
                t("Amount", "Montant"),
                bank.amount ? money(bank.amount.value, bank.amount.currency) : undefined,
              ],
              [t("Transfer reference", "Référence du virement"), bank.reference],
            ].map(([label, value]) =>
              value == null ? null : (
                <div key={String(label)}>
                  <dt>{String(label)}</dt>
                  <dd>{String(value)}</dd>
                </div>
              ),
            )}
          </dl>
          {bank.instructions && <p className="reseller-bank-copy">{bank.instructions}</p>}
          <p>
            {bank.reference
              ? t(
                  "Include this reference with your transfer, then send your receipt to support.",
                  "Indiquez cette référence dans votre virement, puis envoyez le reçu à l’assistance.",
                )
              : t(
                  "The transfer reference is not available yet. Check the status or contact support before transferring.",
                  "La référence du virement n’est pas encore disponible. Vérifiez le statut ou contactez l’assistance avant d’effectuer le virement.",
                )}
          </p>
        </div>
      )}
      {crypto.address && !terminalStatus(status) ? (
        <CryptoPaymentInstructions details={crypto} language={language} />
      ) : null}
      {status === "COMPLETED" &&
        tokens
          ?.filter((v) => typeof v === "string")
          .map((token, index) => (
            <div className="reseller-token" key={index}>
              <strong>{t("Electricity token", "Jeton d’électricité")}</strong>
              <code>{String(token)}</code>
            </div>
          ))}
      {status === "COMPLETED" &&
        ["kwh", "expiry", "expiresAt", "providerReference"].map((key) =>
          payload[key] == null ? null : (
            <p key={key}>
              {key}: {String(payload[key])}
            </p>
          ),
        )}
      {!sale && status === "COMPLETED" && receipt.humanMessage != null && (
        <p>{String(receipt.humanMessage)}</p>
      )}
      {status === "COMPLETED" &&
        [
          [t("Card number", "Numéro de carte"), gift.cardNumber],
          [t("PIN code", "Code PIN"), gift.pinCode],
          [t("Instructions", "Instructions"), gift.longInstructions || gift.shortInstructions],
          [
            t("Subscription expires", "Expiration de l’abonnement"),
            subscription.endOfSubscription || subscription.expiresAt,
          ],
        ].map(([label, value]) =>
          value == null ? null : (
            <div className="reseller-token" key={String(label)}>
              <strong>{String(label)}</strong>
              <span>{String(value)}</span>
            </div>
          ),
        )}
      <div className="reseller-actions">
        {sale && succeeded && needsReceipt && (
          <button
            className="button secondary"
            disabled={state.busy}
            onClick={() => void client.check()}
          >
            <RefreshCw size={17} />
            {state.busy
              ? t("Checking receipt…", "Vérification du reçu…")
              : t("Check receipt availability", "Vérifier la disponibilité du reçu")}
          </button>
        )}
        {sale && succeeded && result && record.transactionId && (
          <ResellerReceipt
            transaction={result}
            transactionId={record.transactionId}
            context={record.context}
          />
        )}
        {onOpen && (
          <button className="button secondary" onClick={onOpen}>
            {t("View sale status", "Voir le statut de la vente")}
          </button>
        )}
        {!record && state.error && (
          <button
            className="button secondary"
            disabled={state.busy}
            onClick={() => void client.initialize()}
          >
            {t("Retry loading recovery", "Réessayer la récupération")}
          </button>
        )}
        {record && !resolved && (
          <button
            className="button secondary"
            disabled={state.busy}
            onClick={() =>
              void (state.blocked
                ? client.initialize()
                : record.transactionId
                  ? client.check()
                  : client.retry())
            }
          >
            <RefreshCw size={16} />
            {state.busy
              ? t("Checking…", "Vérification…")
              : record.transactionId
                ? t("Check status", "Vérifier le statut")
                : record.kind === "sale"
                  ? t("Check recovery", "Vérifier la récupération")
                  : t("Retry original request", "Réessayer la demande d’origine")}
          </button>
        )}
        {record && resolved && (
          <button
            className="button primary"
            disabled={state.busy}
            onClick={() => void client.finish(refresh)}
          >
            {t("Continue", "Continuer")}
          </button>
        )}
        <a className="text-button" href="mailto:info@fondeka.com">
          {t("Contact support", "Contacter l’assistance")}
        </a>
      </div>
    </section>
  );
}
