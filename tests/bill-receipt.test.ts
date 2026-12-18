import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import { buildBillReceipt, billReceiptHtml } from "../src/lib/bill-receipt";
import { billReceiptPdf } from "../src/lib/bill-receipt-pdf";

const transaction = {
  id: 18,
  reference: "TEST-SALE-18",
  status: "COMPLETED",
  currency: "USD",
  grossAmount: 10.3,
  allFees: 0.3,
  createdAt: "2026-12-18T12:00:00Z",
  receipt: {
    status: "COMPLETED",
    canGenerateDocument: true,
    payload: {
      billProductName: "SNEL Goma",
      accountNumber: "00001234567",
      amount: 10,
      allFees: 0.3,
      grossAmount: 10.3,
      currency: "USD",
      tokens: ["00001234567890123456"],
      kwh: 50,
    },
  },
};
test("bill receipts require backend document permission, matching identity and both completed statuses", () => {
  assert.ok(buildBillReceipt(transaction, 18, "fr"));
  assert.equal(buildBillReceipt(transaction, 19, "fr"), undefined);
  for (const status of ["PROCESSING", "FAILED", "FUNDED"]) {
    assert.equal(buildBillReceipt({ ...transaction, status }, 18, "en"), undefined);
    assert.equal(
      buildBillReceipt({ ...transaction, receipt: { ...transaction.receipt, status } }, 18, "en"),
      undefined,
    );
  }
  for (const canGenerateDocument of [false, undefined, "true"])
    assert.equal(
      buildBillReceipt(
        { ...transaction, receipt: { ...transaction.receipt, canGenerateDocument } },
        18,
        "en",
      ),
      undefined,
    );
});
test("receipt money uses settled snapshots and keeps tokens and account numbers exact", () => {
  const receipt = buildBillReceipt(transaction, 18, "fr", {
    quote: { totalToPay: 999, totalToPayCurrency: "EUR" },
  })!;
  assert.equal(receipt.total, "10,30 USD");
  assert.equal(receipt.rows.find((row) => row.label === "Compte du client")?.value, "00001234567");
  assert.equal(receipt.rows.find((row) => row.token)?.value, "0000 1234 5678 9012 3456");
  assert.equal(receipt.rows.find((row) => row.label === "Frais")?.value, "0,30 USD");
  const mismatch = buildBillReceipt(
    {
      ...transaction,
      receipt: { ...transaction.receipt, payload: { ...transaction.receipt.payload, amount: 8 } },
    },
    18,
    "en",
  )!;
  assert.equal(
    mismatch.rows.some((row) => row.label === "Fees" || row.label === "Service amount"),
    false,
  );
});
test("water invoices preserve large decimal strings and each original currency", () => {
  const water = buildBillReceipt(
    {
      ...transaction,
      receipt: {
        ...transaction.receipt,
        payload: {
          ...transaction.receipt.payload,
          invoicePayments: {
            paidInvoices: [
              {
                invoiceNumber: "000001",
                invoiceAmount: "9007199254740993.25",
                invoiceCurrency: "CDF",
                previouslyPaidAmount: "0.00",
                amount: "5.12",
                currency: "USD",
              },
            ],
            remainingDebt: "100.00",
          },
        },
      },
    },
    18,
    "en",
  )!;
  assert.equal(
    water.rows.find((row) => row.label === "Invoice total")?.value,
    "9,007,199,254,740,993.25 CDF",
  );
  assert.equal(water.rows.find((row) => row.label === "Invoice payment")?.value, "5.12 USD");
  assert.equal(
    water.rows.some((row) => row.label === "Remaining debt"),
    false,
  );
});
test("receipt previews escape provider content and file names cannot introduce paths", () => {
  const receipt = buildBillReceipt({ ...transaction, reference: "../../TEST/<script>" }, 18, "en", {
    product: '<img src=x onerror="alert(1)">',
  })!;
  const html = billReceiptHtml(receipt);
  assert.ok(html.includes("&lt;img"));
  assert.equal(html.includes("<script>"), false);
  assert.match(receipt.fileName, /^fondeka-receipt-[A-Za-z0-9_-]+-en\.pdf$/);
});
test("PDF export embeds local fonts, keeps French text and paginates long receipts", async () => {
  const receipt = buildBillReceipt(transaction, 18, "fr")!;
  receipt.rows.push(
    ...Array.from({ length: 80 }, (_, index) => ({
      label: `Facture ${index}`,
      value: "Électricité reçue · Déjà payé · 10,30 USD",
    })),
  );
  const [regular, bold] = await Promise.all([
    readFile("public/fonts/receipts/Geist-Regular.ttf"),
    readFile("public/fonts/receipts/Geist-Bold.ttf"),
  ]);
  const bytes = await billReceiptPdf(receipt, regular, bold);
  assert.equal(new TextDecoder().decode(bytes.slice(0, 5)), "%PDF-");
  const document = await PDFDocument.load(bytes);
  assert.ok(document.getPageCount() > 1);
  assert.equal(document.getTitle(), "Fondeka - TEST-SALE-18");
  assert.ok(document.getPages().every((page) => Math.abs(page.getWidth() - 595.28) < 1));
});
