"use client";
import { Search } from "lucide-react";
import { useI18n } from "@/lib/i18n";

export function CustomerSearch({
  value,
  onChange,
  disabled = false,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  return (
    <label className="customer-search">
      <span className="sr-only">{t("Search customers", "Rechercher un client")}</span>
      <Search size={18} aria-hidden="true" />
      <input
        type="search"
        value={value}
        maxLength={180}
        disabled={disabled}
        placeholder={t("Name, email or phone", "Nom, e-mail ou téléphone")}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.preventDefault();
        }}
      />
    </label>
  );
}
