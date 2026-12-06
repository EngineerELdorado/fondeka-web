"use client";
import dynamic from "next/dynamic";
import Image from "next/image";
import { Fragment, useEffect, useRef, useState } from "react";
import {
  ArrowDownLeft,
  ArrowDownToLine,
  ArrowUpFromLine,
  ArrowUpRight,
  ArrowRight,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Compass,
  Gem,
  History,
  Layers3,
  Rocket,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trophy,
  Webhook,
  Smartphone,
  ReceiptText,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useUrlState } from "@/lib/use-url-state";
import { businessApiDocsRoot, businessApiTopic } from "@/lib/business-api-docs";
import {
  apiGuideAvailable,
  billGuideLessonAvailable,
  billPaymentGuideAvailability,
  billPaymentGuidesReady,
} from "@/lib/api-guide-availability";
import { billPaymentMainLinks, billPaymentReferenceLessons } from "@/lib/api-guide-bills";
import {
  apiGuideTracks,
  apiGuideMenuItems,
  availableGuideMenuTracks,
  guideMenuGroupForTrack,
  guideTrack,
  guideLesson,
  parseGuideProgress,
  type GuideCopy,
  type GuideTrack,
  type GuideLesson,
} from "@/lib/api-guide-content";
import { ApiGuideEndpoint } from "./api-guide-endpoint";
import { ApiGuideConfirmation } from "./api-guide-confirmation";
import { ApiGuideQuickstart } from "./api-guide-quickstart";
import { ApiGuideNavigation } from "./api-guide-navigation";
import { ApiGuidePaymentMethods } from "./api-guide-catalog";
import { ApiGuideBillCatalog } from "./api-guide-bill-catalog";
import type { ApiGuideSetup } from "@/lib/api-guide-setup";
import type { ApiPaymentKind } from "@/lib/api-catalog";
import { useWorkspace } from "./workspace-provider";
import { Loading } from "./ui";

const Reference = dynamic(() => import("./business-api-reference"), {
  loading: () => <Loading rows={3} />,
});
const icons = {
  map: Compass,
  rocket: Rocket,
  collect: ArrowDownLeft,
  send: ArrowUpRight,
  "crypto-collect": ArrowDownToLine,
  "crypto-send": ArrowUpFromLine,
  states: Layers3,
  webhook: Webhook,
  test: Terminal,
  live: ShieldCheck,
  history: History,
  bills: ReceiptText,
};

function KnowledgeCheck({ check }: { check: NonNullable<GuideLesson["check"]> }) {
  const { language, t } = useI18n();
  const copy = (value: GuideCopy) => value[language === "fr" ? 1 : 0];
  const [answer, setAnswer] = useState<number>();
  const correct = answer === check.correct;
  return (
    <fieldset
      className={`guide-checkpoint ${answer === undefined ? "" : correct ? "correct" : "try-again"}`}
    >
      <legend>
        <Sparkles size={16} />
        {t("Quick check", "Petit défi")}
      </legend>
      <p>{copy(check.question)}</p>
      <div>
        {check.answers.map((choice, index) => (
          <label key={index}>
            <input
              type="radio"
              name="guide-knowledge-check"
              checked={answer === index}
              onChange={() => {
                setAnswer(index);
              }}
            />
            <span>{copy(choice)}</span>
            {answer === index && correct && <Check size={16} aria-hidden="true" />}
          </label>
        ))}
      </div>
      <p className="guide-check-feedback" role="status">
        {answer === undefined ? (
          t("Choose an answer.", "Choisissez une réponse.")
        ) : correct ? (
          <>
            <CheckCircle2 size={16} />
            {copy(check.explanation)}
          </>
        ) : (
          t(
            "Not quite. Review the example and try again.",
            "Pas tout à fait. Relisez l’exemple et réessayez.",
          )
        )}
      </p>
    </fieldset>
  );
}

