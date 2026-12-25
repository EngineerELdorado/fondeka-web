"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  BookOpen,
  Check,
  ChevronDown,
  Coins,
  ListFilter,
  Phone,
  Smartphone,
  Tv,
  Wifi,
  Zap,
  type LucideIcon,
} from "lucide-react";
import {
  apiGuideMenuItems,
  guideMenuGroupForTrack,
  guideTrack,
  type GuideCatalogGroup,
  type GuideLessonGroup,
  type GuideMenuGroup,
  type GuideTrack,
} from "@/lib/api-guide-content";
import { businessApiTopic } from "@/lib/business-api-docs";
import { apiGuideAvailable, guideLessonAvailable } from "@/lib/api-guide-availability";
import type { BillPaymentApiAvailability } from "@/lib/types";
import type { ApiPaymentKind } from "@/lib/api-catalog";
import { useI18n } from "@/lib/i18n";

function GuideMenuSection({
  group,
  current,
  currentGroup,
  renderGuide,
  onOpenCatalog,
  billPaymentsApiReady,
}: {
  group: GuideCatalogGroup;
  current: string;
  currentGroup?: GuideMenuGroup["id"];
  renderGuide: (id: GuideTrack["id"], group?: GuideMenuGroup["id"]) => ReactNode;
  onOpenCatalog: (kind?: ApiPaymentKind) => void;
  billPaymentsApiReady: boolean;
}) {
  const { language, t } = useI18n();
  const active = group.id === currentGroup;
  const defaultOpen =
    active || (group.id === "mobile-money" && ["overview", "quickstart"].includes(current));
  const [open, setOpen] = useState(defaultOpen);
  const upcoming = group.children.every(
    (item) => !apiGuideAvailable(item.id, billPaymentsApiReady),
  );
  const Icon = group.id === "mobile-money" ? Smartphone : Coins;
  useEffect(() => {
    setOpen(defaultOpen);
  }, [current, defaultOpen]);
  return (
    <details
      className="guide-menu-group"
      data-guide-tone={group.tone}
      data-active={active}
      open={open}
      onToggle={(event) => {
        if (event.target === event.currentTarget) setOpen(event.currentTarget.open);
      }}
    >
      <summary>
        <span className="guide-nav-icon">
          <Icon size={16} aria-hidden="true" />
        </span>
        <span className="guide-menu-group-copy">
          <strong>{group.title[language === "fr" ? 1 : 0]}</strong>
          {upcoming && (
            <small className="guide-menu-soon">{t("Coming soon", "Bientôt disponible")}</small>
          )}
        </span>
        <ChevronDown size={14} className="guide-menu-chevron" aria-hidden="true" />
      </summary>
      <div className="guide-menu-children">
        {group.children.map((item) => renderGuide(item.id, group.id))}
      </div>
      {group.catalogKind && (
        <details className="guide-menu-reference">
          <summary>
            <BookOpen size={15} aria-hidden="true" />
            <span>{t("Reference", "Référence")}</span>
            <ChevronDown size={14} className="guide-menu-chevron" aria-hidden="true" />
          </summary>
          <ul className="guide-menu-lessons">
            <li>
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => onOpenCatalog(group.catalogKind)}
              >
                <span>{t("Available payment methods", "Moyens de paiement disponibles")}</span>
              </button>
            </li>
          </ul>
        </details>
      )}
    </details>
  );
}

const actionIcons = { electricity: Zap, tv: Tv, airtime: Phone, data: Wifi };

