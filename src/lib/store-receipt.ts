export type ReceiptField = { label: string; value: string };
export const receiptFieldLimits = { count: 12, label: 64, value: 512 } as const;

export function receiptFields(value: unknown): ReceiptField[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((field) => field && typeof field.label === "string" && typeof field.value === "string")
    .map((field) => ({ label: field.label.trim(), value: field.value.trim() }))
    .filter((field) => field.label && field.value)
    .slice(0, receiptFieldLimits.count);
}

export function receiptFieldsInput(value: ReceiptField[]): ReceiptField[] {
  const fields = value
    .map((field) => ({ label: field.label.trim(), value: field.value.trim() }))
    .filter((field) => field.label || field.value);
  if (
    fields.length > receiptFieldLimits.count ||
    fields.some(
      (field) =>
        !field.label ||
        !field.value ||
        field.label.length > receiptFieldLimits.label ||
        field.value.length > receiptFieldLimits.value,
    )
  )
    throw new Error("INVALID_RECEIPT_FIELDS");
  return fields;
}