function LessonContent({
  track,
  lesson,
  completed,
  onComplete,
  onPrevious,
  onNextGuide,
  setup,
}: {
  track: GuideTrack;
  lesson: GuideLesson;
  completed: boolean;
  onComplete: () => void;
  onPrevious: () => void;
  onNextGuide: () => void;
  setup: ApiGuideSetup;
}) {
  const { language, t } = useI18n();
  const copy = (value: GuideCopy) => value[language === "fr" ? 1 : 0];
  const [referenceOpen, setReferenceOpen] = useState(false);
  const { values } = useUrlState();
  const [exampleName, setExampleName] = useState<string | undefined>(() =>
    track.id === "bill-payments" && values.get("lesson") === "tv-change" ? "tvChange" : undefined,
  );
  const variant =
    lesson.exampleVariants?.find((item) => item.example.exampleName === exampleName) ||
    lesson.exampleVariants?.[0];
  const example = variant?.example || lesson.example;
  const tips = variant?.tips ?? lesson.tips;
  const lessonIndex = track.lessons.indexOf(lesson);
  const last = lessonIndex === track.lessons.length - 1;
  const FlowIcon = icons[track.icon];
  const introduction = track.id === "overview" || track.id === "quickstart";
  const payloadOnly = lesson.presentation === "payload";
  const billProductDiscovery = track.id === "bill-payments" && lesson.id === "discover";
  const billTvPayment = track.id === "bill-payments" && lesson.id === "television";
  return (
    <>
      {!introduction && !payloadOnly && (
        <>
          <div className="guide-lesson-heading">
            {track.id !== "bill-payments" && (
              <span>
                {t("Step", "Étape")} {lessonIndex + 1} / {track.lessons.length}
              </span>
            )}
            {completed && (
              <span className="guide-reviewed">
                <CheckCircle2 size={15} />
                {t("Reviewed", "Étudié")}
              </span>
            )}
            <h3>{copy(lesson.title)}</h3>
            {copy(lesson.summary) && <p>{copy(lesson.summary)}</p>}
          </div>
          {billProductDiscovery && (
            <>
              <ApiGuideBillCatalog setup={setup} />
              <div className="guide-api-fetch-heading">
                <h4>{t("Fetch via API", "Récupérer par API")}</h4>
                <p>
                  {t(
                    "You can also retrieve the product list via the API using the endpoint below.",
                    "Vous pouvez aussi récupérer la liste des produits par API avec l’endpoint ci-dessous.",
                  )}
                </p>
              </div>
            </>
          )}
          {!lesson.confirmation && (
            <ol className="guide-flow" aria-label={t("How it works", "Comment ça marche")}>
              {lesson.flow.map((node, index) => (
                <li key={index}>
                  <span className="guide-flow-icon">
                    {index === 0 ? (
                      <Terminal size={19} />
                    ) : index === 1 ? (
                      <FlowIcon size={19} />
                    ) : (
                      <CheckCircle2 size={19} />
                    )}
                  </span>
                  <strong>{copy(node)}</strong>
                  {index < 2 && (
                    <ArrowRight size={16} className="guide-flow-arrow" aria-hidden="true" />
                  )}
                </li>
              ))}
            </ol>
          )}
        </>
      )}
      {!billTvPayment && lesson.exampleVariants && variant && (
        <div className="guide-example-variants">
          <label>
            {t("Example", "Exemple")}
            <select
              value={variant.example.exampleName}
              onChange={(event) => setExampleName(event.target.value)}
            >
              {lesson.exampleVariants.map((item) => (
                <option key={item.example.exampleName} value={item.example.exampleName}>
                  {copy(item.title)}
                </option>
              ))}
            </select>
          </label>
          <p>{copy(variant.summary)}</p>
        </div>
      )}
      {example && (
        <ApiGuideEndpoint
          key={example.exampleName}
          example={example}
          hideRoute={payloadOnly}
          setup={setup}
        />
      )}
      {lesson.confirmation && <ApiGuideConfirmation examples={lesson.confirmation} setup={setup} />}
      {track.id === "quickstart" && <ApiGuideQuickstart setup={setup} />}
      {tips && (
        <div className="guide-takeaways">
          {tips.map((tip, index) => (
            <p key={index}>
              <span>
                <Check size={14} />
              </span>
              {copy(tip)}
            </p>
          ))}
        </div>
      )}
      {lesson.resources && (
        <div className="guide-resource-links">
          {lesson.resources.map((resource) => (
            <a key={resource.file} href={`${businessApiDocsRoot}/${resource.file}`} download>
              <Terminal size={15} />
              {copy(resource.label)}
              <ArrowUpRight size={14} />
            </a>
          ))}
        </div>
      )}
      {track.id === "overview" && (
        <ApiGuideOverview billsAvailable={billPaymentGuidesReady(setup)} />
      )}
      {lesson.check && (
        <details className="guide-optional-check">
          <summary>
            <Sparkles size={16} />
            {t("Quick check · Optional", "Petit défi · Facultatif")}
            <ChevronDown size={14} />
          </summary>
          <KnowledgeCheck check={lesson.check} />
        </details>
      )}
      {introduction ? (
        <div className="guide-intro-footer">
          <button type="button" className="button primary" onClick={onComplete}>
            {track.id === "overview"
              ? t("Get started", "Commencer")
              : t("Start integrating", "Passer à l’intégration")}
            <ArrowRight size={15} />
          </button>
        </div>
      ) : (
        <div className="guide-lesson-footer">
          <button
            type="button"
            className="button secondary"
            onClick={onPrevious}
            disabled={lessonIndex === 0}
          >
            <ArrowLeft size={15} />
            {t("Back", "Retour")}
          </button>
          <button
            type="button"
            className="button primary"
            onClick={() => {
              onComplete();
              if (last) onNextGuide();
            }}
          >
            {last ? t("Next guide", "Guide suivant") : t("Next section", "Section suivante")}
            <ArrowRight size={15} />
          </button>
        </div>
      )}
      {!introduction && (
        <details
          className="guide-full-reference"
          onToggle={(event) => setReferenceOpen(event.currentTarget.open)}
        >
          <summary>
            <BookOpen size={17} />
            <span>
              {t(
                "Full reference & implementation details",
                "Référence complète et détails d’implémentation",
              )}
            </span>
            <ChevronDown size={16} />
          </summary>
          {referenceOpen && <Reference publicGuide={setup.audience === "public"} />}
        </details>
      )}
    </>
  );
}
function ApiGuideOverview({ billsAvailable }: { billsAvailable: boolean }) {
  const { t } = useI18n();
  const { update } = useUrlState();
  const channels = [
    {
      icon: Smartphone,
      title: t("Mobile money", "Mobile money"),
      description: t(
        "Collect from customers and send money to recipients’ phones.",
        "Encaissez auprès de vos clients et envoyez de l’argent vers les téléphones des bénéficiaires.",
      ),
      collect: "mobile-money-collection",
      payout: "mobile-money-payout",
    },
    {
      icon: Gem,
      title: t("Crypto", "Crypto"),
      description: t(
        "Collect through crypto invoices and send crypto from your fiat wallet.",
        "Encaissez via des factures crypto et envoyez des cryptos depuis votre portefeuille fiat.",
      ),
      collect: "crypto-collection",
      payout: "crypto-payout",
    },
  ];
  return (
    <>
      <div className="guide-capability-cards">
        {channels.map((channel) => (
          <section key={channel.collect}>
            <span className="guide-capability-icon">
              <channel.icon size={23} />
            </span>
            <span className="guide-available">
              {t("Available today", "Disponible aujourd’hui")}
            </span>
            <h3>{channel.title}</h3>
            <p>{channel.description}</p>
            <div>
              <button type="button" onClick={() => update({ doc: channel.collect, lesson: null })}>
                {t("Collections", "Encaissements")}
                <ArrowUpRight size={13} />
              </button>
              <button type="button" onClick={() => update({ doc: channel.payout, lesson: null })}>
                {t("Payouts", "Décaissements")}
                <ArrowUpRight size={13} />
              </button>
            </div>
          </section>
        ))}
      </div>
      <div className="guide-bill-services">
        <ReceiptText size={20} />
        <div>
          <strong>
            {billsAvailable
              ? t(
                  "Pay bills from your fiat wallet",
                  "Payez vos factures depuis votre portefeuille fiat",
                )
              : t(
                  "Bill payments are coming soon",
                  "Le paiement de factures sera bientôt disponible",
                )}
          </strong>
          <p>
            {billsAvailable
              ? t(
                  "Choose an available bill product, validate the account and submit the payment directly.",
                  "Choisissez un produit de facturation disponible, vérifiez le compte et envoyez directement le paiement.",
                )
              : t(
                  "Electricity, water and TV payments are still in preparation.",
                  "Les paiements d’électricité, d’eau et de TV sont encore en préparation.",
                )}
          </p>
        </div>
        <button
          type="button"
          disabled={!billsAvailable}
          onClick={() => {
            if (billsAvailable) update({ doc: "bill-payments", lesson: null });
          }}
        >
          {billsAvailable
            ? t("Bill payments guide", "Guide des factures")
            : t("Coming soon", "Bientôt disponible")}
          {billsAvailable && <ArrowUpRight size={13} />}
        </button>
      </div>
    </>
  );
}

