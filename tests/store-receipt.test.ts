import test from "node:test";
import assert from "node:assert/strict";
import { receiptFields, receiptFieldsInput } from "../src/lib/store-receipt";
import { receiptHtml, receiptText } from "../src/lib/receipt";
import { storeEditInput, storeUpdateInput } from "../src/lib/commerce";
import type { Order, Store } from "../src/lib/types";

const fields = [
  { label: "RCCM", value: "CD/KIN/00123" },
  { label: "Adresse", value: "12 avenue du Commerce\nKinshasa" },
];
test("receipt fields preserve order and leading zeroes, and require complete bounded pairs", () => {
  assert.deepEqual(receiptFieldsInput([...fields, { label: " ", value: " " }]), fields);
  assert.deepEqual(receiptFieldsInput([{ label: " ID NAT ", value: " 00012 " }]), [
    { label: "ID NAT", value: "00012" },
  ]);
  for (const invalid of [
    [{ label: "RCCM", value: "" }],
    [{ label: "", value: "number" }],
    [{ label: "a".repeat(65), value: "v" }],
    [{ label: "a", value: "v".repeat(513) }],
    Array(13).fill(fields[0]),
  ])
    assert.throws(() => receiptFieldsInput(invalid), /INVALID_RECEIPT_FIELDS/);
  assert.deepEqual(receiptFields(undefined), []);
});
test("receipt exports place configured plain-text details directly under the store name", () => {
  const order = {
    storeName: "Boutique <demo>",
    reference: "TEST-01",
    createdAt: "2026-12-20T12:00:00Z",
    totalAmount: 10,
    totalCurrency: "USD",
    status: "COMPLETED",
    storeReceiptFields: [...fields, { label: "<script>", value: '<img src=x onerror="alert(1)">' }],
  } as Order;
  const text = receiptText(order, "fr");
  assert.ok(
    text.startsWith(
      "Boutique <demo>\nRCCM: CD/KIN/00123\nAdresse: 12 avenue du Commerce\nKinshasa\n",
    ),
  );
  const html = receiptHtml(order, "fr");
  assert.ok(html.includes("<h1>Boutique &lt;demo&gt;</h1><dl><div><dt>RCCM</dt>"));
  assert.ok(html.includes("&lt;img src=x"));
  assert.ok(!html.includes("<script>"));
  assert.ok(!html.includes("<img src=x"));
});
test("unrelated store edits preserve fresh receipt configuration while explicit clearing and reordering apply", () => {
  const store = {
    id: 1,
    name: "Shop",
    description: "Goods",
    defaultCurrency: "USD",
    countryCode: "CD",
    receiptFields: fields,
  } as Store;
  const latest = { ...store, receiptFields: [{ label: "RCCM", value: "NEW" }] };
  const draft = { ...storeUpdateInput(store), name: "New name" } as Parameters<
    typeof storeEditInput
  >[2];
  assert.deepEqual(storeEditInput(store, latest, draft).receiptFields, latest.receiptFields);
  assert.deepEqual(
    storeEditInput(store, latest, { ...draft, receiptFields: [] }).receiptFields,
    [],
  );
  assert.deepEqual(
    storeEditInput(store, latest, { ...draft, receiptFields: [...fields].reverse() }).receiptFields,
    [...fields].reverse(),
  );
});
