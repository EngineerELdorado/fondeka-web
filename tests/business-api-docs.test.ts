import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import {
  businessApiDocLink,
  businessApiFiles,
  businessApiTopic,
  businessApiTopics,
} from "../src/lib/business-api-docs";
import { businessDestination } from "../src/lib/business-tools";
import { allowedProxyRoute } from "../src/lib/proxy-policy";
import {
  portalBusinessApiContract,
  portalBusinessApiMarkdown,
} from "../scripts/lib/business-api-publication";

const root = resolve("public/docs/business-api");
const read = (file: string) => readFileSync(resolve(root, file), "utf8");
const spec = JSON.parse(read("openapi.v1.json"));
const release = JSON.parse(read("release.json"));

test("portal publication omits internal IDs from schemas and nested payment examples", () => {
  for (const payment of [
    '{"transactionId":123,"reference":"TX001","refunded":false}',
    '{"reference":"TX001","transactionId":null,"refunded":false}',
    '{"reference":"TX001","refunded":false,"transactionId":null}',
  ]) {
    const source = JSON.stringify(
      {
        properties: {
          reference: { type: "string" },
          transactionId: { type: "integer", nullable: true },
        },
        examples: [JSON.parse(payment), { data: JSON.parse(payment) }],
      },
      null,
      2,
    );
    assert.deepEqual(JSON.parse(portalBusinessApiContract(source)), {
      properties: { reference: { type: "string" } },
      examples: [
        { reference: "TX001", refunded: false },
        { data: { reference: "TX001", refunded: false } },
      ],
    });
    assert.deepEqual(JSON.parse(portalBusinessApiContract(payment)), {
      reference: "TX001",
      refunded: false,
    });
  }
  const unchanged = '{ "reference" : "TX001", "id" : 42, "clientReference" : "order-001" }\n';
  assert.equal(portalBusinessApiContract(unchanged), unchanged);
  for (const file of businessApiFiles) assert.doesNotMatch(read(file), /transactionId/, file);
});

test("published downloads are a complete reviewed release with no extra private files", () => {
  assert.equal(release.version, spec.info.version);
  assert.equal(release.baseUrl, spec.servers[0].url);
  assert.equal(release.apiMajor, "/business-api/v1");
  assert.deepEqual(Object.keys(release.files).sort(), [...businessApiFiles].sort());
  assert.deepEqual(
    readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => resolve(entry.parentPath, entry.name).slice(root.length + 1))
      .sort(),
    [...businessApiFiles, "release.json"].sort(),
  );
  for (const file of businessApiFiles)
    assert.equal(
      createHash("sha256")
        .update(readFileSync(resolve(root, file)))
        .digest("hex"),
      release.files[file],
      file,
    );
});

test("bill HTTP snapshots are compact while webhook snapshots retain the existing envelope", () => {
  const base = "/business-api/v1/businesses/{businessId}/bill-payments";
  const accepted =
    spec.paths[base].post.responses[202].content["*/*"].examples.sandboxAccepted.value;
  assert.equal(accepted.accountNumber, "CUSTOMER-101");
  assert.equal(accepted.billProductCode, "SOCODEE");
  assert.equal(accepted.refunded, false);
  for (const key of Object.keys(accepted))
    assert.ok(Object.hasOwn(spec.components.schemas.BillPayment.properties, key), key);
  for (const key of ["service", "action", "cryptoDetails"])
    assert.equal(Object.hasOwn(spec.components.schemas.BillPayment.properties, key), false);
  assert.equal(spec.paths[`${base}/quote`], undefined);
  assert.equal(spec.components.schemas.PriceQuote, undefined);
  for (const name of ["BusinessApiBillRequest", "BillPayment", "Payment"]) {
    assert.equal(spec.components.schemas[name].properties.billProductCode.type, "string");
    assert.equal(Object.hasOwn(spec.components.schemas[name].properties, "billProductId"), false);
  }
  assert.equal(
    spec.components.schemas.BusinessApiBillWebhookEvent.properties.data.$ref,
    "#/components/schemas/Payment",
  );
  for (const key of ["service", "action", "receipt", "refunded"])
    assert.ok(Object.hasOwn(spec.components.schemas.Payment.properties, key));
  assert.equal(portalBusinessApiContract(read("openapi.v1.json")), read("openapi.v1.json"));
  const formatted = JSON.stringify(spec, null, 2);
  assert.equal(portalBusinessApiContract(formatted), formatted);
});