function GuideLessonMenu({
  group,
  icon: GroupIcon,
  current,
  currentGroup,
  currentLesson,
  completed,
  onSelect,
  available,
  availability,
  renderGuide,
}: {
  group: GuideLessonGroup;
  icon: LucideIcon;
  current: string;
  currentGroup?: GuideMenuGroup["id"];
  currentLesson: string;
  completed: string[];
  onSelect: (id: string, lesson?: string, group?: GuideMenuGroup["id"]) => void;
  available: boolean;
  availability: BillPaymentApiAvailability;
  renderGuide: (id: GuideTrack["id"], group?: GuideMenuGroup["id"]) => ReactNode;
}) {
  const { language, t } = useI18n();
  const { track } = group;
  const active = currentGroup === group.id;
  const referenceActive =
    current === track.id && group.reference.some((lesson) => lesson.id === currentLesson);
  const [open, setOpen] = useState(active);
  const [referenceOpen, setReferenceOpen] = useState(referenceActive);
  const referenceList = useRef<HTMLUListElement>(null);
  useEffect(() => {
    setOpen(active);
    if (referenceActive) setReferenceOpen(true);
  }, [active, currentLesson, referenceActive]);
  useEffect(() => {
    if (!referenceActive || !open || !referenceOpen) return;
    const list = referenceList.current;
    const selected = list?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!list || !selected) return;
    if (selected.offsetTop < list.scrollTop) list.scrollTop = selected.offsetTop;
    else if (selected.offsetTop + selected.offsetHeight > list.scrollTop + list.clientHeight)
      list.scrollTop = selected.offsetTop + selected.offsetHeight - list.clientHeight;
  }, [referenceActive, currentLesson, open, referenceOpen]);
  return (
    <details
      className="guide-menu-group"
      data-guide-tone={track.tone}
      data-active={active}
      open={open}
      onToggle={(event) => {
        if (event.target === event.currentTarget) setOpen(event.currentTarget.open);
      }}
    >
      <summary>
        <span className="guide-nav-icon">
          <GroupIcon size={16} aria-hidden="true" />
        </span>
        <span className="guide-menu-group-copy">
          <strong>{track.title[language === "fr" ? 1 : 0]}</strong>
          {!available && (
            <small className="guide-menu-soon">{t("Coming soon", "Bientôt disponible")}</small>
          )}
        </span>
        <ChevronDown size={14} className="guide-menu-chevron" aria-hidden="true" />
      </summary>
      <div className="guide-menu-actions">
        {group.actions.map((item) => {
          const enabled = guideLessonAvailable(track.id, item, availability);
          const done = enabled && completed.includes(`${track.id}:${item.id}`);
          const Icon = actionIcons[item.icon];
          return (
            <button
              type="button"
              key={item.id}
              disabled={!enabled}
              aria-current={
                enabled && current === track.id && currentLesson === item.id ? "step" : undefined
              }
              onClick={() => onSelect(track.id, item.id)}
            >
              <span className={`guide-nav-icon${done ? " complete" : ""}`}>
                <Icon size={15} aria-hidden="true" />
                {done && <Check size={9} className="guide-nav-complete-mark" aria-hidden="true" />}
              </span>
              <span>
                {item.title[language === "fr" ? 1 : 0]}
                {!enabled && (
                  <small className="guide-menu-soon">
                    {t("Coming soon", "Bientôt disponible")}
                  </small>
                )}
              </span>
              {done && <span className="sr-only">{t("Completed", "Terminé")}</span>}
            </button>
          );
        })}
        {renderGuide("webhooks", group.id)}
      </div>
      <details
        className="guide-menu-reference"
        data-active={referenceActive}
        open={referenceOpen}
        onToggle={(event) => setReferenceOpen(event.currentTarget.open)}
      >
        <summary>
          <BookOpen size={15} aria-hidden="true" />
          <span>{t("Reference", "Référence")}</span>
          <ChevronDown size={14} className="guide-menu-chevron" aria-hidden="true" />
        </summary>
        <ul
          ref={referenceList}
          className="guide-menu-lessons"
          aria-label={`${group.title[language === "fr" ? 1 : 0]} · ${t("Reference", "Référence")}`}
        >
          {group.reference.map((lesson) => {
            const enabled = guideLessonAvailable(track.id, lesson, availability);
            const done = enabled && completed.includes(`${track.id}:${lesson.id}`);
            return (
              <li key={lesson.id}>
                <button
                  type="button"
                  disabled={!enabled}
                  aria-current={
                    enabled && referenceActive && currentLesson === lesson.id ? "step" : undefined
                  }
                  onClick={() => onSelect(track.id, lesson.id)}
                >
                  <span>{lesson.title[language === "fr" ? 1 : 0]}</span>
                  {done && <Check size={13} aria-label={t("Completed", "Terminé")} />}
                </button>
              </li>
            );
          })}
        </ul>
      </details>
    </details>
  );
}

