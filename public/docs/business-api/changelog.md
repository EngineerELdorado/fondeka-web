# Contract changelog

## 1.10.0 — Airtime and data bundles

Adds [recharge discovery, purchases, status and history](guides/recharges.md) with signed completion and failure events. Both products use the existing Business API credentials, wallet and retry conventions.

## Unreleased — International destination exceptions

Admin can permit particular receiving countries while unrestricted international payments remain disabled, with account overrides per destination. Mobile Money payouts use the payment method's country; collections use the receiving Fondeka account's country. LIVE/SANDBOX quote and acceptance/provider-dispatch checks share the same current policy. Existing action allowances, API rollout-country permissions, idempotency and payment request/response formats remain unchanged. No migration is required.

## Unreleased — SNEL service-hour delivery estimates

Configured SNEL city lookups can return optional `additionalInfo.paymentRequirements.estimatedProcessingTime` and a localized delivery notice calculated from the city timezone and weekly hours. Structured estimates include UTC delivery timestamps and relative seconds; older clients may ignore them. Payment requests, compact price quotes and fulfillment remain unchanged. See [bill payments](guides/bill-payments.md). Migration `20270169` preserves existing processing ranges and fallback notes while adding the city calendars.

## Unreleased — International-payment checks during pricing

LIVE and SANDBOX collection/payout quotes now enforce the owning account/action's international-payment policy, returning `CROSS_BORDER_TRANSACTION_DISABLED` or `TRANSACTION_COUNTRY_REQUIRED` before pricing. Explicit action exceptions remain supported. The separate Mobile Money API rollout-country list and LIVE launch switch remain acceptance-only. Discovery, existing payment payloads, idempotent replays and accepted-payment handling retain their contracts. English/French international-payment errors now explain the regulatory reason and relevant countries without naming the action. See [quote policy](payment-quotes-and-price-limits.md).

## Unreleased — Bill-account lookup documentation

