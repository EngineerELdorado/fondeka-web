> Bill payments are available when enabled for your account. Check the API guides in your portal for availability.

# Bill payments

Use one payment contract for every supported bill: select a product, identify the customer and submit the payment. Biller-specific inputs belong in optional `additionalInfo`. New billers, categories and input requirements use the same URLs and envelope.

The design follows the common-envelope approach in [Reloadly's Pay Bill reference](https://docs.reloadly.com/utility-payments/Pay-Bill?lang=ruby), while retaining Fondeka product codes, wallet currency, asynchronous processing, idempotency and signed webhooks.

All paths below start with `/business-api/v1/businesses/{businessId}`. Authenticate with `X-API-Key`. The key selects LIVE or SANDBOX. Responses use `Cache-Control: no-store`.

## Nuru electricity in Goma

Use product code `NURU`. Call `POST /bill-products/NURU/account-lookup` with an `accountNumber` string of one to ten digits, including any leading zeros. Show the returned name and code and ask the payer to confirm them. Nuru credits that account directly and cannot reverse a mistaken credit.

Stop if the lookup fails. After confirmation use the same account number for the normal quote and payment. No extra fields are needed. Repeat the lookup if more than ten minutes pass before payment. The amount credited in USD must be between 0.50 and 500.00 to the cent, within the current limits returned by the lookup.

Reuse the same idempotency key if the HTTP response is lost. For a pending payment, check the original reference or await the webhook. Never create a replacement while reconciliation is open. Completed payments have `receipt.directCredit` and `receipt.providerReference`. The optional PDF link `receipt.receiptUrl` can appear later. There is no electricity token.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/bill-products?countryCode=CD&category=ELECTRICITY` | Discover products; both filters are optional |
| GET | `/bill-products/{billProductCode}` | Read the same compact product resource |
| POST | `/bill-products/{billProductCode}/electricity-estimate` | Estimate energy in kWh for an electricity product and amount/currency; no payment |
| GET | `/bill-products/{billProductCode}/offers?displayCurrency=USD` | Packages or fixed denominations, when applicable |
| GET | `/bill-products/{billProductCode}/offers/{offerCode}/options?displayCurrency=USD` | Options belonging to an offer, when applicable |
| POST | `/bill-products/{billProductCode}/account-lookup` | Validate or look up a customer/account |
| POST | `/bill-payments` | Accept an idempotent bill payment |
| GET | `/bill-payments/{reference}` | Read status and available delivery details |
| GET | `/bill-payments/{reference}/receipt` | Read receipt or electricity tokens |
| GET | `/bill-payments?page=0&size=20&orderReference=invoice-123` | Business-scoped history, optionally filtered by merchant reference |
| POST | `/bill-payments/{reference}/actions` | Run an available follow-up action on the captured payment |

No category appears in these paths. Omitting `countryCode` defaults to the owner's country. `category` is an optional, case-insensitive string filter; omitted filters return the complete eligible catalog. Product `code`, `name` and `category` are strings so clients can handle future values without new enum classes.

Current rollout eligibility remains non-gift-card electricity, water and TV products. Other categories and gift cards remain excluded, including gifts assigned an otherwise eligible category. Future billers still require backend/provider support and eligibility configuration, but do not require another public endpoint or request model.

## Product and offer resources

Product lists and individual product reads contain exactly four fields:

```json
{"code":"SOCODEE","name":"SOCODEE","displayName":"Socodée","category":"ELECTRICITY"}
```

Use the `code` from your catalog and selected market. Product names and country-specific product codes are distinct; for example, use `CANAL_PLUS_DRC` rather than the shared name `CANAL_PLUS`. Account-specific activation rules remain enforced.

Offers and options contain `code`, `name`, `price` and `currency`. Options are fetched using the parent offer code. A customer-facing note appears only when available. An offer may include `additionalInfo` with necessary selectors or requirements, such as a biller-supplied fixed-denomination `amountId`, `requiresInvoice` or `useLocalAmount`. These biller selectors are distinct from Fondeka database IDs. Internal costs, route IDs, raw provider payloads and FX configuration are excluded. Requested display prices come from the existing bill engine. The backend applies current pricing when processing the payment.

There is no product form definition or list of possible operations to interpret before making an ordinary payment.

## Common payment request

```http
POST /business-api/v1/businesses/42/bill-payments
X-API-Key: <api-key>
Idempotency-Key: electricity-order-1
Content-Type: application/json
```

```json
{
  "billProductCode": "SOCODEE",
  "accountNumber": "CUSTOMER-101",
  "amount": 10,
  "currency": "USD",
  "orderReference": "invoice-123",
  "additionalInfo": {
    "invoiceId": "INVOICE-1"
  }
}
```

Only `billProductCode`, `accountNumber`, `amount` and `currency` are required. Codes are matched case-insensitively after trimming surrounding whitespace. Numeric product IDs are not accepted in payloads or product paths. The backend resolves database IDs internally. The account number can identify a meter, water customer, TV subscriber or another supported bill account. Send identifiers as strings. Omit `additionalInfo` when no extra information is needed. `orderReference` is your optional merchant correlation value; it does not replace `Idempotency-Key`.

Submit the payment directly. The backend validates the bill, calculates applicable fees and debits the total automatically. There is no customer review or confirmation step. The response includes `amount`, `fee`, `grossAmount` and `currency` for reconciliation.

Optional top-level `maxFee` and `maxGrossAmount` are automated spend limits and can be omitted. Exceeding a configured limit rejects the payment before any debit.

Payments debit the existing `FONDEKA_BALANCE` fiat balance in `currency`.

## Additional information

The server maps `additionalInfo` into the existing validated bill inputs. Common supported keys include `provinceId`, `invoiceId`, `amountId`, `useLocalAmount`, `inputCurrencyCode`, `serviceId`, `customerId`, `subscriptionNumber`, `offerCode`, `optionCode` and `operation`. The existing paired `requestedAmount`/`requestedCurrency`, opaque `metaData` and `providerFields` inputs remain available.

Other biller-specific keys use the existing provider-fields channel. Scalars are preserved as field values; objects and arrays are encoded as stable JSON values. A new biller can therefore add inputs without another route or top-level DTO property. The selected backend/provider must support those inputs; accepting an extension envelope does not invent unsupported financial behavior. Existing field, amount and size validations still apply. `providerFields` also accepts the existing list format or an object keyed by field name.

Core amount, currency, identity, wallet, provider-route and price-limit controls cannot be overridden through `additionalInfo`. Conflicting flat and nested versions of the same selector are rejected instead of silently choosing one.

### Canal+ Rwanda and DRC

Use `CANAL_PLUS_RWANDA` or `CANAL_PLUS_DRC` from discovery. Clients follow four steps: **look up the number, read offers, read the selected offer's options, submit the selection**. Product and catalogue codes belong to the Fondeka contract and should be treated as opaque values. Backend provider changes do not require clients to interpret another provider protocol.

1. Look up the customer's account. Rwanda accepts its short subscriber number or 14-digit equipment number; DRC accepts a 14-digit equipment number. Preserve leading zeroes by using strings. A current subscription can include its name, catalogue `offerCode` and authoritative expiry. Match that **code** to an available offer for a default selection; never parse the displayed name or its translation. Options are not inferred from the current subscription.
2. Read `/bill-products/{billProductCode}/offers?displayCurrency=USD`, then `/offers/{offerCode}/options?displayCurrency=USD` for the chosen offer. Use the exact returned codes. Choose the zero-priced **no extra option** catalogue entry when no add-on is wanted. That is a real catalogue choice, not an omitted `optionCode` or an invented `NONE` string.
3. Submit the selected `offerCode` and `optionCode`. No `operation`, `subscriptionNumber`, person/contract IDs, provider product IDs or credentials are required. `accountNumber` stays the customer's original number, even when lookup resolves another identifier internally. Optional `paymentRequirements.offerRequired` / `optionRequired` flags describe the selection; no fulfillment-mode enum needs interpretation.

Example request shape; replace the illustrative offer/option codes and amount with values from the selected catalogue:

```json
{
  "billProductCode": "CANAL_PLUS_RWANDA",
  "accountNumber": "35385357",
  "amount": 10,
  "currency": "USD",
  "orderReference": "canal-order-1",
  "additionalInfo": {
    "offerCode": "YOUR_SELECTED_OFFER_CODE",
    "optionCode": "YOUR_SELECTED_NO_EXTRA_OPTION_CODE"
  }
}
```

The requested amount is the selected package plus option in the chosen wallet currency, excluding fees. The backend creates its current price snapshot inside direct API acceptance and applies existing amount/currency checks, fees and optional price caps before funding. **No separate quote request or manual confirmation step is required.** Invalid/inactive offers, an option belonging to another offer, missing selections, stale prices and conflicting account details are rejected before debit. Existing native checkout still retains its own quote/review rules.

The purchase renews an existing Canal+ account or selects a package for its next renewal. It does not create a decoder/account or immediately replace an active period. Fondeka resolves the fulfillment operation, provider mapping, eligibility and renewal dates. The selected catalogue offer and option are the client's choices. A false legacy quick-renewal flag on a lookup does not prevent this selection flow.

An acknowledgement is still pending. On completion, `receipt.providerReference` is the Canal+ confirmation reference; `receipt.newSubscription` includes the selected `offerCode`, `optionCode`, available `offerName`/`optionName`, and `expiresAt`. The confirmed end date also updates subscription reminders. The same public receipt is available from payment/status reads, the receipt endpoint and the signed completed webhook. Optional provider documents can enrich later reads without another purchase.

Keep the original idempotency key and payload on retries. Pending purchases and purchases awaiting staff review remain `PROCESSING` with no completed webhook; never start a replacement purchase for them. A replay uses the original accepted intent even if backend fulfillment settings change later. Inspect `refunded` on final failure. Authentication, provider reconciliation and staff handling stay within Fondeka. Channel `REACTIVATE` is currently unavailable for this selection flow.

For SANDBOX, the same selection flow returns `SANDBOX_OFFER`, a paid `SANDBOX_OPTION` and a zero-priced `SANDBOX_NO_OPTION`. Lookup does not invent a subscription number. Completed sandbox TV receipts return the chosen codes and a synthetic expiry 30 days after acceptance, with no electricity token or real provider reference. Payments remain provider-free, use virtual funds and the standard synthetic pricing/processing fixtures, and do not establish LIVE account eligibility, dates or prices.

### Legacy TV example

TV products still configured for the legacy subscription-number flow retain their renewal/change requirements. Select the subscription returned by account lookup:

```json
{
  "billProductCode": "CANAL_PLUS_DRC",
  "accountNumber": "SUBSCRIBER-101",
  "amount": 10,
  "currency": "USD",
  "additionalInfo": {
    "operation": "TV_RENEW",
    "subscriptionNumber": "SUBSCRIPTION-1"
  }
}
```

For an existing TV offer change, use `operation: "TV_CHANGE"` and include the selected `offerCode` and `optionCode` in `additionalInfo`. Renewal retains its existing optional offer/option inputs. The default operation is the existing `PAY`. All operations keep the same pricing, minimums, validation and currency rules as before. Supply the required amount and currency from the bill/subscription data; the backend validates them and applies fees automatically.

## Customer lookup

```http
POST /business-api/v1/businesses/{businessId}/bill-products/{billProductCode}/account-lookup
X-API-Key: <api-key>
Content-Type: application/json
```

```json
{"accountNumber":"CUSTOMER-101","displayCurrency":"USD","additionalInfo":{"invoiceId":"INVOICE-1"}}
```

`displayCurrency` and request `additionalInfo` are optional. Lookup-specific extra data reaches the existing validated lookup metadata input. A lookup does not accept a payment or debit a wallet.

### Common response envelope

The response has `accountNumber`, optional `name` and optional `additionalInfo`. An empty `additionalInfo` object is omitted. Its **response** fields describe the returned account and applicable payment requirements; they are not a payment-request template. Do not copy the whole response object into a purchase request.

| Response field | JSON type | Meaning |
| --- | --- | --- |
| `accountNumber` | string | Account/subscriber/meter identifier returned by lookup. Preserve leading zeroes. Keep the customer's original input for the existing purchase contract. |
| `name` | string, optional | Customer/account display name when returned. Some lookup fallbacks echo the account number; this is not proof of ownership or meter verification. |
| `additionalInfo.address` | string, optional | Available customer address. |
| `additionalInfo.subscriptions` | array of subscription objects, optional | Current TV subscription details when available. See the field table below. |
| `additionalInfo.paymentRequirements` | object, optional | Relevant selection flags, biller selectors, amount hints/limits and notices. See the field table below. |

These are optional, extensible response groups, not mutually exclusive types. Fields depend on the selected product, configured fulfillment flow, provider result and credential environment. A product code does not guarantee that customer details, a subscription or a particular requirement will be returned. Accept missing/empty groups, ignore unfamiliar optional fields and keep the rest of the response usable. Do not interpret a missing amount as zero, a missing flag as `false`, or a missing subscription as permission to guess a package.

### Typical structures by bill product

| Product/flow | Possible `additionalInfo` structure | Client handling |
| --- | --- | --- |
| `CANAL_PLUS_RWANDA`, `CANAL_PLUS_DRC`, offer/option selection flow | `address`, `subscriptions`, and `paymentRequirements` with `offerRequired: true` / `optionRequired: true` when the backend returns those requirements | Display available customer/current-package details. Read offers and the chosen offer's options, then submit their exact catalogue codes. Do not infer the purchased option from the lookup. |
| TV using the legacy subscription-number flow | `address` and `subscriptions`; relevant `paymentRequirements` may also be present | Preserve returned subscription identifiers and renewal availability for that existing flow. Do not manufacture a subscription number if omitted. |
| `SNEL_GOMA`, `SNEL_BUKAVU`, `SNEL_KINSHASA` | `paymentRequirements` with `network`, `meterVerified: false`, `notice`, and applicable LIVE `minAmount`, `maxAmount`, `currency` | Confirm the selected city and meter. Lookup checks format and cannot verify the meter or its owner. Read current limits rather than hardcoding example amounts. |
| Other eligible electricity products, including `SOCODEE`, `VIRUNGA` and legacy `SNEL` | No `additionalInfo`, or available `address` / `paymentRequirements` | Keep minimal account-only responses usable. A name, amount hint or address depends on the configured provider and is not guaranteed for the product. |
| Eligible water/other utility billers | No `additionalInfo`, or relevant `address` / `paymentRequirements`, such as `requiresInvoice`, `serviceId`, `customerId` or configured input/amount requirements | Collect only inputs required by the returned biller/offer and supported payment contract. Discovery still determines which products/categories are available. |

These profiles describe possible lookup responses, not a supported-product allowlist or permission to pay. Future products use the same envelope and can add optional fields. Gift cards and unsupported categories do not become eligible because a client understands their metadata.

### Subscription fields

Each `additionalInfo.subscriptions[]` object can contain:

| Field | JSON type | Meaning |
| --- | --- | --- |
| `subscriptionNumber` | string, optional | Identifier for a legacy subscription-number flow. It may be absent from an offer/option selection lookup. |
| `offerCode` | string, optional | Exact local catalogue code for the current offer, when resolved. Use a unique exact catalogue match for a default; retain the complete code, including `\|`. Never match translated names. |
| `name` | string, optional | Current package display text, projected from the existing `mainOffer`. It may contain a localized explanation in parentheses. |
| `expiresAt` | ISO-8601 timestamp string, optional | Available subscription expiry, projected from `endOfSubscription`. Do not calculate it from payment time. |
| `price` | number, optional | Existing lookup/display price when available; not a final payment total, fee quote or price reservation. |
| `currency` | string, optional | Currency associated with the returned subscription price. |
| `canBeRenewed` | boolean | Existing renewal availability. A false legacy renewal flag does not prevent the documented Canal+ offer/option selection flow. |
| `canBeFlashRenewed` | boolean | Existing quick-renewal availability; do not enable quick renewal without support. |
| `note` | string, optional | Available customer-facing subscription note. |

Nullable subscription fields are omitted when absent. Current-option details are not part of this Business API lookup projection. Read options from the selected offer's catalogue and retain the existing selection rules; an omitted option is not a known no-option choice.

### Payment-requirement fields

Every field below is optional and appears only when relevant data is supplied by the existing lookup. The server still validates the actual payment against current product, account, amount, currency and provider rules.

| Field under `additionalInfo.paymentRequirements` | JSON type | Meaning |
| --- | --- | --- |
| `offerRequired`, `optionRequired` | boolean | Select the required offer/option from that product's catalogue. |
| `serviceId`, `customerId` | string | Available biller selectors. Send only selectors required by that biller's documented payment inputs. These are not Fondeka database IDs. |
| `requiresInvoice` | boolean | Invoice-based input is required when explicitly `true`; use the relevant invoice selector in the supported purchase contract. |
| `requiredFields` | array of field descriptors | Configured biller input descriptors when available. Preserve their supplied structure; do not invent required inputs from a product name. |
| `useLocalAmount` | boolean | Existing biller amount-input mode, when returned. |
| `amountCurrencyCode` | string | Currency associated with biller amount input, when returned; distinct from the chosen wallet currency. |
| `fixedAmount` | number | Configured denomination, when applicable. |
| `fixedAmounts` | array of numbers | Available configured denominations, when applicable. |
| `minAmount`, `maxAmount` | number | Applicable amount bounds. `minimum` / `maximum` metadata aliases are normalized to these names. |
| `amount` | number or provider-supplied scalar | Available lookup amount hint. Do not treat it as an authoritative gross total or automatically initiate payment from it. |
| `currency` | string | Currency for the associated lookup amount/limits, when returned. SNEL city LIVE limits use USD even when a different `displayCurrency` is requested. |
| `network` | string | Fixed service-network indication, such as `GOMA`, `BKV` or `KINSHASA` for SNEL city products. A response value does not let a request override the selected product's city. |
| `meterVerified` | boolean | Explicit meter-verification result. SNEL city lookup returns `false`; successful format validation is not meter verification. |
| `notice` | string | Relevant customer-facing instruction or delivery notice. Render as plain text. |
| `estimatedProcessingTime` | object | Optional delivery estimate based on service hours, with relative seconds, localized notes and UTC timestamps. See [SNEL city electricity](#snel-city-electricity). |
| `sandbox` | boolean | Synthetic lookup marker, when present. Credentials select the environment; this response field is not a request option. |

Amount hints and limits do not establish fees, a free operation or a successful payment. Keep each amount with its returned currency and follow the existing direct-purchase validation/spend-cap contract. Provider configuration, credentials, internal costs and FX settings are not included in this response.

### Example: Canal+ offer/option selection

Illustrative response when customer and current-subscription details are available:

```json
{
  "accountNumber": "24510215416082",
  "name": "Example Customer",
  "additionalInfo": {
    "address": "Example address",
    "subscriptions": [
      {
        "offerCode": "EXAMPLE_CURRENT_OFFER_CODE",
        "name": "Example current package",
        "expiresAt": "2027-01-07T12:22:39Z",
        "canBeRenewed": false,
        "canBeFlashRenewed": false
      }
    ],
    "paymentRequirements": {
      "offerRequired": true,
      "optionRequired": true
    }
  }
}
```

The names, identifiers, code and date are fictional. Use the actual returned catalogue codes and lookup facts. Missing customer/subscription details do not justify inventing them. A completed lookup does not submit a subscription purchase.

### Example: SNEL city meter

Illustrative LIVE `SNEL_GOMA` response; numeric limits and notice copy can change:

```json
{
  "accountNumber": "099000000000",
  "additionalInfo": {
    "paymentRequirements": {
      "network": "GOMA",
      "meterVerified": false,
      "minAmount": 2.28,
      "maxAmount": 227.27,
      "currency": "USD",
      "notice": "Check the city and meter number before paying. Do not pay again while the payment is processing."
    }
  }
}
```

`SNEL_BUKAVU` uses `BKV`; `SNEL_KINSHASA` uses `KINSHASA`. No customer name or subscription is invented. See [SNEL city electricity](#snel-city-electricity) for input validation, delivery and retry behavior.

### Example: minimal utility lookup

A provider may return only an identifier, with no optional enrichment:

```json
{"accountNumber":"00001234567"}
```

An available customer name can be returned separately:

```json
{"accountNumber":"00001234567","name":"Example Customer"}
```

Neither response implies zero fees, verified meter ownership or payment completion. Recharge tokens and actual purchased `kwh` belong to the completed payment receipt, not account lookup.

### LIVE, SANDBOX and compatibility

LIVE enrichment follows the configured provider and available data. SANDBOX can return synthetic subscriptions, amounts and `paymentRequirements.sandbox: true`, including shared test fixtures that do not mirror a biller's LIVE data. The manual Canal+ sandbox fixture uses `SANDBOX_OFFER`, with no invented legacy subscription number. SNEL city sandbox returns its fixed network, unverified-meter notice and sandbox marker without LIVE amount limits.

Handle each returned field independently. Do not require `additionalInfo`, `address`, a subscription, price, expiry or limit for every lookup. Do not infer LIVE availability, current offers, future periods or financial success from a sandbox fixture. Keep existing catalogue, payment validation, idempotency, status and webhook behavior unchanged.

## SNEL city electricity

SNEL city lookups can include a localized, time-aware delivery notice and optional `additionalInfo.paymentRequirements.estimatedProcessingTime`. The estimate follows service hours in the selected city's timezone: Kinshasa uses `Africa/Kinshasa`; Goma and Bukavu use `Africa/Lubumbashi`. `calculatedAt`, `expectedFrom`, `expectedBy` and optional `nextOpeningAt` are UTC instants; `minSeconds`/`maxSeconds` are remaining seconds from `calculatedAt`. `timeZone`, `timeZoneLabel` and `withinWorkingHours` provide context. Display the supplied `notes` as plain text, preserving line breaks. They start with ATTENTION, use broad delivery periods such as “tomorrow morning (before noon)” relative to the service city's date at `calculatedAt`, explain that orders remain accepted outside office hours, and end with the SNEL office reassurance. They avoid exact clock times and allow for delays; do not present structured timestamps as guaranteed deadlines. Custom closures longer than one day use “in N days”. Refresh the lookup near payment time so relative wording stays current. Missing estimates remain supported. An estimate is not a completion guarantee; never repay an accepted purchase because its estimated deadline passed.

Use the city-specific product code from the catalog:

| Product code | City | Lookup network |
| --- | --- | --- |
| `SNEL_GOMA` | Goma | `GOMA` |
| `SNEL_BUKAVU` | Bukavu | `BKV` |
| `SNEL_KINSHASA` | Kinshasa | `KINSHASA` |

All three have `name: SNEL` and `category: ELECTRICITY`. These remain separate, supported product codes; clients can group them under one SNEL heading and present a city picker locally, then submit the selected city code. Select by **code**, since the shared name does not identify a city. There is no planned requirement to migrate these requests to the original `SNEL` code, which keeps its existing behavior. Products and offers retain their current response schemas; these city products have no packages or options.

```json
{
  "billProductCode": "SNEL_GOMA",
  "accountNumber": "099000000000",
  "amount": 10,
  "currency": "USD",
  "orderReference": "snel-order-1"
}
```

Send the same standard `POST /bill-payments` request with an `Idempotency-Key`. No `additionalInfo`, provider account or network field is required. The selected product fixes the network; extra input cannot switch its city.

The meter must be a **string of 11–13 digits**, preserving any leading zero. Lookup checks its format only: **SNEL cannot verify that the meter exists or return its owner's name**. Confirm the city and meter with the customer before purchase; when collecting it in a form, ask for the meter twice. A token bought for the wrong meter is lost. Malformed meters are rejected before creating a payment or debiting a wallet in both LIVE and SANDBOX.

Lookup returns no invented name or TV subscription. For example, a LIVE response may contain:

```json
{
  "accountNumber": "099000000000",
  "additionalInfo": {
    "paymentRequirements": {
      "network": "GOMA",
      "meterVerified": false,
      "minAmount": 2.28,
      "maxAmount": 227.27,
      "currency": "USD",
      "notice": "Check the city and meter number carefully before paying. Your code usually arrives within 30 minutes, sometimes within 4 hours, or the next morning for an evening purchase. Do not pay again while the payment is processing."
    }
  }
}
```

The amounts above are examples. LIVE limits come from the worker's current daily cache, with no provider call on the lookup/quote request path. They are always in **USD**, even when a different display/wallet currency is selected. The shared engine validates the USD-equivalent purchase amount, excluding fees, during fee preview and before accepting/funding the purchase. Missing/stale configuration or a closed service rejects new purchases; do not hardcode limits or treat a successful format check as purchase authorization.

Tell the customer to remain patient: delivery usually takes under 30 minutes during the day, can take four hours, and an evening purchase can arrive the next morning. Keep the payment pending until the final result. Poll Fondeka at most once every 15 minutes while waiting, or use its signed terminal webhook. **Never send a new purchase while the original is ACCEPTED or PROCESSING.** After a timeout, retry only the same request with the same idempotency key.

On completion, the payment response, `/receipt` response and `business_api.bill_payment.completed` webhook include `receipt.tokens` and `receipt.kwh` when delivered; `/receipt` nests these under `details`. Deliver the token to the customer at that point. A failed payment uses the existing failure/refund contract; always inspect `refunded`.

SANDBOX stays isolated from Umeme, real wallets and real electricity. It returns `sandbox: true` and `meterVerified: false` in lookup requirements without live daily limits, uses the normal short sandbox processing cycle, and returns a nonpayable test token. Completed SNEL sandbox receipts include synthetic kWh using the existing estimate fixture of 5 kWh per requested fiat unit. For example, 10 USD returns `kwh: "50.00"`. These values do not predict LIVE prices, limits or energy.

## Status, receipts and webhooks

HTTP `202` means accepted, not completed. Keep the original `fondekaReference` and poll `/bill-payments/{reference}` or consume the existing signed `business_api.bill_payment.completed` / `business_api.bill_payment.failed` webhook.

Payment responses retain reference/correlation, environment, `billProductCode`, account, status, amounts, refund state, delivery details and safe failure information. Product, offer and option database IDs are omitted from all bill resources and bill webhooks. Redundant service/action fields and internal fee breakdowns are omitted from bill HTTP resources. Receipt responses retain tokens and results; nested TV data excludes internal costs/configuration. History uses the same compact payment resource.

An available original provider PDF may optionally enrich `receipt.providerDocuments`. Missing/empty documents have no bearing on payment success. A document added later appears on a later payment/receipt read; do not repeat the payment or wait for a file to treat a confirmed purchase as completed. A document is not guaranteed for every purchase. Existing OpenAPI receipt objects already permit these optional fields; there is no version or request change.

`ACCEPTED` and `PROCESSING` are unresolved. Do not submit a replacement while an outcome is uncertain. `FAILED` does not necessarily mean refunded: inspect `refunded`. Existing TV provider review policy can retain rejected or uncertain purchases for operational review without a terminal webhook. That policy is unchanged.

Use the same idempotency key and equivalent normalized input after a timeout. Equivalent flat biller-specific inputs and the `additionalInfo` format map to the same internal intent, so regrouping values does not create another debit. Retain opaque string values exactly on retries. Changed intent returns `409 IDEMPOTENCY_CONFLICT`.

Webhook event names, signing, delivery retries and business/environment scoping are unchanged. Bill webhook data identifies the product by `billProductCode`. LIVE and SANDBOX share these paths. Sandbox remains provider-free and supports the existing advertised `X-Simulate-Error-Code` outcomes.

## Follow-up actions

```http
POST /business-api/v1/businesses/42/bill-payments/TX123/actions
```

```json
{"action":"REACTIVATE"}
```

The action envelope is extensible; the server currently supports `REACTIVATE` for an owned, completed TV subscription. It uses the originally captured subscriber and subscription, accepts no replacement details and creates no payment, debit or additional bill-payment webhook. Existing queue deduplication and sandbox behavior remain authoritative. Unsupported actions are rejected without side effects. Future actions can use the same URL and optional `additionalInfo` after backend support is added.

Existing `/bill-payments/{reference}/reactivate` requests remain accepted as a deprecated alias. Existing flat payment fields and lookup `metaData` strings remain accepted for compatibility; new integrations should use `additionalInfo`.

No financial engine, pricing, provider execution, refund policy, wallet behavior or enrollment flow was changed by this contract restructuring. No new migration is required for the restructuring; the original bill API migration is still required for installations that have not enabled bill payments yet.

## Estimate electricity before paying

```http
POST /business-api/v1/businesses/42/bill-products/SOCODEE/electricity-estimate
X-API-Key: <your server-side key>
Content-Type: application/json
```

```json
{"amount":10,"currency":"USD"}
```

`amount` is the bill principal, excluding fees, with at most two decimal places. Use an available electricity product code from the catalog. No account number, Idempotency-Key or funded wallet is required.

A successful response contains `environment`, `billProductCode`, `amount`, `currency`, `estimatedKwh`, `calculatedAt` and `binding: false`. LIVE uses the same configured kWh rate, currency conversion and provider rounding as the fee preview. If no positive kWh rate is configured, `estimatedKwh` is `null`; display “Estimate unavailable”, never zero. This endpoint returns no internal fee, FX or provider configuration.

The estimate creates no payment, token, wallet movement or reservation and calls no provider. Actual delivered energy may differ; confirm it using the completed bill payment receipt. The LIVE payment launch switch does not block estimates, but normal Business ownership, access, product eligibility and request limits still apply. Debounce repeated estimates and honor Retry-After.

SANDBOX is explicitly synthetic: 5 kWh per requested fiat unit, regardless of currency. For example, 10 USD returns 50 kWh. It uses no live fee engine, FX or providers, and delivers no electricity.

## Category availability

Electricity, water and TV can launch independently. The bill product catalog lists only categories enabled for the authenticated account. A new payment for a disabled category returns HTTP 403 `FEATURE_DISABLED` before provider validation, payment creation or a wallet debit. This applies to LIVE and SANDBOX.

Accepted payments remain readable and replayable with their original idempotency key and normalized request even if the category is later disabled. Status, receipts and existing TV reactivation remain available under their existing ownership and access checks. Category launch controls do not change queued execution, refunds, existing product eligibility or the separate LIVE payment launch switch.
## REGIDESO invoice payments

For REGIDESO, first call `GET /business-api/v1/businesses/{businessId}/bill-products/REGIDESO/provinces`. Display the returned local names and retain the selected numeric `id`. Send it as `additionalInfo.provinceId` on lookup, fee quote and payment. Lookup echoes `additionalInfo.provinceId` and `provinceName`. Reset the account/invoice/quote context when the province changes. Provider acronyms and UUIDs are never client inputs. Older clients that omit the ID use a configured default, if one exists.

When REGIDESO has been configured and activated, LIVE account lookup can return `additionalInfo.invoices` and `additionalInfo.outstandingBalances`. Each invoice includes its printed number/date, original `amount`, `paidAmount`, remaining `balance`, native `currency`, and `status` (`UNPAID`, `PARTIALLY_PAID` or `PAID`). Only select invoices whose `payable` is true. `paymentBalance`/`paymentCurrency` identify the supported route's invoice balance; these can differ from the native invoice currency when REGIDESO supplies a conversion. Monetary fields are exact decimal strings. Totals keep currencies separate. `additionalInfo.paymentRequirements` includes the configured province, `partialPaymentAllowed`, `invoiceSelectionOrder`, `invoiceSelectionAllowed`, and `invoicePaymentCurrency`.

Submit the normal customer number and amount. Optionally send `additionalInfo.invoiceId` to pay one invoice; use the opaque `invoiceId`, not its printed `invoiceNumber`. Otherwise Fondeka selects the oldest unpaid invoices covering the amount. REGIDESO quotes check the account and selected invoice using the final provider amount. Acceptance validates fresh balances again before collecting funds. Missing, paid or overpaid selections are rejected rather than silently paying another invoice. The receipt can contain `invoicePayments` with the provider reference, customer name, agency, local province, invoice dates/numbers, native invoice amounts and confirmed allocations. The Business API uses `receipt.invoicePayments` without the mobile wrapper. Ignore these optional fields when absent. Clients do not call REGIDESO or send its API key or provider province-routing configuration.

REGIDESO activation and provider UAT are separate from the Fondeka API sandbox, which remains synthetic.
