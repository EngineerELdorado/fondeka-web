import test from "node:test";
import assert from "node:assert/strict";
import { confirmedDeletion } from "../src/lib/deletion-receipt";

test("sale and expense deletion confirmations need no deleted record contents", () => {
  const sale = { storeId: 5, reference: "POS-1", status: "VOIDED", deleted: true };
  assert.equal(confirmedDeletion(sale, 5, { reference: "POS-1" }), sale);
  const expense = { storeId: 5, id: "expense-id", status: "VOIDED", deleted: true };
  assert.equal(confirmedDeletion(expense, 5, { id: "expense-id" }), expense);
});
test("an unrelated or unsuccessful deletion cannot clear a saved command", () => {
  const sale = { storeId: 5, reference: "POS-1", status: "VOIDED", deleted: true };
  for (const value of [
    null,
    { ...sale, storeId: 6 },
    { ...sale, reference: "POS-2" },
    { ...sale, deleted: false },
    { ...sale, status: "PAID" },
  ]) {
    assert.throws(() => confirmedDeletion(value, 5, { reference: "POS-1" }));
  }
  assert.throws(() => confirmedDeletion(sale, 5, {}));
  assert.throws(() => confirmedDeletion({ ...sale, id: "wrong" }, 5, { id: "expense-id" }));
});