The OpenAPI account-lookup response now describes the optional `additionalInfo.address`, `subscriptions` and `paymentRequirements` groups and their known fields, while keeping future extensions allowed. Illustrative response profiles cover Canal+ selection, legacy TV renewal, SNEL city meters, utility selectors and minimal lookups. The generated Postman collection includes the same saved responses and matching example requests. Missing fields remain supported; no endpoint, response payload, payment behavior, authentication rule or migration changes. See [Customer lookup](guides/bill-payments.md#customer-lookup).

## Unreleased — Canal+ catalogue selection

Rwanda and DRC TV purchases use account number plus catalogue offer/option codes. Clients need no fulfillment-operation enum, provider ID, legacy subscription number or provider-specific protocol. Owner-aware option reads support API-key authentication and account-specific activation. Direct API acceptance resolves and captures its execution flow, prepares its price snapshot and links the purchase before wallet funding. Idempotency hashes the submitted contract so retries reuse the accepted intent after backend flow changes. Confirmed receipts/webhooks expose the selected package/option, expiry and Canal+ confirmation as `providerReference`. Existing legacy TV operations, native requests/quote/review, pricing, reminders, refunds and launch flags are preserved. No new route, request field, environment variable or migration is needed. See [Canal+ catalogue selection](guides/bill-payments.md#canal-rwanda-and-drc).

## Unreleased — SNEL city electricity

Supports `SNEL_GOMA`, `SNEL_BUKAVU` and `SNEL_KINSHASA` through the existing bill endpoints. Clients may group the three codes under SNEL with a local city picker. The original `SNEL` product is retained with its existing routing. Account lookup exposes an unverified-meter notice, the fixed network and current LIVE USD limits under `additionalInfo.paymentRequirements`. Malformed meters are rejected before funding in both environments. These products have no offers/options; sandbox lookup no longer invents a customer or TV subscription, and completed sandbox receipts provide synthetic kWh alongside a nonpayable test token. LIVE payment execution, delayed provider callbacks, idempotency, fees and refund rules use the shared SNEL engine. No new request fields, environment variables or migrations are required for this API update. See [SNEL city electricity](guides/bill-payments.md#snel-city-electricity).

## Unreleased — Mobile Money country rollout

New Mobile Money collections and payouts enforce an admin-managed country allowlist in both environments. Payment-method catalogues and pricing quotes remain available across countries, including countries not enabled for transactions. The default is DR Congo (`CD`) only; account overrides replace the global list. Unavailable transaction countries return HTTP 403 `MOBILE_MONEY_COUNTRY_NOT_ENABLED` with available country codes/names and support guidance, before financial processing. A successful quote does not bypass transaction-time validation. Previously accepted payments, status reads, identical retries, signed webhooks, crypto and wallet-funded bills retain their behavior. Apply `20270151_business_api_mobile_money_countries.sql` with the release. `/business-api/v1` and client request formats are unchanged. See [errors](errors.md#mobile-money-country-availability).

## Unreleased — Account credential-generation limit

Customer-portal generation now permits one active API key/webhook signing-secret set per owning account per environment, across all its Businesses. A further creation returns `409 INVALID_REQUEST` until that environment has no active sets. Existing multiple sets remain usable. Revocation allows one replacement; SANDBOX and LIVE remain independent. No merchant endpoint, authentication format, webhook contract, API version or database schema changes. See [credential setup](quickstart.md).

## Unreleased — Bitcart account-chain invoice collections

The configured Bitcart ETH Payments plugin can supply receiving instructions for compatible wallets and exchanges. The customer provides no sending address. The existing collection response, polling, signed terminal webhooks and `/business-api/v1` version remain unchanged; no client endpoint or request field is added. Account-chain activation remains server-controlled and default off. See the [crypto collections](guides/crypto-collection.md).

## 1.7.0 — 2026-11-18 — Shared request rate limits

`Retry-After` is newly documented as an optional response header in this release; it was not part of the published 1.6.0 contract. Its integer value is a minimum delay in seconds. Existing 429 handling remains usable, with the new header providing precise timing. See [client handling and fallbacks](errors.md#retry-after-client-handling).

All merchant endpoints now enforce shared client-IP, Business, API-key and endpoint-family budgets, including quotes and provider account lookups. HTTP 429 `RATE_LIMITED` supplies `Retry-After` and admission details; unavailable shared admission storage returns HTTP 503 `SERVICE_UNAVAILABLE` with retry guidance. Both reject before financial processing. Business budgets span its keys and both LIVE/SANDBOX environments; key rotation does not bypass them. Existing accepted intents, payment idempotency, worker execution and signed provider/client webhooks retain their financial behavior. See [request rate limits](errors.md#request-rate-limits). No database migration is required.

## 1.6.0 — Unified bill API and compact resources

Uses one direct bill-payment contract with product/account, amount/currency and optional `additionalInfo`. Fees are calculated and applied by the backend without a manual review or confirmation step. Extra inputs map to the existing validated bill request/provider fields; old flat inputs retain their normalized idempotency behavior. Product paths, payloads, payment responses and bill webhooks use `billProductCode`; numeric product IDs are internal only. Discovery has an optional category filter and four-field product resources with open string codes/categories. Offers and options expose codes instead of database IDs, and option paths use the parent offer code. Lookup, offer, option, quote and payment HTTP responses expose concise useful data. Follow-up commands use one extensible `/bill-payments/{reference}/actions` envelope; the existing reactivation URL remains a deprecated alias. Current electricity/water/TV eligibility and gift-card exclusion remain in effect. Financial logic, pricing, wallet funding, provider execution, refunds and signed webhook payloads are unchanged. No new migration is required. See [Bill payments](guides/bill-payments.md).

## 1.5.0 — Bill payments

The bill catalog and all product-specific API operations support only electricity, water and TV in LIVE and SANDBOX. Bill-product resources expose only `id`, `code`, `name`, `displayName` and `category`. Gift cards and other product types are unavailable for new purchases; historical payment reads and idempotent replays remain available.

Adds Business-scoped bill catalog, product input descriptions, offers/options, customer lookup, quotes, wallet-funded idempotent purchases, history, status and receipts. New bill payment webhooks use the existing signed delivery system. Sandbox uses virtual funds and synthetic provider-free fixtures. Apply `20270103_business_api_bill_payments.sql` before deploying matching web/worker builds. Existing collection/payout acceptance, retries and financial actions are preserved. See [Bill payments](guides/bill-payments.md).

End-to-end QA corrected bill-product fee collection, gift-card pricing/commission currency and redemption receipts, active-provider catalog routing, queued status projection and reactivation dedupe per purchase. TV changes validate options against the selected offer. The existing TV review/refund policy is preserved.

## 1.3.0 — 2026-10-26 — Crypto sandbox processing outcomes

`X-Simulate-Error-Code` gains crypto-specific invoice expiry, invalid destination address, pre-transfer network failure, rejected transfer and pending-confirmation fixtures on the existing collection/payout endpoints. Merchant/portal error catalogs advertise compatible payment method types and operation-specific codes. Read `resultingStatus`: `CRYPTO_CONFIRMATIONS_PENDING` follows ACCEPTED → PROCESSING, retains any payout debit and emits no terminal webhook. Definite failures follow existing polling/webhook/refund policy, with no provider or blockchain calls. Generic simulations, normal payload/access validation, idempotency, LIVE header ignoring and historical sandbox scenarios remain unchanged. Apply `20261126_business_api_crypto_simulations.sql` and deploy matching web/worker builds before using new values. See [the crypto simulation guide](crypto-sandbox-simulations.md).

## 2026-10-26 — Shorter API key prefixes

New credentials use `fdk_live_` and `fdk_sandbox_`. All previously issued LIVE (`fdk_biz_live_`, `fdk_biz_`) and SANDBOX (`fdk_biz_sandbox_`, `fdk_biz_test_`) keys remain accepted against their stored hash and environment. Existing integrations do not need to rotate keys. Newly stored display prefixes expose only four secret characters, and admin masking supports every issued format. Webhook signing secrets keep `whsec_`. Published sandbox examples and Postman accept the new and older sandbox formats while continuing to reject LIVE keys.

## 1.2.0 — 2026-10-26 — Order reference

`orderReference` replaces `clientReference` in collection/payout request bodies, payment responses, new webhook data and nested portal transaction snapshots. It remains optional, limited to 128 characters and independent of `Idempotency-Key`. Portal order filtering also uses `orderReference`. Existing stored references and idempotency fingerprints are preserved; old/new request names can replay the same intent without another charge. Legacy request bodies and the old portal filter name remain accepted as compatibility aliases, while responses and published schemas use only the new name. Conflicting portal filter aliases return 400. Previously saved webhook payloads keep their original bytes. Update request serializers, response readers, order correlation and developer examples; routes and financial processing remain unchanged.

Payment objects serialize core fields in this order: `environment`, `service`, `action`, `orderReference`, `fondekaReference`, `amount`, `fee`, `grossAmount`, `currency`, `status`. Optional crypto instructions and failure details follow. This ordering applies to submissions, lookups, portal snapshots and newly created webhook data; consumers should continue reading properties by name.

## 2026-10-26 — Destination-dependent payout discovery

Catalog and wallet-fee inheritance reads now use explicit metadata routing. Providers requiring a previously used funding destination remain eligible for static discovery, without missing-destination warnings. Inherited wallet fees are resolved within the selected API provider. Actual payout submission still evaluates recipient eligibility and funding history; a catalog read does not authorize a payout. Destinations missing from an execution lookup still produce a warning and exclude restricted routes. No API payload or portal integration change is required.

## 1.1.0 — 2026-10-26 — Compact payment responses

Submission, lookup, new webhook `data` and portal `transaction` snapshots now expose `clientReference`, `fondekaReference`, `amount`, `grossAmount`, one consolidated `fee`, `currency`, `environment`, `service`, `action` and `status`. Crypto instructions and sanitized failure details are included only when available. Internal IDs, fee splits, duplicate settlement fields and the refund flag are omitted.

Clients must rename response reads `reference` → `fondekaReference` and `allFees` → `fee`. Polling URLs and the portal's existing `reference` filter parameter are unchanged. Completed collections use the same money fields for reconciled settlement, including crypto under/overpayments; pending payments show the accepted quote. Financial processing, accepted quotes and wallet postings are unchanged. Already persisted webhook payloads remain immutable on retries; coordinate receiver rollout if consuming older queued events. The documentation/OpenAPI version advances; routes remain `/v1`. Updated SDK walkthroughs, webhook receivers and Postman capture the compact contract.

## 2026-10-26 — Local QA corrections

LIVE payments now reject deterministic missing provider mappings and FX configuration before acceptance or a payout hold. `FX_ROUTE_UNAVAILABLE` is documented and simulatable in SANDBOX. Unknown crypto network IDs return the advertised `404 CRYPTO_NETWORK_NOT_FOUND`. New API crypto collections validate and save the exact cent-denominated USD invoice price and applicable limits; workers and UniPayment minimum checks reuse that accepted snapshot. Genuine partial payments remain subject to minimum checks.

Portal onboarding adds an explicit, idempotent `POST /customer-api/businesses/default` using customer authentication, while GET discovery remains read-only. Business identity alone grants no paid tool access. Per-tool access reads honor the existing optional WEB device bypass and account enforcement overrides. Development PawaPay/Maplerad callbacks now use the durable webhook outbox.

## 2026-10-25 — Credential labels and webhook configuration

New API keys use `fdk_biz_live_` and `fdk_biz_sandbox_` prefixes. Previously issued `fdk_biz_` and `fdk_biz_test_` keys remain valid without rotation; authentication still checks the full key hash and its stored environment. Webhook signing secrets keep `whsec_`. Portal/admin metadata preserves the environment label while keeping existing masking rules.

Key creation and webhook updates now validate HTTPS URL format without resolving DNS. Delivery retains public-address checks before sending and again at connection time, normal TLS verification, disabled redirects and existing retry limits. A URL can be saved before its receiver is deployed; that does not certify delivery readiness. No merchant endpoint schema, payment flow or API version changes.

## 1.0.1 — 2026-10-25

New LIVE API collections and payouts require the global launch switch to be enabled. When disabled, a new intent returns HTTP 403 `BUSINESS_API_LIVE_PAYMENTS_DISABLED` before payment creation; SANDBOX remains available. Existing accepted payments keep their status reads, idempotent replays, processing and webhooks. The error catalog and OpenAPI describe the new rejection, which can be simulated in sandbox. The runtime API remains `/v1`.

## Optional independent API access

The existing all-tools bundle remains the default. Admins can opt accounts into separate tool pricing. True bundle purchases/grants continue to cover API access in either mode; Online Stores or POS-only purchases do not. Existing top-level access/purchase contracts stay available.

## 2026-10-24 — API acceptance status

Business API responses and portal API transaction views now expose ACCEPTED, PROCESSING, COMPLETED and FAILED. New intents are ACCEPTED while queued, then PROCESSING once execution begins. Retried jobs never return to ACCEPTED, and idempotent POST replays return the current state. Terminal webhook types and wallet effects are unchanged.

The API-only request migration `20261117_business_api_accepted_status.sql` adds queue correlation and sandbox execution tracking; historical requests retain their previous projection. No client-app transaction enum, processor or workflow is changed. See [payment states](concepts.md).

## 2026-10-24 — Error discovery and simulation

Added merchant `/business-api/v1/businesses/{businessId}/error-codes` and owner portal `/customer-api/businesses/{businessId}/api-error-codes?environment=SANDBOX`. Each endpoint lists immediate request errors separately from supported deferred processing failures.

`X-Simulate-Error-Code` replaces the former scenario header. SANDBOX keys can select an immediate HTTP rejection or accept a payment that later fails through the worker, polling and signed webhook flow. Omit the header for success. LIVE keys ignore it. Specific business codes now distinguish idempotency conflicts, missing/unavailable methods, missing networks/destinations, resource ownership and sandbox-only routes.

The forward migration `20261116_business_api_processing_errors.sql` expands the sandbox constraint while preserving old scenarios. Deploy compatible web/worker binaries before using the new codes. Accepted payment errors retain the existing `failureCode` contract; request rejection uses `errorCode`. See [the reference](errors.md).

## 2026-10-24 — Portal payment catalog

The authenticated customer portal can fetch `/customer-api/businesses/{businessId}/api-catalog` for configured mobile-money/crypto payment-method names, crypto-network names, configuration flags and active method/network associations. The response uses stable payload names, shares identifiers between LIVE and SANDBOX, and requires existing Business ownership and Business Tools access. This is a configuration reference, not a guarantee of account-specific payment availability.

## 2026-10-24 — Three payment statuses (superseded by API acceptance status)

At this earlier stage, payment responses and portal snapshots exposed PROCESSING, COMPLETED and FAILED. Newly accepted payments and unresolved provider/reconciliation outcomes were PROCESSING. Cancellations and expiry expose FAILED, with a reason code where available. Portal status filters group the corresponding internal states.

New terminal webhooks use `.completed` or `.failed`; cancellation/expiry generate failed events. Existing saved webhook payloads remain immutable across delivery retries. Internal financial statuses, reconciliation and refund rules retain their existing behavior.

## 2026-10-23 — Quote context and reporting corrections

- Crypto instructions include `exchangeRateCurrency`: USD for LIVE and the fiat payment currency for SANDBOX. TRX/TRON and ETH/ETHEREUM aliases return TRC20 and ERC20.
- LIVE EXCLUSIVE collection tariff selection uses the gross amount submitted to the provider. Existing accepted payments keep their quote.
- Business API reporting preserves the original requested amount, the applied fee mode and a precise acceptance-time USD rate. Provider crypto invoice prices retain cent rounding.
- Clarified the sandbox top-up quota: 100 new operations per account/currency wallet per UTC day.

## 1.0.0 — 2026-10-23

Initial published merchant documentation contract for `/business-api/v1`: mobile-money and crypto collections/payouts, payment lookup, account wallet balances, sandbox funding/history/conversion, and signed terminal callback schemas.

Merchant responses gain server-generated `X-Request-Id`; mapped merchant HTTP errors use a consistent body and include `requestId`. Customer/admin authentication and their exception handlers retain their existing contracts.

The generated reference documents 202 acceptance separately from terminal payment completion and includes request examples, fee/settlement semantics, sandbox scenarios, idempotency and webhook retry rules. The reference and sandbox Postman collection are versioned artifacts checked against actual MVC/webhook serialization in CI.
