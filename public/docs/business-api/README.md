> Bill payments are available when enabled for your account. Check the API guides in your portal for availability.

# Fondeka Business API

Collect and send payments through mobile money and crypto, settling in your account's fiat wallets. Start in sandbox with virtual money, then use live credentials when your integration is ready.

Merchant requests use a Business-specific `X-API-Key`.

New API keys start with `fdk_live_` or `fdk_sandbox_`. Existing `fdk_biz_live_` / `fdk_biz_` LIVE and `fdk_biz_sandbox_` / `fdk_biz_test_` SANDBOX keys remain valid. The stored credential determines its environment; changing the prefix does not switch it. See the [credential setup](quickstart.md) for generation, masking and webhook configuration.

| Start here | What you will build |
| --- | --- |
| [Quickstart](quickstart.md) | Your first collection, verified webhook and payout |
| [Mobile-money collections](guides/mobile-money-collection.md) | Collect from a customer's phone |
| [Mobile-money payouts](guides/mobile-money-payout.md) | Send funds to a recipient's phone |
| [Crypto collections](guides/crypto-collection.md) | Create an invoice and receive fiat settlement |
| [Crypto payouts](guides/crypto-payout.md) | Pay a crypto address from a fiat wallet |
| [Airtime and data bundles](guides/recharges.md) | Send airtime or buy a specific bundle from a fiat wallet |
| [Bill payments](guides/bill-payments.md) | Pay bills through one extensible request and compact responses |
| [Payment quotes and price limits](payment-quotes-and-price-limits.md) | Preview destination-aware fees and reject price increases |
| [Amounts, wallets and payment states](concepts.md) | Understand the financial effects |
| [Webhooks](webhooks.md) | Verify, persist and process terminal events |
| [Error codes](errors.md) | Discover endpoint errors and select supported sandbox failures |
| [Request rate limits](errors.md#request-rate-limits) | Handle HTTP 429, Retry-After and shared request budgets |
| [Retry-After handling](errors.md#retry-after-client-handling) | Read the response header, wait in seconds and retry the same intent safely |
| [Testing and troubleshooting](testing.md) | Simulate outcomes, fund wallets and retry safely |
| [Go live](go-live.md) | Prepare production credentials and operations |
| [Changelog](changelog.md) | Track the published contract |

Download [OpenAPI v1](openapi.v1.json) for the complete endpoint, parameter, response and callback reference. Import the [sandbox Postman collection](postman.v1.json) to explore requests. These files can power a documentation site independently of the backend's runtime documentation endpoints.

Base URL: `https://api.fondeka.com`. LIVE and SANDBOX use the same routes. The credential determines the environment; a URL or client-side environment label does not switch it.

The API major version is `/business-api/v1`. The OpenAPI `info.version` identifies the documentation contract release. Only documented merchant endpoints are part of this contract. Available payment routes and currencies depend on configuration; an enum value alone is not an availability guarantee.

Crypto collections use the existing invoice address, token quantity, network, expiry, polling and signed webhook contract. Customers may pay from any compatible wallet or exchange; no sender registration or additional client API call is required. See the [crypto collections](guides/crypto-collection.md).
