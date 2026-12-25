"use client";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ChevronDown, Coins, RefreshCw, Wallet } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { resellerError, resellerLabel } from "@/lib/reseller-copy";
import { money, date } from "@/lib/format";
import { countryOptions } from "@/lib/payment-country";
import {
  canEnroll,
  canFund,
  cents,
  generation,
  historyPage,
  parseOnboarding,
  parseSummary,
  products,
  resellerPath,
  resellerVisible,
  rows,
  scopedMarket,
  suspended,
  type Json,
  type Onboarding,
  type ResellerAccount,
  type ResellerSummary,
} from "@/lib/reseller";
import { type ResellerOperation } from "@/lib/reseller-operation";
import { useWorkspace } from "./workspace-provider";
import { ErrorState, Loading, Modal, PageHeading } from "./ui";
import {
  defaultResellerServices,
  ResellerServicesContext,
  useOperationState,
  useResellerOperation,
  useResellerRead,
  type ResellerServices,
} from "./reseller-context";
import { ResellerOperationStatus } from "./reseller-operation-status";
import { ResellerSaleFeedback } from "./reseller-sale-feedback";
import { ResellerFunding } from "./reseller-funding";
import { ResellerSale } from "./reseller-sale";
import { useResellerVisibility } from "./reseller-entry";

