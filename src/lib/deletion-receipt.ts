export type DeletionReceipt = {
  storeId: number;
  deleted: true;
  status: "VOIDED";
  id?: string;
  reference?: string;
};

export function confirmedDeletion(
  value: unknown,
  storeId: number,
  expected: { id?: string; reference?: string },
): DeletionReceipt {
  const receipt = value as DeletionReceipt;
  if (
    !receipt ||
    receipt.storeId !== storeId ||
    receipt.deleted !== true ||
    receipt.status !== "VOIDED" ||
    (!expected.id && !expected.reference) ||
    (expected.id !== undefined && receipt.id !== expected.id) ||
    (expected.reference !== undefined && receipt.reference !== expected.reference)
  )
    throw new Error("The deletion could not be confirmed. Retry the same request.");
  return receipt;
}
