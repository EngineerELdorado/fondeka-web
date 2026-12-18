"use client";
import Link from "next/link";
import { ArrowUpRight, Coins } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useQuery } from "@/lib/use-query";
import { resellerVisible, type ResellerAccount } from "@/lib/reseller";
export function useResellerVisibility() {
  return useQuery<ResellerAccount>("/customer-api/accounts/my-account");
}
export function ResellerEntry() {
  const { data } = useResellerVisibility();
  const { t } = useI18n();
  return resellerVisible(data) ? (
    <Link className="tool-card" href="/reseller">
      <span className="tool-icon mint">
        <Coins size={23} />
      </span>
      <h3>{t("Reseller", "Revendeur")}</h3>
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
  const { data } = useResellerVisibility();
  const { t } = useI18n();
  if (!resellerVisible(data)) return null;
  const active = pathname.startsWith("/reseller");
  return (
    <Link
      href="/reseller"
      onClick={onNavigate}
      className={mobile ? "" : `nav-item ${active ? "active" : ""}`}
      aria-current={active ? "page" : undefined}
    >
      <span className={mobile ? "tool-icon mint" : ""}>
        <Coins size={mobile ? 22 : 19} />
      </span>
      {mobile ? (
        <>
          <span>
            <strong>{t("Reseller", "Revendeur")}</strong>
            <small>{t("Sales and commissions", "Ventes et commissions")}</small>
          </span>
          <ArrowUpRight size={18} />
        </>
      ) : (
        <span>{t("Reseller", "Revendeur")}</span>
      )}
    </Link>
  );
}