export function ApiGuideNavigation({
  current,
  currentGroup: requestedGroup,
  currentLesson,
  completed,
  onSelect,
  onOpenCatalog,
  icons,
  billPaymentsApiReady,
  billPaymentsApiAvailability,
}: {
  current: string;
  currentGroup?: GuideMenuGroup["id"];
  currentLesson: string;
  completed: string[];
  onSelect: (id: string, lesson?: string, group?: GuideMenuGroup["id"]) => void;
  onOpenCatalog: (kind?: ApiPaymentKind) => void;
  icons: Record<GuideTrack["icon"], LucideIcon>;
  billPaymentsApiReady: boolean;
  billPaymentsApiAvailability: BillPaymentApiAvailability;
}) {
  const { language, t } = useI18n();
  const currentGroup = guideMenuGroupForTrack(current, requestedGroup);
  function renderGuide(id: GuideTrack["id"], group?: GuideMenuGroup["id"]) {
    const item = guideTrack(id);
    const available =
      apiGuideAvailable(id, billPaymentsApiReady) && (group !== "bills" || billPaymentsApiReady);
    const Icon = icons[item.icon];
    const count = item.lessons.filter((step) => completed.includes(`${item.id}:${step.id}`)).length;
    const done = available && count === item.lessons.length;
    return (
      <button
        type="button"
        key={item.id}
        disabled={!available}
        data-guide-tone={item.tone}
        aria-current={
          item.id === current && (!group || group === currentGroup) ? "page" : undefined
        }
        onClick={() => {
          if (available) onSelect(item.id, undefined, group);
        }}
      >
        <span className={`guide-nav-icon ${done ? "complete" : ""}`}>
          <Icon size={16} aria-hidden="true" />
          {done && <Check size={9} className="guide-nav-complete-mark" aria-hidden="true" />}
        </span>
        <span>
          {businessApiTopic(item.id)[language]}
          <small>
            {available
              ? `${count} / ${item.lessons.length}`
              : t("Coming soon", "Bientôt disponible")}
          </small>
        </span>
        {done && <span className="sr-only">{t("Completed", "Terminé")}</span>}
      </button>
    );
  }
  return (
    <nav className="guide-path-nav" aria-label={t("Integration guides", "Guides d’intégration")}>
      {apiGuideMenuItems.map((item) =>
        item.kind === "guide" ? (
          renderGuide(item.id)
        ) : item.kind === "catalog" ? (
          <button
            key={item.id}
            type="button"
            data-guide-tone="teal"
            aria-haspopup="dialog"
            onClick={() => onOpenCatalog()}
          >
            <span className="guide-nav-icon">
              <ListFilter size={16} aria-hidden="true" />
            </span>
            <span>{item.title[language === "fr" ? 1 : 0]}</span>
          </button>
        ) : "track" in item ? (
          <GuideLessonMenu
            key={item.id}
            group={item}
            icon={icons[item.track.icon]}
            current={current}
            currentGroup={currentGroup}
            currentLesson={currentLesson}
            completed={completed}
            onSelect={onSelect}
            available={apiGuideAvailable(item.track.id, billPaymentsApiReady)}
            availability={billPaymentsApiAvailability}
            renderGuide={renderGuide}
          />
        ) : (
          <GuideMenuSection
            key={item.id}
            group={item}
            current={current}
            currentGroup={currentGroup}
            renderGuide={renderGuide}
            onOpenCatalog={onOpenCatalog}
            billPaymentsApiReady={billPaymentsApiReady}
          />
        ),
      )}
    </nav>
  );
}
