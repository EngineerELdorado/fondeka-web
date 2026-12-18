"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { ArrowUpRight, Coins } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useQuery } from "@/lib/use-query";
import { resellerVisible, type ResellerAccount } from "@/lib/reseller";
import { useWorkspace } from "./workspace-provider";

const discoveryEvent = "fondeka:reseller-discovered";
const discoveredAccounts = new Set<string>();
const discoveryKey = (accountKey: string) => `fondeka:reseller-discovered:v1:${accountKey}`;

function resellerDiscovered(accountKey: string | null) {
  if (!accountKey) return true;
  if (discoveredAccounts.has(accountKey)) return true;
  try {
    return window.localStorage.getItem(discoveryKey(accountKey)) === "true";
  } catch {
    return false;
  }
}

function acknowledgeReseller(accountKey: string | null) {
  if (!accountKey || resellerDiscovered(accountKey)) return;
  discoveredAccounts.add(accountKey);
  try {
    window.localStorage.setItem(discoveryKey(accountKey), "true");
  } catch {
    // Keep the indicator dismissed for this session when storage is unavailable.
  }
  window.dispatchEvent(new Event(discoveryEvent));
}

function subscribeDiscovery(listener: () => void) {
  window.addEventListener(discoveryEvent, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(discoveryEvent, listener);
    window.removeEventListener("storage", listener);
  };
}

export function useResellerVisibility() {
  return useQuery<ResellerAccount>("/customer-api/accounts/my-account");
}

export function useResellerDiscovery() {
  const { data } = useResellerVisibility();
  const { accountKey } = useWorkspace();
  const pathname = usePathname();
  const visible = resellerVisible(data);
  const discovered = useSyncExternalStore(
    subscribeDiscovery,
    () => resellerDiscovered(accountKey),
    () => true,
  );
  useEffect(() => {
    if (visible && pathname.startsWith("/reseller")) acknowledgeReseller(accountKey);
  }, [accountKey, pathname, visible]);
  return {
    visible,
    isNew: visible && !discovered,
    acknowledge: () => acknowledgeReseller(accountKey),
  };
}

function NewResellerBadge() {
  const { t } = useI18n();
  return <span className="reseller-new-badge">{t("New", "Nouveau")}</span>;
}

export function ResellerEntry() {
  const { visible, isNew, acknowledge } = useResellerDiscovery();
  const { t } = useI18n();
  return visible ? (
    <Link className="tool-card" href="/reseller" onClick={acknowledge}>
      <span className="tool-icon mint">
        <Coins size={23} />
      </span>
      <h3 className="reseller-menu-title">
        {t("Reseller", "Revendeur")}
        {isNew && <NewResellerBadge />}
      </h3>
      <p>
        {t(
          "Resell bill products and earn commissions",
          "Revendez des produits de facturation et gagnez des commissions",
        )}
      </p>
      <ArrowUpRight className="tool-arrow" size={20} />
    </Link>
  ) : null;
}
export function ResellerNavigationLink({
  pathname,
  mobile = false,
  onNavigate,
}: {
  pathname: string;
  mobile?: boolean;
  onNavigate?: () => void;
}) {
  const { visible, isNew, acknowledge } = useResellerDiscovery();
  const { t } = useI18n();
  if (!visible) return null;
  const active = pathname.startsWith("/reseller");
  return (
    <Link
      href="/reseller"
      onClick={() => {
        acknowledge();
        onNavigate?.();
      }}
      className={mobile ? "" : `nav-item ${active ? "active" : ""}`}
      aria-current={active ? "page" : undefined}
    >
      <span className={mobile ? "tool-icon mint" : ""}>
        <Coins size={mobile ? 22 : 19} />
      </span>
      {mobile ? (
        <>
          <span>
            <strong className="reseller-menu-title">
              {t("Reseller", "Revendeur")}
              {isNew && <NewResellerBadge />}
            </strong>
            <small>{t("Sales and commissions", "Ventes et commissions")}</small>
          </span>
          <ArrowUpRight size={18} />
        </>
      ) : (
        <>
          <span>{t("Reseller", "Revendeur")}</span>
          {isNew && <NewResellerBadge />}
        </>
      )}
    </Link>
  );
}