export function ResellerWorkspace() {
  const account = useResellerVisibility();
  const { accountKey, refresh } = useWorkspace();
  const { t } = useI18n();
  if (account.error)
    return <ErrorState message={account.error} retry={() => void account.refetch()} />;
  if (account.loading) return <Loading rows={4} />;
  if (!resellerVisible(account.data) || !accountKey || !account.data?.id)
    return (
      <section className="panel empty-state">
        <Coins size={34} />
        <h1>
          {t(
            "Reseller is unavailable for this account",
            "Le service revendeur n’est pas disponible pour ce compte",
          )}
        </h1>
        <a href="mailto:info@fondeka.com" className="button secondary">
          {t("Contact support", "Contacter l’assistance")}
        </a>
      </section>
    );
  return (
    <ResellerProgram
      key={accountKey}
      account={account.data}
      accountKey={accountKey}
      refreshAccount={async () => {
        const result = await account.refetch();
        if (!result)
          throw new Error(
            t("Couldn’t refresh your account.", "Impossible d’actualiser votre compte."),
          );
        refresh();
      }}
    />
  );
}
export function ResellerProgram({
  account,
  accountKey,
  refreshAccount,
  services = defaultResellerServices,
}: {
  account: ResellerAccount;
  accountKey: string;
  refreshAccount: () => Promise<void>;
  services?: ResellerServices;
}) {
  return (
    <ResellerServicesContext.Provider value={services}>
      <Program account={account} accountKey={accountKey} refreshAccount={refreshAccount} />
    </ResellerServicesContext.Provider>
  );
}
function Program({
  account,
  accountKey,
  refreshAccount,
}: {
  account: ResellerAccount;
  accountKey: string;
  refreshAccount: () => Promise<void>;
}) {
  const { t, language } = useI18n();
  const services = useContext(ResellerServicesContext);
  const [selectedCountry, setCountry] = useState("");
  const country = selectedCountry || account.countryCode || "";
  const [countries, setCountries] = useState<ReturnType<typeof countryOptions>>([]);
  useEffect(() => setCountries(countryOptions(language)), [language]);
  const summaryQuery = useResellerRead<unknown>(
    country ? scopedMarket(`${resellerPath}/me`, country) : null,
  );
  const onboardingQuery = useResellerRead<unknown>(
    country ? scopedMarket(`${resellerPath}/onboarding`, country) : null,
  );
  const parsed = useMemo(() => {
    try {
      return {
        summary: summaryQuery.data ? parseSummary(summaryQuery.data, account.id) : undefined,
        onboarding: onboardingQuery.data
          ? parseOnboarding(onboardingQuery.data, account.id)
          : undefined,
      };
    } catch (error) {
      return { error: error instanceof Error ? error.message : "" };
    }
  }, [summaryQuery.data, onboardingQuery.data, account.id]);
  const { summary, onboarding } = parsed;
  const fund = useResellerOperation("fund", accountKey),
    redeem = useResellerOperation("redeem", accountKey),
    sale = useResellerOperation("sale", accountKey);
  const [tab, setTab] = useState("products");
  const [fundingOpen, setFundingOpen] = useState(false);
  const [activation, setActivation] = useState<{ version: number; generation: number }>();
  const [activating, setActivating] = useState(false);
  const [error, setError] = useState("");
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    setTab(onboarding?.reseller ? "overview" : "products");
  }, [onboarding?.reseller]);
  const refreshSummary = summaryQuery.refetch,
    refreshOnboarding = onboardingQuery.refetch;
  const refresh = useCallback(async () => {
    const [s, o] = await Promise.all([refreshSummary(), refreshOnboarding(), refreshAccount()]);
    if (!s || !o)
      throw new Error(
        t(
          "Refresh your reseller account before continuing.",
          "Actualisez votre compte revendeur avant de continuer.",
        ),
      );
    parseSummary(s, account.id);
    parseOnboarding(o, account.id);
  }, [refreshSummary, refreshOnboarding, refreshAccount, account.id, t]);
  useEffect(() => {
    const resume = () => {
      if (document.visibilityState === "visible") {
        void refreshSummary();
        void refreshOnboarding();
      }
    };
    document.addEventListener("visibilitychange", resume);
    return () => document.removeEventListener("visibilitychange", resume);
  }, [refreshSummary, refreshOnboarding]);
  const unavailable = parsed.error || summaryQuery.error || onboardingQuery.error;
  const availableProducts = products(summary, onboarding);
  const disabled = activating || summaryQuery.loading || onboardingQuery.loading || !!unavailable;
  return (
    <>
      <PageHeading
        eyebrow={t("BUSINESS TOOLS", "OUTILS BUSINESS")}
        title={t("Reseller", "Revendeur")}
      >
        <label className="reseller-market header-select">
          <span className="sr-only">{t("Product country", "Pays des produits")}</span>
          <select
            value={country}
            disabled={activating}
            onChange={(e) => {
              setCountry(e.target.value);
              setActivation(undefined);
              setFundingOpen(false);
              setError("");
            }}
          >
            <option value="">{t("Choose a country", "Choisissez un pays")}</option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.flag} {c.name}
              </option>
            ))}
          </select>
          <span className="switch-chevron" aria-hidden="true">
            <ChevronDown size={16} strokeWidth={2.5} />
          </span>
        </label>
        {onboarding?.reseller &&
          summary?.earningEnabled &&
          !suspended(onboarding) &&
          tab !== "sell" && (
            <button className="button primary" disabled={disabled} onClick={() => setTab("sell")}>
              {t("New sale", "Nouvelle vente")}
              <ArrowRight size={16} />
            </button>
          )}
        <button
          className="button secondary"
          disabled={disabled}
          onClick={() => {
            setError("");
            void refresh().catch((e) => setError(e.message));
          }}
        >
          <RefreshCw size={16} />
          {t("Refresh", "Actualiser")}
        </button>
      </PageHeading>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {unavailable && (
        <ErrorState
          message={resellerError(unavailable, language)}
          retry={() => void refresh().catch((e) => setError(e.message))}
        />
      )}
      {fund && <ResellerOperationStatus client={fund} refresh={refresh} />}
      {redeem && <ResellerOperationStatus client={redeem} refresh={refresh} />}
      {sale && <ResellerSaleFeedback client={sale} refresh={refresh} />}
      {!onboarding && onboardingQuery.loading ? (
        <Loading rows={4} />
      ) : onboarding && fund && redeem && sale ? (
        <OperationGate clients={[fund, redeem, sale]}>
          {(locked, fundingPending) => (
            <>
              {suspended(onboarding) ? (
                <section className="panel reseller-intro">
                  <h2>{t("Reseller access suspended", "Accès revendeur suspendu")}</h2>
                  <p>
                    {t(
                      "Contact support to review your reseller account. Your operation history remains available.",
                      "Contactez l’assistance pour examiner votre compte revendeur. L’historique de vos opérations reste disponible.",
                    )}
                  </p>
                  <a href="mailto:info@fondeka.com" className="button secondary">
                    {t("Contact support", "Contacter l’assistance")}
                  </a>
                </section>
              ) : (
                !onboarding.reseller &&
                !fundingPending && (
                  <section className="panel reseller-intro">
                    <div>
                      <h2>
                        {t("Start reselling with Fondeka", "Commencez à revendre avec Fondeka")}
                      </h2>
                      <p>
                        {t(
                          "Pay for your customers from your Fondeka wallet and earn commissions on eligible purchases.",
                          "Payez pour vos clients depuis votre portefeuille Fondeka et gagnez des commissions sur les achats éligibles.",
                        )}
                      </p>
                    </div>
                    {canFund(onboarding) ? (
                      <div className="reseller-activation-action">
                        <div>
                          <span className="muted">{t("Starting stock", "Stock de départ")}</span>
                          <strong>
                            {money(
                              onboarding.requirements.prefundingAmount,
                              onboarding.requirements.prefundingCurrency,
                            )}
                          </strong>
                          <small className="muted">
                            {t(
                              "Credited to your wallet. Yours to use or withdraw.",
                              "Crédité sur votre portefeuille. Disponible pour vos ventes ou vos retraits.",
                            )}
                          </small>
                        </div>
                        <button
                          className="button primary"
                          disabled={locked || disabled}
                          onClick={() => setFundingOpen(true)}
                        >
                          {t("Activate reseller", "Activer le compte revendeur")}
                          <ArrowRight size={16} />
                        </button>
                      </div>
                    ) : canEnroll(onboarding) ? (
                      <button
                        className="button primary"
                        disabled={locked || disabled}
                        onClick={async () => {
                          setActivating(true);
                          setError("");
                          try {
                            const fresh = parseOnboarding(await refreshOnboarding(), account.id);
                            if (!canEnroll(fresh))
                              throw new Error(
                                t(
                                  "Requirements changed. Refresh and review them again.",
                                  "Les conditions ont changé. Actualisez et vérifiez-les à nouveau.",
                                ),
                              );
                            setActivation({
                              version: fresh.requirements.version,
                              generation: generation(fresh.enrollmentGeneration)!,
                            });
                          } catch (e) {
                            setError(e instanceof Error ? e.message : "");
                          } finally {
                            if (alive.current) setActivating(false);
                          }
                        }}
                      >
                        {t("Activate reseller account", "Activer le compte revendeur")}
                      </button>
                    ) : (
                      !canFund(onboarding) && (
                        <p className="info-box">
                          {t(
                            "Enrollment is currently unavailable. Contact support for help.",
                            "L’inscription est actuellement indisponible. Contactez l’assistance pour obtenir de l’aide.",
                          )}{" "}
                          {onboarding.blockingReasons
                            .map(
                              (reason) =>
                                ({
                                  PROGRAM_DISABLED: t(
                                    "The program is paused.",
                                    "Le programme est suspendu.",
                                  ),
                                  SELF_SERVICE_DISABLED: t(
                                    "Activation requires support.",
                                    "L’activation nécessite l’assistance.",
                                  ),
                                  NO_PRODUCTS_AVAILABLE: t(
                                    "No eligible products in this country.",
                                    "Aucun produit éligible dans ce pays.",
                                  ),
                                  PREFUNDING_CURRENCY_UNAVAILABLE: t(
                                    "The stock currency is unavailable.",
                                    "La devise du stock est indisponible.",
                                  ),
                                })[reason],
                            )
                            .filter(Boolean)
                            .join(" ")}
                        </p>
                      )
                    )}
                    {
                      <details className="reseller-stock-info">
                        <summary>
                          {t("How stock funding works", "Comment fonctionne le stock")}
                        </summary>
                        {[
                          "title",
                          "body",
                          "salesTitle",
                          "salesBody",
                          "availabilityTitle",
                          "availabilityBody",
                        ].map((key) => {
                          const fallback: Record<string, string> = {
                            title: t("Your stock, your money", "Votre stock, votre argent"),
                            body: t(
                              "This is not an enrollment fee. The money is deposited into your Fondeka account and belongs to you.",
                              "Ce ne sont pas des frais d’inscription. L’argent est déposé dans votre compte Fondeka et vous appartient.",
                            ),
                            salesTitle: t("Ready for your sales", "Prêt pour vos ventes"),
                            salesBody: t(
                              "This money will be your stock for reselling our products to your customers.",
                              "Cet argent constitue votre stock pour revendre nos produits à vos clients.",
                            ),
                            availabilityTitle: t("Always available", "Toujours disponible"),
                            availabilityBody: t(
                              "Your money is not locked. You can withdraw it whenever you want.",
                              "Votre argent n’est pas bloqué. Vous pouvez le retirer quand vous le souhaitez.",
                            ),
                          };
                          const custom = onboarding.stockFundingInfo?.[language]?.[key];
                          const text =
                            typeof custom === "string" && custom.trim() ? custom : fallback[key];
                          return <p key={key}>{text}</p>;
                        })}
                      </details>
                    }
                  </section>
                )
              )}
              {fundingOpen && canFund(onboarding) && !suspended(onboarding) && (
                <ResellerFunding
                  key={country}
                  onboarding={onboarding}
                  country={country}
                  paymentCountry={account.countryCode || country}
                  client={fund}
                  blocked={locked || disabled}
                  onClose={() => setFundingOpen(false)}
                />
              )}
              <div
                className="filter-tabs reseller-tabs"
                role="tablist"
                aria-label={t("Reseller sections", "Rubriques revendeur")}
              >
                {[
                  ["overview", t("Commissions", "Commissions")],
                  ["products", t("Products", "Produits")],
                  ...(onboarding.reseller ? [["sell", t("New sale", "Nouvelle vente")]] : []),
                ].map(([key, title]) => (
                  <button
                    key={key}
                    role="tab"
                    aria-selected={tab === key}
                    className={tab === key ? "active" : ""}
                    onClick={() => setTab(key)}
                  >
                    {title}
                  </button>
                ))}
              </div>
              {tab === "overview" && (
                <CommissionOverview
                  summary={summary}
                  onboarding={onboarding}
                  account={account}
                  client={redeem}
                  locked={locked || disabled || suspended(onboarding)}
                />
              )}
              {tab === "products" && (
                <section className="panel reseller-products">
                  <div className="panel-heading">
                    <h2>{t("Eligible products", "Produits éligibles")}</h2>
                  </div>
                  <details className="reseller-disclosure">
                    <summary>
                      {t(
                        "How commissions are calculated",
                        "Comment les commissions sont calculées",
                      )}
                    </summary>
                    <p className="muted">
                      {t(
                        "Revenue-based percentages apply to Fondeka’s revenue, not the customer’s bill amount. Commissions are confirmed after fulfilment.",
                        "Les pourcentages calculés sur les revenus s’appliquent aux revenus de Fondeka, pas au montant de la facture du client. Les commissions sont confirmées après exécution.",
                      )}
                    </p>
                  </details>
                  {!availableProducts.length && (
                    <p>
                      {t(
                        "No commission products are available for this country.",
                        "Aucun produit à commission n’est disponible dans ce pays.",
                      )}
                    </p>
                  )}
                  <div className="reseller-product-grid">
                    {availableProducts.map((p) => (
                      <article className="reseller-product" key={p.billProductId}>
                        <div className="reseller-product-copy">
                          <h3>{p.displayName}</h3>
                          <p className="muted">
                            <strong>{p.percentage}%</strong>{" "}
                            {p.basis === "NET_AMOUNT"
                              ? t("Of the net purchase amount", "Du montant net de l’achat")
                              : t("Of Fondeka’s revenue", "Des revenus de Fondeka")}
                          </p>
                          {p.maxPoints != null && (
                            <small>
                              {t(
                                "Cap per purchase, in its currency",
                                "Plafond par achat, dans sa devise",
                              )}
                              : {p.maxPoints}
                            </small>
                          )}
                          {!p.ownPurchaseEligible && (
                            <small>
                              {t("Invited customers’ purchases", "Achats de vos invités")}
                            </small>
                          )}
                        </div>
                        {onboarding.reseller &&
                          summary?.earningEnabled &&
                          p.ownPurchaseEligible && (
                            <button
                              className="button secondary"
                              disabled={locked || disabled || suspended(onboarding)}
                              onClick={() => setTab("sell")}
                            >
                              {t("Sell a product", "Vendre un produit")}
                              <ArrowRight size={15} />
                            </button>
                          )}
                      </article>
                    ))}
                  </div>
                </section>
              )}
              {tab === "sell" &&
                (onboarding.reseller && summary?.earningEnabled && !suspended(onboarding) ? (
                  <ResellerSale
                    key={country}
                    country={country}
                    account={account}
                    opportunities={availableProducts.filter((p) => p.ownPurchaseEligible)}
                    client={sale}
                    blocked={locked || disabled}
                  />
                ) : (
                  <section className="panel empty-state">
                    <Wallet size={30} />
                    <h2>
                      {t(
                        "Activate your reseller account to sell",
                        "Activez votre compte revendeur pour vendre",
                      )}
                    </h2>
                    <p>
                      {locked
                        ? t(
                            "Resolve the operation above before starting another sale.",
                            "Terminez l’opération ci-dessus avant de commencer une autre vente.",
                          )
                        : t(
                            "Check your activation and earning status above.",
                            "Vérifiez votre activation et l’état des commissions ci-dessus.",
                          )}
                    </p>
                  </section>
                ))}
            </>
          )}
        </OperationGate>
      ) : null}
      {activation && onboarding && (
        <Modal
          title={t("Confirm activation", "Confirmer l’activation")}
          onClose={() => {
            if (!activating) setActivation(undefined);
          }}
          busy={activating}
        >
          <p>
            {t(
              "After you activate, the person who invited you will stop earning from your purchases. Earlier purchases are not backfilled or reassigned.",
              "Après votre activation, la personne qui vous a invité cessera de gagner des commissions sur vos achats. Les achats antérieurs ne sont ni recalculés ni réattribués.",
            )}
          </p>
          <div className="reseller-actions">
            <button
              className="button secondary"
              disabled={activating}
              onClick={() => setActivation(undefined)}
            >
              {t("Cancel", "Annuler")}
            </button>
            <button
              className="button primary"
              disabled={
                activating ||
                disabled ||
                activation.version !== onboarding.requirements.version ||
                activation.generation !== generation(onboarding.enrollmentGeneration)
              }
              onClick={async () => {
                if (activating) return;
                setActivating(true);
                setError("");
                try {
                  const fresh = parseOnboarding(
                    await services.request(scopedMarket(`${resellerPath}/onboarding`, country)),
                    account.id,
                  );
                  if (
                    !canEnroll(fresh) ||
                    fresh.requirements.version !== activation.version ||
                    generation(fresh.enrollmentGeneration) !== activation.generation
                  )
                    throw new Error(
                      t(
                        "Requirements changed. Review them again.",
                        "Les conditions ont changé. Vérifiez-les à nouveau.",
                      ),
                    );
                  await services.request(scopedMarket(`${resellerPath}/enroll`, country), {
                    method: "POST",
                    body: JSON.stringify({
                      requirementsVersion: activation.version,
                      enrollmentGeneration: activation.generation,
                    }),
                  });
                  await refresh();
                  if (alive.current) setActivation(undefined);
                } catch (e) {
                  if (alive.current) {
                    setActivation(undefined);
                    setError(e instanceof Error ? e.message : "");
                    void refresh().catch(() => {});
                  }
                } finally {
                  if (alive.current) setActivating(false);
                }
              }}
            >
              {t("Confirm activation", "Confirmer l’activation")}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
function OperationGate({
  clients,
  children,
}: {
  clients: ResellerOperation[];
  children: (locked: boolean, fundingPending: boolean) => React.ReactNode;
}) {
  const a = useOperationState(clients[0]),
    b = useOperationState(clients[1]),
    c = useOperationState(clients[2]);
  return children(
    [a, b, c].some((s) => !s.ready || s.busy || s.blocked || !!s.record),
    !!a.record,
  );
}
function CommissionOverview({
  summary,
  onboarding,
  account,
  client,
  locked,
}: {
  summary?: ResellerSummary;
  onboarding: Onboarding;
  account: ResellerAccount;
  client: ResellerOperation;
  locked: boolean;
}) {
  const { t, language } = useI18n();
  const services = useContext(ResellerServicesContext);
  const [currency, setCurrency] = useState("");
  const balances = rows<ResellerSummary["pointsByCurrency"][number]>(summary?.pointsByCurrency);
  const code = currency || balances[0]?.currency || "";
  const balance = balances.find((b) => b.currency === code);
  const [amount, setAmount] = useState("");
  const [transferOpen, setTransferOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [kind, setKind] = useState("rewards");
  const [page, setPage] = useState(0);
  const [history, setHistory] = useState<{ key: string; items: Json[]; more: boolean }>({
    key: kind,
    items: [],
    more: false,
  });
  const read = useResellerRead<unknown>(`${resellerPath}/${kind}?page=${page}&size=20`);
  const [historyError, setHistoryError] = useState("");
  useEffect(() => {
    if (read.data) {
      try {
        const result = historyPage(read.data, page);
        setHistory((previous) => ({
          key: kind,
          items: [
            ...new Map(
              [...(page && previous.key === kind ? previous.items : []), ...result.items].map(
                (item) => [item.id, item],
              ),
            ).values(),
          ],
          more: result.hasMore,
        }));
        setHistoryError("");
      } catch (e) {
        setHistoryError(e instanceof Error ? e.message : "");
      }
    }
  }, [read.data, page, kind]);
  const available = cents(balance?.available) ?? 0;
  const requested = cents(amount) ?? 0;
  const walletDisabled = account.fiatWallets?.some(
    (w) => w.currency === code && w.walletEnabled === false,
  );
  const canStartTransfer =
    !locked &&
    !walletDisabled &&
    (onboarding.reseller || generation(onboarding.enrollmentGeneration) === 0) &&
    available > 0;
  const canRedeem = canStartTransfer && requested > 0 && requested <= available;
  return (
    <div className="reseller-overview">
      <section className="panel reseller-balance">
        <label>
          {t("Commission currency", "Devise des commissions")}
          <select
            value={code}
            disabled={locked}
            onChange={(e) => {
              setCurrency(e.target.value);
              setAmount("");
            }}
          >
            <option value="" disabled>
              {t("Choose a currency", "Choisissez une devise")}
            </option>
            {balances.map((b) => (
              <option value={b.currency} key={b.currency}>
                {b.currency}
              </option>
            ))}
          </select>
        </label>
        <p className="muted">{t("Available commissions", "Commissions disponibles")}</p>
        <strong className="reseller-amount">
          {balance ? money(balance.available, code) : "—"}
        </strong>
        <details className="reseller-disclosure">
          <summary>{t("Balance details", "Détail du solde")}</summary>
          <dl className="detail-list">
            {(["held", "deficit", "lifetimeEarned", "redeemed", "reversed"] as const).map(
              (field) => (
                <div key={field}>
                  <dt>
                    {
                      {
                        held: t("On hold", "En attente"),
                        deficit: t("Deficit", "Déficit"),
                        lifetimeEarned: t("Total earned", "Total gagné"),
                        redeemed: t("Moved to wallet", "Transféré au portefeuille"),
                        reversed: t("Reversed", "Annulé"),
                      }[field]
                    }
                  </dt>
                  <dd>{balance ? money(balance[field], code) : "—"}</dd>
                </div>
              ),
            )}
          </dl>
        </details>
        {walletDisabled && (
          <p className="form-error">
            {t(
              "This wallet is disabled. Contact support.",
              "Ce portefeuille est désactivé. Contactez l’assistance.",
            )}
          </p>
        )}
        <button
          className="button primary"
          disabled={!canStartTransfer}
          onClick={() => {
            setAmount("");
            setConfirm(false);
            setTransferOpen(true);
          }}
        >
          {t("Move to my wallet", "Transférer vers mon portefeuille")}
        </button>
      </section>
      <section className="panel reseller-history">
        <div className="panel-heading">
          <h2>{t("Commission activity", "Activité des commissions")}</h2>
          <button
            className="icon-button"
            aria-label={t("Refresh history", "Actualiser l’historique")}
            onClick={() => {
              setPage(0);
              void read.refetch();
            }}
          >
            <RefreshCw size={16} />
          </button>
        </div>
        <div className="filter-tabs">
          {[
            ["rewards", t("Commissions", "Commissions")],
            ["entries", t("Movements", "Mouvements")],
          ].map(([value, name]) => (
            <button
              key={value}
              className={value === kind ? "active" : ""}
              onClick={() => {
                setPage(0);
                setKind(value);
              }}
            >
              {name}
            </button>
          ))}
        </div>
        {read.loading && !history.items.length && <Loading rows={3} />}
        {(historyError || read.error) && (
          <ErrorState
            message={resellerError(historyError || read.error!, language)}
            retry={() => void read.refetch()}
          />
        )}
        {history.key === kind &&
          history.items.map((item) => (
            <details className="reseller-history-row" key={String(item.id)}>
              <summary>
                <span>
                  <strong>
                    {String(
                      item.displayName ||
                        onboarding.billProducts.find(
                          (p) =>
                            p.billProductId === item.billProductId ||
                            p.billProductCode === item.billProductCode,
                        )?.displayName ||
                        resellerLabel(item.billProductCode || item.type, language) ||
                        t("Commission", "Commission"),
                    )}
                  </strong>
                  <small>{date(String(item.createdAt || ""))}</small>
                </span>
                <span>
                  <strong>{money(Number(item.points), String(item.currency))}</strong>
                  <small>{resellerLabel(item.status || item.type, language)}</small>
                </span>
              </summary>
              {item.origin === "INVITEE_PURCHASE" && (
                <p>{t("An invited customer’s purchase", "Achat d’un client invité")}</p>
              )}
              {item.basis != null && (
                <p>
                  {item.percentage == null ? "—" : String(item.percentage) + "%"} ·{" "}
                  {item.basis === "NET_AMOUNT"
                    ? t("Net amount", "Montant net")
                    : t("Fondeka revenue", "Revenus de Fondeka")}
                </p>
              )}
              {item.sourceTransactionReference != null && (
                <p>{String(item.sourceTransactionReference)}</p>
              )}
              {item.status === "PENDING" && (
                <p>
                  {t(
                    "Awaiting confirmation. These commissions cannot be moved yet.",
                    "En attente de confirmation. Ces commissions ne peuvent pas encore être transférées.",
                  )}
                </p>
              )}
            </details>
          ))}
        {!read.loading && history.key === kind && !history.items.length && (
          <p className="muted">
            {t("No commission activity yet.", "Aucune activité de commission pour le moment.")}
          </p>
        )}
        {history.more && history.key === kind && (
          <button
            className="button secondary"
            disabled={read.loading || !!read.error || !!historyError}
            onClick={() => setPage((p) => p + 1)}
          >
            {t("Show more", "Afficher plus")}
          </button>
        )}
      </section>
      {transferOpen && (
        <Modal
          title={
            confirm
              ? t(
                  "Move commissions to your wallet?",
                  "Transférer les commissions vers votre portefeuille ?",
                )
              : t("Move to my wallet", "Transférer vers mon portefeuille")
          }
          onClose={() => setTransferOpen(false)}
          className="reseller-transfer-dialog"
        >
          {confirm ? (
            <p className="reseller-amount">{money(requested / 100, code)}</p>
          ) : (
            <div className="reseller-form">
              <p className="muted">
                {t("Available", "Disponible")} : {money(available / 100, code)}
              </p>
              <label>
                {t("Amount to move", "Montant à transférer")} ({code})
                <input
                  autoFocus
                  inputMode="decimal"
                  value={amount}
                  disabled={locked}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                />
              </label>
              {requested > available && (
                <p className="form-error">
                  {t(
                    "Enter an amount within your available balance.",
                    "Saisissez un montant inférieur ou égal au solde disponible.",
                  )}
                </p>
              )}
            </div>
          )}
          <p className="muted">
            {t("The credit stays in the same currency.", "Le crédit conserve la même devise.")}
          </p>
          <div className="reseller-actions">
            <button
              className="button secondary"
              onClick={() => (confirm ? setConfirm(false) : setTransferOpen(false))}
            >
              {confirm ? t("Back", "Retour") : t("Cancel", "Annuler")}
            </button>
            {!confirm ? (
              <button
                className="button primary"
                disabled={!canRedeem}
                onClick={() => setConfirm(true)}
              >
                {t("Continue", "Continuer")}
              </button>
            ) : (
              <button
                className="button primary"
                disabled={!canRedeem}
                onClick={() => {
                  setConfirm(false);
                  setTransferOpen(false);
                  void client.submit(
                    `${resellerPath}/redeem`,
                    { points: requested / 100, currency: code },
                    async () => {
                      const fresh = parseSummary(
                        await services.request(`${resellerPath}/me`),
                        account.id,
                      );
                      const current = fresh.pointsByCurrency.find((b) => b.currency === code);
                      if ((cents(current?.available) ?? 0) < requested)
                        throw new Error(
                          t(
                            "Your commission balance changed. Refresh before continuing.",
                            "Votre solde de commissions a changé. Actualisez avant de continuer.",
                          ),
                        );
                    },
                  );
                }}
              >
                {t("Confirm transfer", "Confirmer le transfert")}
              </button>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
