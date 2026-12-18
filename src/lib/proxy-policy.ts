const routes: [RegExp, string[]][] = [
  [
    /^customer-api\/resellers\/(me|onboarding|rewards|entries|enrollment-payment-methods|enrollment-payments\/(?:current|[1-9][0-9]*))$/,
    ["GET"],
  ],
  [/^customer-api\/resellers\/(enroll|redeem|enrollment-payments)$/, ["POST"]],
  [
    /^customer-api\/bill-products(?:\/[1-9][0-9]*\/offers|\/offers\/[1-9][0-9]*\/options)?$/,
    ["GET"],
  ],
  [
    /^customer-api\/bill-payments\/bill-products\/[1-9][0-9]*\/(?:provinces|accounts\/[A-Za-z0-9_+@][A-Za-z0-9_+@.,: -]{0,253})$/,
    ["GET"],
  ],
  [/^customer-api\/bill-payments\/bill-products\/[1-9][0-9]*\/pay$/, ["POST"]],
  [/^customer-api\/commerce\/stores\/\d+\/expenses$/, ["GET", "POST"]],
  [
    /^customer-api\/commerce\/stores\/\d+\/expenses\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\/history$/i,
    ["GET"],
  ],
  [
    /^customer-api\/commerce\/stores\/\d+\/expenses\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\/(corrections|voids)$/i,
    ["POST"],
  ],
  [/^customer-api\/commerce\/products\/\d+\/training$/, ["GET", "PUT"]],
  [/^customer-api\/commerce\/products\/\d+\/training\/assets\/presign$/, ["POST"]],
  [
    /^customer-api\/commerce\/products\/\d+\/training\/materials\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\/access$/,
    ["GET"],
  ],
  [/^customer-api\/commerce\/trainings(?:\/\d+)?$/, ["GET"]],
  [
    /^customer-api\/commerce\/trainings\/\d+\/materials\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\/access$/,
    ["GET"],
  ],
  [
    /^customer-api\/commerce\/trainings\/\d+\/materials\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\/progress$/,
    ["PATCH"],
  ],
  [/^customer-api\/devices\/(register|challenge|verify)$/, ["POST"]],
  [/^customer-api\/devices\/status$/, ["GET"]],
  [/^customer-api\/devices\/replacement\/pending$/, ["GET"]],
  [/^customer-api\/fees$/, ["GET"]],
  [/^customer-api\/payment_methods$/, ["GET"]],
  [/^customer-api\/business-tools\/access$/, ["GET"]],
  [
    /^customer-api\/business-tools\/tools(?:\/(PAYMENT_REQUESTS|ONLINE_STORES|POS|API)\/access)?$/,
    ["GET"],
  ],
  [/^customer-api\/business-tools\/subscriptions$/, ["POST"]],
  [
    /^customer-api\/business-tools\/subscriptions\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/,
    ["GET"],
  ],
  [/^customer-api\/transactions\/\d+$/, ["GET"]],
  [/^customer-api\/crypto-networks\/payment-methods\/\d+\/networks$/, ["GET"]],
  [/^customer-api\/commerce\/stores$/, ["GET", "POST"]],
  [/^customer-api\/commerce\/stores\/shared$/, ["GET"]],
  [/^customer-api\/commerce\/stores\/\d+$/, ["GET", "PATCH"]],
  [/^customer-api\/commerce\/stores\/\d+\/deletion-(challenges|confirmations)$/, ["POST"]],
  [/^customer-api\/commerce\/stores\/\d+\/pos\/correction-policy$/, ["PATCH"]],
  [
    /^customer-api\/commerce\/stores\/\d+\/pos\/orders\/[A-Za-z0-9_-]+\/(payments|corrections|voids)$/,
    ["POST"],
  ],
  [
    /^customer-api\/commerce\/stores\/\d+\/pos\/orders\/[A-Za-z0-9_-]+\/corrections\/quote$/,
    ["POST"],
  ],
  [/^customer-api\/commerce\/stores\/\d+\/reports\/sales\/exports$/, ["POST"]],
  [/^customer-api\/commerce\/stores\/\d+\/reports\/sales\/exports\/[A-Za-z0-9_-]+$/, ["GET"]],
  [/^customer-api\/commerce\/stores\/\d+\/products$/, ["GET", "POST"]],
  [/^customer-api\/commerce\/products\/\d+$/, ["GET", "PATCH"]],
  [/^customer-api\/commerce\/stores\/\d+\/orders$/, ["GET"]],
  [/^customer-api\/commerce\/stores\/\d+\/pos\/orders(?:\/quote)?$/, ["POST"]],
  [/^customer-api\/commerce\/stores\/\d+\/pos\/payments\/quote$/, ["POST"]],
  [/^customer-api\/commerce\/stores\/\d+\/pos\/orders\/[A-Za-z0-9_-]+$/, ["GET"]],
  [
    /^customer-api\/commerce\/stores\/\d+\/pos\/orders\/[A-Za-z0-9_-]+\/payments\/(start|quote)$/,
    ["POST"],
  ],
  [/^customer-api\/payment_requests$/, ["GET", "POST"]],
  [/^customer-api\/payment_requests\/\d+$/, ["GET", "PUT", "DELETE"]],
  [/^customer-api\/payment_requests\/\d+\/cancel$/, ["PATCH"]],
  [/^customer-api\/payment_requests\/type-settings$/, ["GET"]],
  [/^customer-api\/payment_requests\/\d+\/payments$/, ["GET"]],
  [/^customer-api\/payment_requests\/\d+\/collect$/, ["POST"]],
  [/^customer-api\/commerce\/stores\/\d+\/pos\/products\/search$/, ["GET"]],
  [/^customer-api\/commerce\/stores\/\d+\/customers$/, ["GET", "POST"]],
  [/^customer-api\/commerce\/stores\/\d+\/customers\/\d+$/, ["GET", "PATCH", "DELETE"]],
  [/^customer-api\/commerce\/stores\/\d+\/customers\/\d+\/orders$/, ["GET"]],
  [/^customer-api\/commerce\/stores\/\d+\/staff$/, ["GET", "POST"]],
  [/^customer-api\/commerce\/stores\/\d+\/staff\/\d+$/, ["GET", "PATCH", "DELETE"]],
  [/^customer-api\/commerce\/stores\/\d+\/reports\/(sales|pos)$/, ["GET"]],
  [/^customer-api\/commerce\/orders\/[A-Za-z0-9_-]+$/, ["GET"]],
  [/^customer-api\/commerce\/orders\/[A-Za-z0-9_-]+\/payments\/(start|quote)$/, ["POST"]],
  [/^customer-api\/commerce\/checkouts\/\d+\/payments\/quote$/, ["POST"]],
  [/^customer-api\/commerce\/stores\/\d+\/products\/digital-assets\/presign$/, ["POST"]],
  [/^customer-api\/storage\/presign$/, ["POST"]],
  [/^customer-api\/storage\/object$/, ["DELETE"]],
  [/^customer-api\/accounts\/my-account$/, ["GET"]],
  [/^customer-api\/kyc\/enhanced-verification$/, ["POST"]],
  [/^customer-api\/kyc\/enhanced-verification\/latest$/, ["GET"]],
  [/^customer-api\/fiat-wallets(?:\/currencies)?$/, ["GET"]],
  [/^customer-api\/businesses$/, ["GET"]],
  [/^customer-api\/businesses\/\d+$/, ["GET", "PATCH"]],
  [/^customer-api\/businesses\/\d+\/api-catalog$/, ["GET"]],
  [/^customer-api\/businesses\/\d+\/api-bill-products$/, ["GET"]],
  [/^customer-api\/businesses\/\d+\/api-error-codes$/, ["GET"]],
  [/^customer-api\/businesses\/\d+\/api-keys$/, ["GET", "POST"]],
  [/^customer-api\/businesses\/\d+\/api-keys\/\d+$/, ["DELETE"]],
  [/^customer-api\/businesses\/\d+\/api-keys\/\d+\/webhook$/, ["PATCH"]],
  [/^customer-api\/businesses\/\d+\/api-wallets$/, ["GET"]],
  [/^customer-api\/businesses\/\d+\/sandbox-wallets\/[A-Z]{3}\/entries$/, ["GET"]],
  [/^customer-api\/businesses\/\d+\/sandbox-wallets\/top-ups$/, ["POST"]],
  [/^customer-api\/businesses\/\d+\/sandbox-wallets\/convert(?:\/quote)?$/, ["POST"]],
  [/^customer-api\/businesses\/\d+\/api-transactions(?:\/[A-Za-z0-9_-]+)?$/, ["GET"]],
];
export function allowedProxyRoute(path: string, method: string) {
  return routes.some(([pattern, methods]) => pattern.test(path) && methods.includes(method));
}
export function forwardsIdempotencyKey(path: string, method: string) {
  return (
    method === "POST" &&
    (/^customer-api\/commerce\/stores\/\d+\/expenses(?:\/[a-f0-9-]{36}\/(?:corrections|voids))?$/i.test(
      path,
    ) ||
      /^customer-api\/businesses\/\d+\/sandbox-wallets\/(top-ups|convert)$/.test(path) ||
      /^customer-api\/commerce\/stores\/\d+\/pos\/orders\/[A-Za-z0-9_-]+\/(payments|corrections|voids)$/.test(
        path,
      ) ||
      /^customer-api\/commerce\/stores\/\d+\/reports\/sales\/exports$/.test(path))
  );
}
export function proxyBodyLimit(path: string, method: string) {
  return method === "PUT" && /^customer-api\/commerce\/products\/\d+\/training$/.test(path)
    ? 64 * 1024 * 1024
    : 64_000;
}
