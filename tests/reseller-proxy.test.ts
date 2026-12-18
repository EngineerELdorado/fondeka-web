import test from "node:test";
import assert from "node:assert/strict";
import { allowedProxyRoute } from "../src/lib/proxy-policy";
test("reseller and bill sale proxy routes allow only the customer contract methods", () => {
  const cases: [string, string][] = [
    ["resellers/me", "GET"],
    ["resellers/onboarding", "GET"],
    ["resellers/rewards", "GET"],
    ["resellers/entries", "GET"],
    ["resellers/enroll", "POST"],
    ["resellers/redeem", "POST"],
    ["resellers/enrollment-payment-methods", "GET"],
    ["resellers/enrollment-payments", "POST"],
    ["resellers/enrollment-payments/current", "GET"],
    ["resellers/enrollment-payments/42", "GET"],
    ["bill-products", "GET"],
    ["bill-products/12/offers", "GET"],
    ["bill-products/offers/5/options", "GET"],
    ["bill-payments/bill-products/12/provinces", "GET"],
    ["bill-payments/bill-products/12/accounts/099000000000", "GET"],
    ["bill-payments/bill-products/12/pay", "POST"],
  ];
  for (const [path, verb] of cases)
    for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE"])
      assert.equal(
        allowedProxyRoute(`customer-api/${path}`, method),
        method === verb,
        `${method} ${path}`,
      );
  for (const path of [
    "resellers/approve",
    "resellers/42",
    "resellers/enrollment-payments/42/extra",
    "bill-payments/bill-products/12/accounts/..",
    "bill-payments/bill-products/12/accounts/../../accounts/my-account",
    "bill-products/12/delete",
  ])
    for (const method of ["GET", "POST"])
      assert.equal(allowedProxyRoute(`customer-api/${path}`, method), false);
});
