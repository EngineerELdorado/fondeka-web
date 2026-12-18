import test from "node:test";
import assert from "node:assert/strict";
import {
  canEnroll,
  canFund,
  cents,
  fundingResolved,
  generation,
  parseOnboarding,
  parseSummary,
  products,
  resellerVisible,
  type Onboarding,
} from "../src/lib/reseller";
import {
  fundingQuote,
  quoteFingerprint,
  requireFreshQuote,
  resellerQuotePath,
  resellerBankTransfer,
} from "../src/lib/reseller-payments";
import type { OperationRecord } from "../src/lib/reseller-operation";
import type { PaymentSelection } from "../src/lib/business-tools";
const preview: Onboarding = {
  accountId: 7,
  reseller: false,
  programEnabled: true,
  canEnroll: false,
  enrollmentGeneration: 2,
  requirements: {
    version: 3,
    selfServiceEnabled: true,
    prefundingAmount: 100,
    prefundingCurrency: "USD",
  },
  walletBalance: 2000,
  remainingPrefunding: 100,
  blockingReasons: ["PREFUNDING_REQUIRED"],
  billProducts: [],
};
const payment: PaymentSelection = {
  id: 8,
  currency: "USD",
  feeApplicationMode: "EXCLUSIVE",
  networkId: 2,
};
const bankAttempt: OperationRecord = {
  version: 1,
  kind: "fund",
  path: "/customer-api/resellers/enrollment-payments?countryCode=CD",
  createdAt: "2026-12-18T10:00:00Z",
  body: {},
  transactionId: 17,
  result: {
    transactionId: 17,
    transactionReference: "ORIGINAL-BANK-17",
    paymentStatus: "PROCESSING",
    enrollmentStatus: "PENDING",
  },
  context: {
    method: {
      type: "BANK",
      bankName: "Example bank",
      bankAccountName: "Example holder",
      bankAccountNumber: "TEST-ACCOUNT",
      bankInstructions: "Default instructions",
      bankInstructionsEn: "Include the reference",
      bankInstructionsFr: "Indiquez la référence",
    },
    quote: {
      netAmount: 100,
      netAmountCurrency: "USD",
      totalToPay: 92.5,
      totalToPayCurrency: "EUR",
    },
  },
};
test("bank funding instructions survive recovery with the original transfer amount, currency and reference", () => {
  const recovered = JSON.parse(JSON.stringify(bankAttempt));
  assert.deepEqual(resellerBankTransfer(recovered, "fr"), {
    bankName: "Example bank",
    accountName: "Example holder",
    accountNumber: "TEST-ACCOUNT",
    instructions: "Indiquez la référence",
    reference: "ORIGINAL-BANK-17",
    amount: { value: 92.5, currency: "EUR" },
  });
  assert.equal(resellerBankTransfer(recovered, "en")?.instructions, "Include the reference");
  recovered.context.method.bankInstructionsEn = "";
  assert.equal(resellerBankTransfer(recovered, "en")?.instructions, "Default instructions");
});
test("bank instructions do not invite transfers for unacknowledged, rejected or terminal payments", () => {
  assert.equal(resellerBankTransfer({ ...bankAttempt, transactionId: undefined }, "en"), undefined);
  assert.equal(resellerBankTransfer({ ...bankAttempt, rejected: true }, "en"), undefined);
  for (const paymentStatus of ["COMPLETED", "FAILED", "CANCELED", "REFUNDED"]) {
    assert.equal(
      resellerBankTransfer(
        { ...bankAttempt, result: { ...bankAttempt.result, paymentStatus } },
        "en",
      ),
      undefined,
    );
  }
  assert.equal(resellerBankTransfer({ ...bankAttempt, kind: "sale" }, "en"), undefined);
  assert.equal(
    resellerBankTransfer({ ...bankAttempt, context: { method: { type: "CRYPTO" } } }, "en"),
    undefined,
  );
});
test("reseller visibility is explicit and independent of paid business tools", () => {
  assert.equal(resellerVisible({ id: 7, showResellerBusinessTool: true }), true);
  assert.equal(resellerVisible({ id: 7, reseller: true }), false);
  assert.equal(
    resellerVisible({ id: 7, showResellerBusinessTool: true, enableRegulatorMode: true }),
    false,
  );
});
test("a positive stock minimum requires a qualifying new payment even with an existing wallet balance", () => {
  assert.equal(canFund(preview), true);
  assert.equal(canEnroll(preview), false);
  assert.equal(canEnroll({ ...preview, canEnroll: true, blockingReasons: [] }), false);
  assert.equal(
    canFund({ ...preview, blockingReasons: ["SUSPENDED", "PREFUNDING_REQUIRED"] }),
    false,
  );
  const free = {
    ...preview,
    canEnroll: true,
    blockingReasons: [],
    requirements: { ...preview.requirements, prefundingAmount: 0 },
  };
  assert.equal(canEnroll(free), true);
  assert.equal(canFund(free), false);
  assert.equal(canEnroll({ ...free, enrollmentGeneration: -1 }), false);
  assert.equal(generation(undefined), 0);
  assert.equal(generation("2"), 2);
  assert.equal(generation(2.5), undefined);
});
test("backend account identity, requirements and authoritative enrollment generations are validated", () => {
  assert.equal(parseOnboarding(preview, 7).enrollmentGeneration, 2);
  assert.throws(() => parseOnboarding(preview, 8));
  assert.throws(() => parseOnboarding({ ...preview, blockingReasons: null }, 7));
  assert.throws(() =>
    parseOnboarding({ ...preview, requirements: { ...preview.requirements, version: -1 } }, 7),
  );
  assert.throws(() => parseSummary({ accountId: 8 }, 7));
});
test("commission product discovery keeps own and invited-purchase eligibility distinct", () => {
  const opportunities = [
    {
      billProductId: 4,
      billProductCode: "SOCODEE",
      displayName: "Socodee",
      percentage: 2,
      basis: "NET_AMOUNT" as const,
      ownPurchaseEligible: false,
      inviteePurchaseEligible: true,
    },
  ];
  assert.equal(products(undefined, { ...preview, billProducts: opportunities }).length, 1);
  const summary = {
    accountId: 7,
    reseller: true,
    earningEnabled: true,
    pointsByCurrency: [],
    billProducts: [
      { ...opportunities[0], eligible: true },
      { ...opportunities[0], billProductId: 5, eligible: false },
    ],
  };
  const list = products(summary, { ...preview, reseller: true, billProducts: opportunities });
  assert.equal(list.length, 1);
  assert.equal(list[0].ownPurchaseEligible, false);
});
test("money input and enrollment outcomes never turn unresolved or credited-only states into activation", () => {
  assert.equal(cents("100,25"), 10025);
  assert.equal(cents("1.001"), undefined);
  assert.equal(cents("-1"), undefined);
  assert.equal(fundingResolved({ paymentStatus: "COMPLETED", enrollmentStatus: "PENDING" }), false);
  assert.equal(
    fundingResolved({ paymentStatus: "COMPLETED", enrollmentStatus: "NOT_ACTIVATED" }),
    true,
  );
  assert.equal(
    fundingResolved({ paymentStatus: "COMPLETED", enrollmentStatus: "ACTIVATED" }),
    true,
  );
});
test("stock quotes increase an inclusive collection until its net credit independently meets the minimum", async () => {
  const amounts: number[] = [];
  const result = await fundingQuote(
    async <T>(path: string) => {
      const url = new URL(path, "https://test.invalid");
      const amount = Number(url.searchParams.get("amount"));
      amounts.push(amount);
      assert.equal(url.searchParams.get("action"), "FUND_WALLET");
      assert.equal(url.searchParams.get("networkId"), "2");
      return {
        requestedAmount: amount,
        requestedCurrency: "USD",
        netAmount: amount - 2,
        netAmountCurrency: "USD",
        fees: 2,
        feesCurrency: "USD",
        totalToPay: amount,
        totalToPayCurrency: "USD",
        appliedFeeApplicationMode: "INCLUSIVE",
      } as T;
    },
    100,
    "USD",
    payment,
  );
  assert.deepEqual(amounts, [100, 102]);
  assert.equal(result.netAmount, 100);
});
test("quotes reject unknown credit, wrong currencies, stale review and changed prices", async () => {
  await assert.rejects(() =>
    fundingQuote(
      async <T>() =>
        ({
          requestedAmount: 100,
          requestedCurrency: "USD",
          fees: 2,
          feesCurrency: "USD",
          netAmount: 100,
          netAmountCurrency: "CDF",
          totalToPay: 102,
          totalToPayCurrency: "USD",
        }) as T,
      100,
      "USD",
      payment,
    ),
  );
  const quote = { fees: 2, feesCurrency: "USD", totalToPay: 102, totalToPayCurrency: "USD" };
  assert.throws(() => requireFreshQuote({ at: Date.now() - 61000, value: quote }, quote));
  assert.throws(() =>
    requireFreshQuote({ at: Date.now(), value: quote }, { ...quote, totalToPay: 103 }),
  );
  assert.equal(quoteFingerprint(quote), quoteFingerprint({ ...quote }));
  const url = new URL(
    resellerQuotePath(
      "PAY_TV_SUBSCRIPTION",
      10,
      "USD",
      { ...payment, fiatWalletId: 9 },
      {
        billProductId: 3,
        operationType: "TV_SUBSCRIBE",
        subscriberId: "00123456789012",
        offerCode: "EXACT_CODE",
        optionCode: "NO_OPTION",
      },
    ),
    "https://test.invalid",
  );
  assert.equal(url.searchParams.get("subscriberId"), "00123456789012");
  assert.equal(url.searchParams.get("optionCode"), "NO_OPTION");
  assert.equal(url.searchParams.get("fiatWalletId"), "9");
});
