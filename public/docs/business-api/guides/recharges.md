# Airtime and data bundles

Use your server's `X-API-Key` under `/business-api/v1/businesses/{businessId}`. Purchases debit the owning account's fiat wallet in the selected `currency`. Fund the [sandbox wallet](../quickstart.md) first. Use a different `Idempotency-Key` for each purchase.

## Send airtime

Send `POST /recharges` with `Idempotency-Key: topup-001`. This example requests 5 USD of airtime before fees and any agreed discount.

```json
{
  "type": "AIRTIME",
  "countryCode": "CD",
  "phoneNumber": "+243970000000",
  "currency": "USD",
  "amount": 5,
  "maxGrossAmount": 5.30,
  "orderReference": "mobile-001"
}
```

Use an E.164 number with the matching two-letter country code. The amount is in the wallet currency. If a number or price matches several choices, select an offer explicitly. To check a specific amount before purchase, send the same type, country, phone, currency and amount to `POST /recharges/catalog`. Variable airtime denominations require the amount. Omit the amount to browse fixed denominations.

## Choose a bundle

Send `POST /recharges/catalog` without an idempotency key. This lookup creates no purchase or debit.

```json
{
  "type": "DATA_BUNDLE",
  "countryCode": "CD",
  "phoneNumber": "+243970000000",
  "currency": "USD"
}
```

The catalog returns `environment`, `type`, `countryCode`, `status` and `offers`. For `REQUIRES_OPERATOR_SELECTION`, show the operator for each offer and let the buyer choose. For `NOT_AVAILABLE`, stop. Check each offer's name, terms, data allowance, validity and any included minutes or messages. Some fields are absent when the operator supplies no structured details. Do not select by price alone.

In sandbox the default 5 GB fixture has a 30-day validity, 5 USD principal and 0.30 USD fee. Copy its actual `offerCode` into `POST /recharges` with a fresh `Idempotency-Key: bundle-001`.

```json
{
  "type": "DATA_BUNDLE",
  "countryCode": "CD",
  "phoneNumber": "+243970000000",
  "currency": "USD",
  "offerCode": "COPY_FROM_CATALOG",
  "maxGrossAmount": 5.30,
  "orderReference": "mobile-002"
}
```

Use exactly one selection, either an airtime amount or an offer code. An offer is specific to the business, environment, number, currency and selected terms. Refresh the catalog after a stale selection. Never send provider IDs, wallet IDs or routing parameters.

## Price and delivery

The offer shows `faceAmount` in wallet currency before any discount. The wallet principal is `amount = faceAmount - discount`. The total debit is `grossAmount = amount + fee`. A negotiated all-in rate preserves the full product benefit. Optional `maxFee` and `maxGrossAmount` reject an excessive price before a debit. The operator's estimated `destinationAmount` and `destinationCurrency`, when available, describe the recipient side.

HTTP 202 confirms acceptance. Keep the returned `fondekaReference` and the selected `offer`. On network failure, resend the identical request with the same idempotency key. Reusing the key with a different intent returns HTTP 409. Never issue a replacement purchase while a result is unresolved.

- Read `GET /recharges/{reference}` to check the status, purchased offer, amounts and refund flag.
- List purchases with `GET /recharges?page=0&size=20&orderReference=mobile-002`. The reference filter is optional.
- Verify [signed events](../webhooks.md) for `business_api.recharge.completed` and `business_api.recharge.failed`. Only `COMPLETED` confirms delivery. `ACCEPTED` and `PROCESSING` are unresolved. Check `refunded` separately after `FAILED`.

SANDBOX has synthetic offers, virtual balances and no operator calls. Omit the simulation header for success. Use `X-Simulate-Error-Code: PROVIDER_UNAVAILABLE` to test a failed purchase or `PENDING` to hold a purchase in processing. A price rejection or insufficient virtual wallet funds creates no purchase.
