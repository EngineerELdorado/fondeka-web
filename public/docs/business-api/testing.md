# Test and troubleshoot

Use a SANDBOX credential on the same merchant routes. Sandbox enforces Business ownership and access policy while using isolated virtual wallets and synthetic pricing. It does not prove that a LIVE route, currency or network is enabled, that a real address is valid, or that the real provider supports a particular amount.

## Simulate outcomes

Discover operation-specific request errors and selectable payment failures with `GET /business-api/v1/businesses/{businessId}/error-codes`. See the [error-code reference](errors.md) for the catalog fields, direct failure-code simulation and the difference between HTTP rejection and an accepted payment failing later.

Use the single optional `X-Simulate-Error-Code` header. Pick an entry from the endpoint's `requestErrors` for an immediate HTTP rejection without changes, or from `processingErrors` for an accepted asynchronous outcome. Terminal failures exercise polling, signed failed-payment webhooks and virtual-wallet refunds. For example, `PAYMENT_NOT_APPROVED` tests an unapproved mobile money collection; `PROVIDER_UNAVAILABLE` tests a deferred collection/payout failure. Crypto-specific fixtures also cover invoice expiry, invalid addresses, unavailable networks, rejected transfers and pending confirmations. Consult each entry's `paymentMethodTypes`, operation and `resultingStatus`; `CRYPTO_CONFIRMATIONS_PENDING` remains PROCESSING and produces no terminal webhook or refund. See [crypto sandbox simulations](crypto-sandbox-simulations.md) for examples and wallet behavior.

Omit the header for normal sandbox success. Blank, unknown or unsupported codes return HTTP 400 `INVALID_TEST_ERROR_CODE`. LIVE credentials ignore every value regardless of Spring profile. Use the same processing code and idempotency key for retries; a different code with an accepted key returns 409 `IDEMPOTENCY_CONFLICT`. Real authorization, payload and wallet rules still apply.

Failed payouts, including canceled/expired scenarios, refund their gross debit when the snapshotted sandbox refund policy permits it. Check sandbox wallet history for the linked `PAYOUT_REFUND`; the compact payment response has no refund flag. Account for policy changes and historical simulations separately. Existing status-only sandbox payments created before virtual wallets were introduced do not gain retroactive wallet effects.

## Fund and convert virtual wallets

Use `POST /business-api/v1/businesses/{businessId}/sandbox-wallets/top-ups` with `Idempotency-Key` and `{"amount":100,"currency":"USD"}`. Maximum 1,000,000 per top-up and 100 new top-ups per account/currency wallet per UTC day. Each currency wallet has its own quota. Replaying a successful identical top-up does not consume another quota slot. Inspect balances with `/wallets` and entries with `/sandbox-wallets/USD/entries?page=0&size=20`.

History returns `{"content":[...],"page":{"size":20,"number":0,"totalElements":1,"totalPages":1}}`. Read pagination totals from `page`, use zero-based page numbers, and keep size between 1 and 100. Entries are ordered by descending ledger sequence.

Use `/sandbox-wallets/convert/quote` with `{"sourceCurrency":"USD","targetCurrency":"EUR","amount":10}` to preview. `/sandbox-wallets/convert` with an idempotency key executes synchronously, posting two linked ledger entries. Quotes reserve nothing; execution uses current configured synthetic rates and zero fees. Funding/conversions do not generate payment webhooks. These endpoints reject LIVE credentials.

Default sandbox payment fees are internal 0.10 and external 0.20 **in the requested fiat currency**; administrators may change fixtures. Synthetic rates and fees do not predict real charges or market rates.

## Handle request errors

Merchant endpoint errors contain `message`, `status`, `statusCode`, `errorCode`, and `requestId`; optional `details` can contain validation field errors. `X-Request-Id` matches the body. Match on codes/status, not display text. An HTTP request error is distinct from an accepted payment that later fails.

| HTTP status | Action |
| --- | --- |
| 400 | Correct headers, field values, JSON, precision, method/network, currency or amount; inspect the error |
| 401 | Check the credential and whether it was revoked; do not send a portal JWT |
| 403 | Check Business ownership, access/account restrictions, or use of LIVE credentials on a sandbox operation |
| 404 | Check Business/environment and exact payment reference |
| 409 | The idempotency key belongs to different content; recover the original intent before creating a new one |
| 429 | Honor `Retry-After` when present; otherwise use `details.retryAfterSeconds` or existing backoff. Observe applicable quotas, including the UTC top-up limit |
| 500/503 or connection timeout | Preserve the intent/reference and retry with backoff using the same key; honor `Retry-After` when present and reconcile before creating another payment |

See [Retry-After client handling](errors.md#retry-after-client-handling) for the seconds-based header format, fallback behavior and bounded retries. This response header is new in documentation release 1.7.0; clients do not add a request header.

A framework error on an unknown URL outside the documented merchant handlers can have a different shape. Do not infer payment failure from a polling/network error. If a payment remains ACCEPTED or PROCESSING, retain its reference and continue polling with backoff; investigate long-running payments before creating a replacement. Include the payment reference, Business ID and request ID when contacting support, without sharing credentials.

The [Postman collection](postman.v1.json) contains sandbox guards. Set `apiKey` locally, `businessId`, and a unique `intent` once per logical run. It captures accepted payment references for polling but does not wait for worker completion automatically. Keep exported/shared credentials blank.

The Bill payments folder includes Canal+ Rwanda and DRC examples with and without an add-on, and examples for all three SNEL city products. Set `billProductCode` for the lookup/catalogue requests and use the same account number for lookup and payment. Canal+ selection examples need only the account number and catalogue offer/option codes; examples labelled Legacy apply only to products still using the subscription-number flow. SNEL needs no offer or option. Follow the [bill payments guide](guides/bill-payments.md) for activation requirements, synthetic sandbox pricing and delayed delivery behavior.
