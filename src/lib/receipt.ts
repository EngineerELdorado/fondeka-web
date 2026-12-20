import type { Order } from "./types";
import { orderBuyerFee, orderBuyerTotal } from "./commerce-payments";
import { receiptFields } from "./store-receipt";
export function escapeHtml(value: unknown) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}
function receiptBody(order: Order, language = "en") {
  const fr = language === "fr";
  const buyerFee = orderBuyerFee(order);
  const total = orderBuyerTotal(order);
  const amount = (v: number | undefined, c: string | undefined) =>
    v == null
      ? "—"
      : new Intl.NumberFormat(language, {
          style: "currency",
          currency: c || order.totalCurrency,
        }).format(v);
  return [
    fr ? "Reçu" : "Receipt",
    order.reference,
    new Date(order.createdAt).toLocaleString(language),
    order.buyerName || (fr ? "Client de passage" : "Walk-in customer"),
    ...(order.items || []).map(
      (i) =>
        `${i.productName || ""} × ${i.quantity} · ${amount(i.totalAmount ?? i.lineTotalAmount, i.totalCurrency ?? i.lineTotalCurrency)}`,
    ),
    order.commerceSubtotalAmount != null
      ? `${fr ? "Sous-total des produits" : "Product subtotal"}: ${amount(order.commerceSubtotalAmount, order.paymentCurrency || order.totalCurrency)}`
      : "",
    order.discount
      ? `${fr ? "Avant remise" : "Before discount"}: ${amount(order.subtotalBeforeDiscountAmount, order.discountCurrency)}\n${fr ? "Remise" : "Discount"}: ${amount(order.discountAmount, order.discountCurrency)} · ${order.discount.reason}`
      : "",
    buyerFee != null
      ? `${fr ? "Frais ajoutés au total" : "Fees added to buyer total"}: ${amount(buyerFee, order.feeCurrency || order.paymentCurrency || order.totalCurrency)}`
      : "",
    `Total: ${amount(total.amount, total.currency)}`,
    `${fr ? "Payé" : "Paid"}: ${amount(order.amountPaid, order.amountPaidCurrency)}`,
    `${fr ? "Solde dû" : "Balance due"}: ${amount(order.balanceDue ?? order.outstandingAmount, order.balanceDueCurrency ?? order.outstandingCurrency)}`,
    order.paymentDueDate ? `${fr ? "Échéance" : "Due date"}: ${order.paymentDueDate}` : "",
    ...(order.payments || []).flatMap((payment) => [
      `${fr ? "Paiement reçu" : "Payment received"}: ${amount(payment.amount, payment.currency)} · ${payment.method} · ${new Date(payment.receivedAt).toLocaleString(language)}`,
      payment.reference ? `${fr ? "Référence" : "Reference"}: ${payment.reference}` : "",
    ]),
    order.posPaymentStatus || order.status,
  ]
    .filter(Boolean)
    .join("\n");
}
export function receiptText(order: Order, language = "en") {
  return [
    order.storeName || "Fondeka",
    ...receiptFields(order.storeReceiptFields).map((field) => `${field.label}: ${field.value}`),
    receiptBody(order, language),
  ].join("\n");
}
export function receiptHtml(order: Order, language = "en") {
  const fields = receiptFields(order.storeReceiptFields)
    .map(
      (field) =>
        `<div><dt>${escapeHtml(field.label)}</dt><dd>${escapeHtml(field.value)}</dd></div>`,
    )
    .join("");
  return `<!doctype html><html lang="${language === "fr" ? "fr" : "en"}"><meta charset="utf-8"><title>${escapeHtml(order.reference)}</title><style>body{font:15px system-ui;max-width:640px;margin:40px auto;padding:20px;color:#172431}pre{font:inherit;white-space:pre-wrap;line-height:1.8}h1{font-size:24px}dl{margin:0 0 24px}dl div{display:flex;gap:8px;align-items:baseline}dt{font-weight:600;flex-shrink:0}dt:after{content:':' }dd{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}</style><h1>${escapeHtml(order.storeName || "Fondeka")}</h1>${fields ? `<dl>${fields}</dl>` : ""}<pre>${escapeHtml(receiptBody(order, language))}</pre></html>`;
}