test("bill discovery and extensions use the common 1.6 contract and retain deprecated compatibility aliases", () => {
  const schemas = spec.components.schemas;
  assert.deepEqual(Object.keys(schemas.ProductSummary.properties).sort(), [
    "category",
    "code",
    "displayName",
    "name",
  ]);
  for (const name of ["code", "name", "category"])
    assert.equal(schemas.ProductSummary.properties[name].enum, undefined);
  for (const name of ["ProductSummary", "Offer", "Option"])
    assert.equal(Object.hasOwn(schemas[name].properties, "id"), false, name);
  const request = schemas.BusinessApiBillRequest;
  assert.deepEqual(request.required, ["accountNumber", "amount", "billProductCode", "currency"]);
  assert.deepEqual(Object.keys(request.properties).sort(), [
    "accountNumber",
    "additionalInfo",
    "amount",
    "billProductCode",
    "currency",
    "maxFee",
    "maxGrossAmount",
    "orderReference",
  ]);
  assert.deepEqual(request.properties.additionalInfo.additionalProperties, {});
  assert.deepEqual(Object.keys(schemas.Account.properties).sort(), [
    "accountNumber",
    "additionalInfo",
    "name",
  ]);
  const base = "/business-api/v1/businesses/{businessId}";
  const actions = spec.paths[`${base}/bill-payments/{reference}/actions`].post;
  assert.deepEqual(actions.requestBody.content["application/json"].examples.reactivate.value, {
    action: "REACTIVATE",
  });
  assert.equal(actions.deprecated, undefined);
  assert.equal(spec.paths[`${base}/bill-payments/{reference}/reactivate`].post.deprecated, true);
  assert.equal(
    spec.paths[`${base}/bill-products/{billProductCode}/payment-methods`].get.deprecated,
    true,
  );
});

test("all published guide, source example and contract links resolve within the bundle", () => {
  for (const topic of businessApiTopics) {
    assert.ok(topic.en && topic.fr);
    for (const match of read(topic.file).matchAll(/\[[^\]]+\]\(([^)\s]+)\)/g)) {
      const link = businessApiDocLink(topic, match[1]);
      assert.ok(link, `${topic.file}: ${match[1]}`);
    }
  }
  const crypto = businessApiTopic("crypto-collection");
  assert.equal(businessApiDocLink(crypto, "../webhooks.md")?.kind, "topic");
  assert.deepEqual(businessApiDocLink(crypto, "../examples/node/webhook.mjs"), {
    kind: "file",
    href: "/docs/business-api/examples/node/webhook.mjs",
  });
  assert.deepEqual(businessApiDocLink(crypto, "../openapi.v1.json"), {
    kind: "file",
    href: "/docs/business-api/openapi.v1.json",
  });
  assert.deepEqual(businessApiDocLink(crypto, "../crypto-sandbox-simulations.md"), {
    kind: "file",
    href: "/docs/business-api/crypto-sandbox-simulations.md",
  });
  for (const match of read("crypto-sandbox-simulations.md").matchAll(/\[[^\]]+\]\(([^)\s]+)\)/g))
    assert.ok(businessApiDocLink(businessApiTopic("testing"), match[1]), match[1]);
});

test("new backend handoff links resolve to published portal documentation", () => {
  const source = [
    "See [errors](errors.md#mobile-money-country-availability) and [admin integration](../admin-mobile-money-api-country-policy.md).",
    "See [credential management](../business-api-credential-management.md#one-active-credential-set-per-account-and-environment).",
    "See the [invoice contract](../mobile-bitcart-invoice-payments.md).",
  ].join("\n");
  const published = portalBusinessApiMarkdown("changelog.md", source);
  assert.doesNotMatch(published, /admin integration|\.\.\//);
  assert.match(published, /errors\.md#mobile-money-country-availability/);
  assert.match(published, /\[credential setup\]\(quickstart\.md\)/);
  assert.match(published, /\[crypto collections\]\(guides\/crypto-collection\.md\)/);
  for (const match of published.matchAll(/\[[^\]]+\]\(([^)\s]+)\)/g))
    assert.ok(businessApiDocLink(businessApiTopic("changelog"), match[1]), match[1]);
  assert.equal(portalBusinessApiMarkdown("changelog.md", published), published);
});