export default function BusinessApiDocumentation({ setup }: { setup: ApiGuideSetup }) {
  const { language, t } = useI18n();
  const copy = (value: GuideCopy) => value[language === "fr" ? 1 : 0];
  const { values, update } = useUrlState();
  const { accountKey } = useWorkspace();
  const publicGuide = setup.audience === "public";
  const topic = businessApiTopic(values.get("doc"));
  const track = guideTrack(topic.id);
  const currentGroup = guideMenuGroupForTrack(topic.id, values.get("channel"));
  const billPaymentsApiAvailability = billPaymentGuideAvailability(setup);
  const billPaymentsApiReady = billPaymentGuidesReady(setup);
  const apiGuideMenuTracks = availableGuideMenuTracks(billPaymentsApiReady);
  const lesson = guideLesson(track, values.get("lesson"));
  const availableLessons =
    track.id === "bill-payments"
      ? track.lessons.filter((item) => billGuideLessonAvailable(item, billPaymentsApiAvailability))
      : track.lessons;
  const available =
    apiGuideAvailable(topic.id, billPaymentsApiReady) &&
    (track.id !== "bill-payments" || billGuideLessonAvailable(lesson, billPaymentsApiAvailability));
  const current = `${track.id}:${lesson.id}`;
  const storageKey = publicGuide
    ? "fondeka:public-api-learning:v1"
    : accountKey
      ? `fondeka:api-learning:v1:${accountKey}`
      : null;
  const [saved, setSaved] = useState<{ key: string | null; ids: string[] }>({
    key: null,
    ids: [],
  });
  const completed = saved.key === storageKey ? saved.ids : [];
  const [notice, setNotice] = useState("");
  const [catalogRequest, setCatalogRequest] = useState<{ kind?: ApiPaymentKind }>();
  function openCatalog(kind?: ApiPaymentKind) {
    setCatalogRequest({ kind });
  }
  const heading = useRef<HTMLHeadingElement>(null);
  const previous = useRef(current);
  useEffect(() => {
    let ids: string[] = [];
    try {
      if (storageKey) ids = parseGuideProgress(sessionStorage.getItem(storageKey));
    } catch {
      /* Progress is optional. */
    }
    setSaved({ key: storageKey, ids });
  }, [storageKey]);
  useEffect(() => {
    if (previous.current !== current) {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "start", behavior: "instant" });
      previous.current = current;
    }
  }, [current]);
  const reviewed = availableLessons.filter((item) =>
    completed.includes(`${track.id}:${item.id}`),
  ).length;
  const index = availableLessons.indexOf(lesson);
  const Icon = icons[track.icon];
  function selectGuide(id: string, lesson?: string, group?: string) {
    if (!apiGuideAvailable(businessApiTopic(id).id, billPaymentsApiReady)) return;
    if (
      id === "bill-payments" &&
      !billGuideLessonAvailable(guideLesson(guideTrack(id), lesson), billPaymentsApiAvailability)
    )
      return;
    setNotice("");
    update({
      doc: id,
      lesson: lesson || null,
      channel: id === "webhooks" ? guideMenuGroupForTrack(id, group || currentGroup) || null : null,
    });
  }
  function nextGuide() {
    const next =
      apiGuideTracks
        .slice(apiGuideTracks.indexOf(track) + 1)
        .find((item) => apiGuideMenuTracks.includes(item)) || apiGuideMenuTracks[0];
    selectGuide(next.id);
  }
  function completeStep() {
    if (!available) return;
    const ids = [...new Set([...completed, current])];
    setSaved({ key: storageKey, ids });
    try {
      if (storageKey) sessionStorage.setItem(storageKey, JSON.stringify(ids));
    } catch {
      /* In-memory progress remains usable. */
    }
    if (track.id === "overview" || track.id === "quickstart") nextGuide();
    else if (index < availableLessons.length - 1)
      update({ lesson: availableLessons[index + 1].id });
    else setNotice(t("Guide completed. Keep building!", "Guide terminé. Continuez à créer !"));
  }
  return (
    <div className="guide-learning-layout">
      <aside className="guide-path-sidebar">
        <figure className="guide-developer-illustration">
          <Image
            src="/illustrations/api-developer.svg"
            width={800}
            height={573}
            alt={t("Developer writing code", "Développeur écrivant du code")}
          />
        </figure>
        <ApiGuideNavigation
          current={topic.id}
          currentGroup={currentGroup}
          currentLesson={lesson.id}
          completed={completed}
          onSelect={selectGuide}
          onOpenCatalog={openCatalog}
          icons={icons}
          billPaymentsApiReady={billPaymentsApiReady}
          billPaymentsApiAvailability={billPaymentsApiAvailability}
        />
      </aside>
      <div className="guide-content">
        <label className="guide-mobile-topic">
          <span>{t("API guides", "Guides API")}</span>
          <select
            value={
              topic.id === "bill-payments"
                ? `${topic.id}:${lesson.id}`
                : topic.id === "webhooks"
                  ? `webhooks:${currentGroup}`
                  : topic.id
            }
            onChange={(event) => {
              if (event.target.value.startsWith("bill-payments:"))
                selectGuide("bill-payments", event.target.value.slice("bill-payments:".length));
              else if (event.target.value.startsWith("webhooks:"))
                selectGuide("webhooks", undefined, event.target.value.slice("webhooks:".length));
              else if (event.target.value === "payment-methods") openCatalog();
              else if (event.target.value === "payment-methods:MOBILE_MONEY")
                openCatalog("MOBILE_MONEY");
              else if (event.target.value === "payment-methods:CRYPTO") openCatalog("CRYPTO");
              else if (apiGuideMenuTracks.some((item) => item.id === event.target.value))
                selectGuide(event.target.value);
            }}
          >
            {available && !apiGuideMenuTracks.includes(track) && (
              <option value={topic.id} hidden>
                {topic[language]}
              </option>
            )}
            {apiGuideMenuItems.map((item) =>
              item.kind === "guide" ? (
                <option key={item.id} value={item.id}>
                  {businessApiTopic(item.id)[language]}
                </option>
              ) : item.kind === "catalog" ? (
                <option key={item.id} value={item.id}>
                  {item.title[language === "fr" ? 1 : 0]}
                </option>
              ) : item.id === "bills" ? (
                <Fragment key={item.id}>
                  <optgroup
                    disabled={!billPaymentsApiReady}
                    label={`${copy(item.title)}${billPaymentsApiReady ? "" : ` · ${t("Coming soon", "Bientôt disponible")}`}`}
                  >
                    {billPaymentMainLinks.map((link) => (
                      <option
                        key={link.id}
                        value={`bill-payments:${link.id}`}
                        disabled={billPaymentsApiAvailability[link.category] !== true}
                      >
                        {billPaymentsApiAvailability[link.category] === true &&
                        completed.includes(`bill-payments:${link.id}`)
                          ? "✓ "
                          : ""}
                        {copy(link.title)}
                        {billPaymentsApiAvailability[link.category] !== true &&
                          ` · ${t("Coming soon", "Bientôt disponible")}`}
                      </option>
                    ))}
                    <option value="webhooks:bills">{businessApiTopic("webhooks")[language]}</option>
                  </optgroup>
                  <optgroup
                    disabled={!billPaymentsApiReady}
                    label={`${copy(item.title)} · ${t("Reference", "Référence")}`}
                  >
                    {billPaymentReferenceLessons.map((step) => (
                      <option
                        key={step.id}
                        value={`bill-payments:${step.id}`}
                        disabled={!billGuideLessonAvailable(step, billPaymentsApiAvailability)}
                      >
                        {billGuideLessonAvailable(step, billPaymentsApiAvailability) &&
                        completed.includes(`bill-payments:${step.id}`)
                          ? "✓ "
                          : ""}
                        {copy(step.title)}
                      </option>
                    ))}
                  </optgroup>
                </Fragment>
              ) : (
                <Fragment key={item.id}>
                  <optgroup label={copy(item.title)}>
                    {item.children.map((child) => (
                      <option
                        key={child.id}
                        value={child.id === "webhooks" ? `webhooks:${item.id}` : child.id}
                        disabled={!apiGuideAvailable(child.id, billPaymentsApiReady)}
                      >
                        {businessApiTopic(child.id)[language]}
                        {!apiGuideAvailable(child.id, billPaymentsApiReady) &&
                          ` · ${t("Coming soon", "Bientôt disponible")}`}
                      </option>
                    ))}
                  </optgroup>
                  {item.catalogKind && (
                    <optgroup label={`${copy(item.title)} · ${t("Reference", "Référence")}`}>
                      <option value={`payment-methods:${item.catalogKind}`}>
                        {t("Available payment methods", "Moyens de paiement disponibles")}
                      </option>
                    </optgroup>
                  )}
                </Fragment>
              ),
            )}
          </select>
        </label>
        <header className="guide-track-header" data-guide-tone={track.tone}>
          <span className="guide-track-icon">
            <Icon size={24} />
          </span>
          <div>
            <span className="guide-kicker">{t("BUILD WITH FONDEKA", "CRÉEZ AVEC FONDEKA")}</span>
            <h2 ref={heading} tabIndex={-1}>
              {copy(track.title)}
            </h2>
            <p>
              {available
                ? copy(track.summary)
                : t(
                    "Coming soon. This bill payment category is not available yet.",
                    "Bientôt disponible. Cette catégorie de facturation n’est pas encore disponible.",
                  )}
            </p>
          </div>
          {available && reviewed === availableLessons.length && (
            <span className="guide-achievement" title={t("Guide completed", "Guide terminé")}>
              <Trophy size={21} />
            </span>
          )}
        </header>
        {available && track.id !== "bill-payments" && track.lessons.length > 1 && (
          <nav className="guide-steps" aria-label={t("Guide steps", "Étapes du guide")}>
            <ol>
              {track.lessons.map((item, i) => (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-current={item.id === lesson.id ? "step" : undefined}
                    onClick={() => update({ lesson: item.id })}
                  >
                    <span>
                      {completed.includes(`${track.id}:${item.id}`) ? <Check size={13} /> : i + 1}
                    </span>
                    {copy(item.title)}
                  </button>
                </li>
              ))}
            </ol>
            <progress
              max={track.lessons.length}
              value={reviewed}
              aria-label={t("Steps completed", "Étapes terminées")}
            />
          </nav>
        )}
        {available && notice && (
          <div className="guide-completion" role="status">
            <Trophy size={22} />
            <span>{notice}</span>
            <button type="button" onClick={nextGuide}>
              {t("Next guide", "Guide suivant")}
              <ArrowRight size={16} />
            </button>
          </div>
        )}
        {available ? (
          <LessonContent
            key={current}
            track={{ ...track, lessons: availableLessons }}
            lesson={lesson}
            completed={completed.includes(current)}
            onComplete={completeStep}
            onPrevious={() => {
              if (index > 0) update({ lesson: availableLessons[index - 1].id });
            }}
            onNextGuide={nextGuide}
            setup={setup}
          />
        ) : (
          <section className="guide-bill-services" role="status">
            <ReceiptText size={20} aria-hidden="true" />
            <div>
              <strong>{t("Coming soon", "Bientôt disponible")}</strong>
              <p>
                {t(
                  "This bill payment category will be available here once launched. You can continue with another available category.",
                  "Cette catégorie de facturation sera disponible ici après son lancement. Vous pouvez utiliser une autre catégorie disponible.",
                )}
              </p>
            </div>
          </section>
        )}
      </div>
      {catalogRequest && (
        <ApiGuidePaymentMethods
          key={catalogRequest.kind || "generic"}
          setup={setup}
          initialKind={catalogRequest.kind}
          onClose={() => setCatalogRequest(undefined)}
        />
      )}
    </div>
  );
}
