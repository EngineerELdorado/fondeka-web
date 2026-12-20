"use client";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { receiptFields, receiptFieldLimits, type ReceiptField } from "@/lib/store-receipt";

export function StoreReceiptFields({
  name,
  value,
  onChange,
  disabled = false,
}: {
  name: string;
  value: ReceiptField[];
  onChange: (fields: ReceiptField[]) => void;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  const preview = receiptFields(value);
  function move(index: number, delta: number) {
    const next = [...value];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    onChange(next);
  }
  return (
    <section className="form-section receipt-settings">
      <h3>{t("Receipt details", "Informations sur les reçus")}</h3>
      <p className="muted">
        {t(
          "Add the details to display below your store name on receipts, in this order.",
          "Ajoutez les informations à afficher sous le nom de votre boutique sur les reçus, dans cet ordre.",
        )}
      </p>
      {value.map((field, index) => (
        <fieldset className="receipt-field-row" key={index} disabled={disabled}>
          <legend>{t(`Detail ${index + 1}`, `Information ${index + 1}`)}</legend>
          <div className="form-grid">
            <label>
              {t("Label", "Libellé")}
              <input
                aria-label={t("Label", "Libellé")}
                value={field.label}
                maxLength={receiptFieldLimits.label}
                placeholder="RCCM, ID NAT…"
                onChange={(event) =>
                  onChange(
                    value.map((item, i) =>
                      i === index ? { ...item, label: event.target.value } : item,
                    ),
                  )
                }
              />
            </label>
            <label>
              {t("Value", "Valeur")}
              <textarea
                aria-label={t("Value", "Valeur")}
                value={field.value}
                rows={2}
                maxLength={receiptFieldLimits.value}
                placeholder={t(
                  "Registration number, address…",
                  "Numéro d’immatriculation, adresse…",
                )}
                onChange={(event) =>
                  onChange(
                    value.map((item, i) =>
                      i === index ? { ...item, value: event.target.value } : item,
                    ),
                  )
                }
              />
            </label>
          </div>
          <div className="receipt-field-actions">
            <button
              type="button"
              className="icon-button"
              disabled={index === 0}
              onClick={() => move(index, -1)}
              aria-label={t("Move up", "Monter")}
            >
              <ArrowUp size={17} />
            </button>
            <button
              type="button"
              className="icon-button"
              disabled={index === value.length - 1}
              onClick={() => move(index, 1)}
              aria-label={t("Move down", "Descendre")}
            >
              <ArrowDown size={17} />
            </button>
            <button
              type="button"
              className="text-button danger-text"
              onClick={() => onChange(value.filter((_, i) => i !== index))}
            >
              <Trash2 size={16} />
              {t("Remove", "Retirer")}
            </button>
          </div>
        </fieldset>
      ))}
      <button
        type="button"
        className="button secondary"
        disabled={disabled || value.length >= receiptFieldLimits.count}
        onClick={() => onChange([...value, { label: "", value: "" }])}
      >
        <Plus size={17} />
        {t("Add receipt detail", "Ajouter une information")}
      </button>
      <details className="receipt-settings-preview">
        <summary>{t("Receipt header preview", "Aperçu de l’en-tête du reçu")}</summary>
        <strong>{name || t("Store name", "Nom de la boutique")}</strong>
        {preview.map((field, index) => (
          <p key={index}>
            <b>{field.label} :</b> {field.value}
          </p>
        ))}
      </details>
    </section>
  );
}