test("bill publication keeps merchant SNEL guidance and receipt documents without administrator instructions", () => {
  const source = [
    "# Bill payments",
    "### Canal+ Rwanda and DRC",
    "Submit the catalogue offer and option codes.",
    "Administrator rollout requires private fulfillment credentials and business_api.bill_payments.television.ready.",
    "### Legacy TV example",
    "Retain the legacy subscription-number flow where applicable.",
    "## SNEL city electricity",
    "Use SNEL_GOMA and keep the original payment reference.",
    "### Administrator activation",
    "Apply private-migration.sql and enable business_api.bill_products.snel_goma.enabled.",
    "## Status, receipts and webhooks",
    "An available original provider PDF may optionally enrich `receipt.providerDocuments` using the [receipt document descriptor contract](../../client-provider-receipt-documents.md).",
  ].join("\n\n");
  for (const ending of ["", "\n\n### Administrator activation\n\nPrivate deployment steps."]) {
    const published = portalBusinessApiMarkdown("guides/bill-payments.md", source + ending);
    assert.match(published, /Use SNEL_GOMA and keep the original payment reference/);
    assert.match(published, /### Legacy TV example/);
    assert.match(published, /## Status, receipts and webhooks/);
    assert.match(published, /receipt\.providerDocuments/);
    assert.doesNotMatch(
      published,
      /Administrator activation|Administrator rollout|private fulfillment|private-migration|business_api\.|Private deployment|client-provider-receipt-documents/,
    );
    assert.equal(portalBusinessApiMarkdown("guides/bill-payments.md", published), published);
  }
  const changelog = portalBusinessApiMarkdown(
    "changelog.md",
    "Canal+ receipts expose providerReference. The Rwanda API opt-in is now discoverable in admin alongside DRC. SNEL uses the existing bill endpoints. Enable each product's Business API opt-in flag and normal availability/readiness controls.",
  );
  assert.match(changelog, /Canal\+ receipts expose providerReference/);
  assert.match(changelog, /SNEL uses the existing bill endpoints/);
  assert.doesNotMatch(changelog, /admin|opt-in flag/);
  assert.equal(portalBusinessApiMarkdown("changelog.md", changelog), changelog);
});

test("Postman bill examples match the published contract and retain distinct idempotent intents", () => {
  const collection = JSON.parse(read("postman.v1.json"));
  const group = collection.item.find((item: { name: string }) => item.name === "Bill payments");
  const paymentUrl = "{{baseUrl}}/business-api/v1/businesses/{{businessId}}/bill-payments";
  const choices = group.item.filter(
    (item: { request: { method: string; url: string } }) =>
      item.request.method === "POST" && item.request.url === paymentUrl,
  );
  const examples =
    spec.paths["/business-api/v1/businesses/{businessId}/bill-payments"].post.requestBody.content[
      "application/json"
    ].examples;
  assert.equal(choices.length, Object.keys(examples).length);
  const names = new Set<string>();
  for (const selection of choices) {
    const name = selection.name.split(" — ").at(-1);
    assert.ok(!names.has(name), name);
    names.add(name);
    assert.ok(
      selection.request.header.some(
        (header: { key: string; value: string }) =>
          header.key === "Idempotency-Key" &&
          header.value === `{{intent}}:createBillPayment:${name}`,
      ),
    );
    assert.deepEqual(JSON.parse(selection.request.body.raw), examples[name].value);
    if (/^tv(?:Renewal|Change)$/.test(name))
      assert.match(selection.request.description, /Legacy TV/);
  }
  for (const name of [
    "snelGOMA",
    "snelBUKAVU",
    "snelKINSHASA",
    "tvRwandaNoOption",
    "tvRwandaWithOption",
    "tvDRCNoOption",
    "tvDRCWithOption",
  ])
    assert.ok(names.has(name), name);
});

test("lookup examples match saved Postman responses and preserve product and account context", () => {
  const operation =
    spec.paths[
      "/business-api/v1/businesses/{businessId}/bill-products/{billProductCode}/account-lookup"
    ].post;
  const examples = operation.responses["200"].content["*/*"].examples;
  assert.deepEqual(Object.keys(examples).sort(), [
    "canalSelection",
    "legacyTv",
    "minimalUtility",
    "snelCity",
    "utilityRequirements",
  ]);
  const collection = JSON.parse(read("postman.v1.json"));
  const lookup = collection.item[0].item.find((item: { request: { url: string } }) =>
    item.request.url.endsWith("/account-lookup"),
  );
  assert.equal(lookup.response.length, Object.keys(examples).length);
  for (const example of Object.values(examples) as {
    summary: string;
    description: string;
    value: { accountNumber: string };
    "x-bill-product-code": string;
  }[]) {
    const saved = lookup.response.find(
      (response: { name: string }) => response.name === example.summary,
    );
    assert.ok(saved, example.summary);
    assert.deepEqual(JSON.parse(saved.body), example.value);
    assert.equal(saved.code, 200);
    assert.ok(
      saved.originalRequest.url.endsWith(
        `/bill-products/${example["x-bill-product-code"]}/account-lookup`,
      ),
    );
    assert.equal(
      JSON.parse(saved.originalRequest.body.raw).accountNumber,
      example.value.accountNumber,
    );
    assert.equal(typeof example.value.accountNumber, "string");
    assert.ok(
      saved.header.some(
        (header: { key: string; value: string }) =>
          header.key === "Cache-Control" && header.value === "no-store",
      ),
    );
    assert.match(example.description, /Illustrative response shape/);
    assert.match(example.description, /SANDBOX is synthetic/);
  }
  assert.equal(examples.minimalUtility.value.additionalInfo, undefined);
  assert.equal(examples.snelCity.value.name, undefined);
  assert.equal(examples.snelCity.value.additionalInfo.paymentRequirements.meterVerified, false);
  assert.equal(
    examples.canalSelection.value.additionalInfo.subscriptions[0].subscriptionNumber,
    undefined,
  );
});

test("mobile money country rejections expose structured details and immediate sandbox simulations", () => {
  const errorCode = "MOBILE_MONEY_COUNTRY_NOT_ENABLED";
  assert.deepEqual(
    spec.components.schemas.BusinessApiError.properties.details.additionalProperties,
    {},
  );
  const base = "/business-api/v1/businesses/{businessId}";
  for (const path of ["collections", "payouts", "collections/quote", "payouts/quote"]) {
    const operation = spec.paths[`${base}/${path}`].post;
    const body = operation.requestBody.content["application/json"].examples.mobileMoney.value;
    assert.equal(body.paymentMethodName, "MPESA_DRC");
    assert.match(body.accountRef, /^\+243/);
    const countryErrors = [
      errorCode,
      "CROSS_BORDER_TRANSACTION_DISABLED",
      "TRANSACTION_COUNTRY_REQUIRED",
    ];
    if (path.endsWith("/quote")) {
      for (const code of countryErrors) {
        if (code !== errorCode) {
          assert.equal(
            operation.responses[403].content["application/json"].examples[code].value.errorCode,
            code,
          );
          assert.ok(operation["x-simulatable-error-codes"].includes(code));
          continue;
        }
        assert.ok(!operation.responses[403].content["application/json"].examples[code]);
        for (const environment of ["LIVE", "SANDBOX"])
          assert.ok(
            !operation["x-error-codes"][environment].some(
              (entry: { errorCode: string }) => entry.errorCode === code,
            ),
          );
        assert.ok(!operation["x-simulatable-error-codes"].includes(code));
      }
      continue;
    }
    const error = operation.responses[403].content["application/json"].examples[errorCode].value;
    assert.equal(error.errorCode, errorCode);
    assert.equal(error.status, 403);
    assert.deepEqual(error.details, {
      requestedCountryCode: "KE",
      availableCountryCodes: ["CD"],
      availableCountries: [{ code: "CD", name: "DR Congo" }],
      contactSupport: true,
    });
    for (const code of countryErrors) {
      const live = operation["x-error-codes"].LIVE.find(
        (entry: { errorCode: string }) => entry.errorCode === code,
      );
      const sandbox = operation["x-error-codes"].SANDBOX.find(
        (entry: { errorCode: string }) => entry.errorCode === code,
      );
      assert.equal(live.httpStatus, 403);
      assert.equal(live.simulatable, false);
      assert.equal(sandbox.httpStatus, 403);
      assert.equal(sandbox.simulatable, true);
      assert.equal(sandbox.simulationValue, code);
      assert.equal(
        operation.responses[403].content["application/json"].examples[code].value.errorCode,
        code,
      );
      assert.ok(operation["x-simulatable-error-codes"].includes(code));
      assert.ok(
        !operation["x-processing-errors"].some(
          (entry: { errorCode: string }) => entry.errorCode === code,
        ),
      );
    }
  }
  const postman = JSON.parse(read("postman.v1.json"));
  const payments = postman.item.find((group: { name: string }) => group.name === "Payments");
  const mobileMoney = payments.item.filter((item: { name: string }) =>
    item.name.endsWith("mobileMoney"),
  );
  assert.equal(mobileMoney.length, 4);
  for (const item of mobileMoney) {
    const body = JSON.parse(item.request.body.raw);
    assert.equal(body.paymentMethodName, "MPESA_DRC");
    assert.match(body.accountRef, /^\+243/);
  }
});

test("documentation links cannot escape the reviewed files, run script URLs or expose arbitrary proxy paths", () => {
  const current = businessApiTopic("quickstart");
  for (const href of [
    "../../.env.local",
    "../business-api.md",
    "/api/backend/customer-api/accounts/my-account",
    "javascript:alert(1)",
    "data:text/html,hello",
    "file:///etc/passwd",
    "https://user:secret@example.com",
    "quickstart.md?token=secret",
    "%2e%2e/business-api.md",
  ])
    assert.equal(businessApiDocLink(current, href), undefined, href);
  assert.deepEqual(businessApiDocLink(current, "https://api.fondeka.com"), {
    kind: "external",
    href: "https://api.fondeka.com/",
  });
});

test("the downloadable reference exposes merchant-only endpoints and keeps JWT administration outside the contract", () => {
  assert.equal(spec.info.version, "1.10.0");
  assert.equal(spec.openapi, "3.0.3");
  assert.equal(spec.servers[0].url, "https://api.fondeka.com");
  assert.equal(Object.keys(spec.paths).length, 27);
  assert.equal(spec.components.securitySchemes["Business API Key"].in, "header");
  assert.equal(spec.components.securitySchemes["Business API Key"].name, "X-API-Key");
  assert.equal(spec.components.securitySchemes["Business API Key"].type, "apiKey");
  for (const path of Object.keys(spec.paths)) {
    assert.match(path, /^\/business-api\/v1\/businesses\/\{businessId\}\//);
    assert.equal(allowedProxyRoute(path.slice(1), "GET"), false);
    assert.equal(allowedProxyRoute(path.slice(1), "POST"), false);
  }
  assert.ok(!/admin-api|customer-api/.test(JSON.stringify(spec.paths)));
});

test("the published payment snapshots use only compact fields and preserve lookup parameter names", () => {
  const request = spec.components.schemas.BusinessApiTransactionRequest;
  assert.equal(Object.hasOwn(request.properties, "clientReference"), false);
  assert.equal(request.properties.orderReference.maxLength, 128);
  assert.equal(request.properties.orderReference.nullable, true);
  assert.equal(request.required.includes("orderReference"), false);
  const schema = spec.components.schemas.BusinessApiTransactionResource;
  assert.deepEqual(
    Object.keys(schema.properties).sort(),
    [
      "action",
      "amount",
      "orderReference",
      "cryptoDetails",
      "currency",
      "environment",
      "failureCode",
      "failureMessage",
      "fee",
      "fondekaReference",
      "grossAmount",
      "service",
      "status",
    ].sort(),
  );
  const examples = [
    spec.paths["/business-api/v1/businesses/{businessId}/collections"].post.responses[202].content[
      "*/*"
    ].examples.sandboxAccepted.value,
    spec.paths["/business-api/v1/businesses/{businessId}/payouts"].post.responses[202].content[
      "*/*"
    ].examples.sandboxAccepted.value,
    spec.paths["/business-api/v1/businesses/{businessId}/transactions/{reference}"].get
      .responses[200].content["*/*"].examples.sandbox.value,
    spec.components.callbacks.TerminalPaymentEvent["https://merchant.example/fondeka/webhooks"].post
      .requestBody.content["application/json"].examples.completedCollection.value.data,
  ];
  for (const payment of examples) {
    assert.deepEqual(Object.keys(payment), [
      "environment",
      "service",
      "action",
      "orderReference",
      "fondekaReference",
      "amount",
      "fee",
      "grossAmount",
      "currency",
      "status",
    ]);
    for (const key of schema.required) assert.ok(Object.hasOwn(payment, key), key);
    assert.equal(payment.grossAmount, payment.amount + payment.fee);
    for (const removed of [
      "reference",
      "clientReference",
      "allFees",
      "internalFeeAmount",
      "externalFeeAmount",
      "businessId",
      "transactionId",
      "refunded",
      "settlementAmount",
      "settlementNet",
    ])
      assert.equal(Object.hasOwn(payment, removed), false, removed);
    assert.equal(Object.hasOwn(payment, "cryptoDetails"), false);
  }
  const lookup =
    spec.paths["/business-api/v1/businesses/{businessId}/transactions/{reference}"].get;
  assert.ok(
    lookup.parameters.some(
      (parameter: { name: string; in: string }) =>
        parameter.in === "path" && parameter.name === "reference",
    ),
  );
  assert.match(lookup.description, /Use fondekaReference/);
  const collection = spec.paths["/business-api/v1/businesses/{businessId}/collections"].post;
  for (const code of ["BUSINESS_API_LIVE_PAYMENTS_DISABLED", "FX_ROUTE_UNAVAILABLE"])
    assert.ok(collection["x-simulatable-error-codes"].includes(code));
});

test("the sandbox Postman download has no saved API key and retains sandbox/intent guards", () => {
  const postman = JSON.parse(read("postman.v1.json"));
  assert.equal(postman.variable.find((entry: { key: string }) => entry.key === "apiKey").value, "");
  const guard = postman.event
    .find((event: { listen: string }) => event.listen === "prerequest")
    .script.exec.join("\n");
  assert.match(guard, /fdk_biz_test_/);
  assert.match(guard, /skipRequest/);
  assert.match(guard, /CHANGE_ME_ONCE_PER_LOGICAL_RUN/);
  const checkGuard = (apiKey: string, intent = "stable-intent") => {
    let skipped = false;
    let rejection: unknown;
    try {
      runInNewContext(guard, {
        pm: {
          variables: { get: (name: "apiKey" | "intent") => ({ apiKey, intent })[name] },
          execution: { skipRequest: () => (skipped = true) },
        },
      });
    } catch (error) {
      rejection = error;
    }
    return { skipped, rejection };
  };
  for (const prefix of ["fdk_sandbox_", "fdk_biz_sandbox_", "fdk_biz_test_"])
    assert.deepEqual(checkGuard(prefix + "example"), { skipped: false, rejection: undefined });
  for (const key of ["fdk_live_example", "fdk_biz_live_example", "fdk_biz_example", "", "unknown"])
    assert.equal(checkGuard(key).skipped, true, key);
  assert.equal(checkGuard("fdk_sandbox_example", "CHANGE_ME_ONCE_PER_LOGICAL_RUN").skipped, true);
  assert.equal(postman.auth.type, "apikey");
  type PostmanItem = { request?: { url: string }; item?: PostmanItem[] };
  const flatten = (items: PostmanItem[]): { url: string }[] =>
    items.flatMap((item) => (item.request ? [item.request] : flatten(item.item || [])));
  assert.deepEqual(
    postman.item.map((item: { name: string }) => item.name),
    [
      "Bill payments",
      "Airtime and data bundles",
      "Payments",
      "Wallets",
      "Sandbox wallets",
      "Reference",
    ],
  );
  const requests = flatten(postman.item).map((request) =>
    request.url
      .replace("{{baseUrl}}", "")
      .split("?")[0]
      .replace(/\{\{(businessId|reference|billProductCode|offerCode)\}\}/g, "{$1}")
      .replace("/sandbox-wallets/USD/entries", "/sandbox-wallets/{currency}/entries"),
  );
  assert.deepEqual([...new Set(requests)].sort(), Object.keys(spec.paths).sort());
});

test("known documentation selections survive access recovery and arbitrary selections/return URLs are discarded", () => {
  for (const topic of businessApiTopics) {
    const destination = businessDestination(
      `/developers?business=42&environment=SANDBOX&guide=1&doc=${topic.id}&returnTo=https://foreign.example`,
    )!;
    const url = new URL(destination, "https://portal.invalid");
    assert.equal(url.pathname, "/developers");
    assert.equal(url.searchParams.get("doc"), topic.id);
    assert.equal(url.searchParams.get("environment"), "SANDBOX");
    assert.equal(url.searchParams.get("business"), "42");
    assert.equal(url.searchParams.has("returnTo"), false);
  }
  assert.equal(businessApiTopic("../../private").id, "overview");
  assert.equal(
    new URL(
      businessDestination("/developers?guide=1&doc=../../private")!,
      "https://portal.invalid",
    ).searchParams.has("doc"),
    false,
  );
});
