"use client";

import { paymentCopy } from "@/lib/business-tools-ui";
import { usePaymentLanguage } from "@/lib/use-payment-language";

export function MobileMoneyPhoneInput({
  value,
  onChange,
  disabled = false,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const t = paymentCopy(usePaymentLanguage());
  return (
    <label className="activation-method-details">
      {t.phone}
      <input
        type="tel"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        required
        maxLength={254}
        autoComplete="tel"
        placeholder={t.phoneHint}
      />
    </label>
  );
}
