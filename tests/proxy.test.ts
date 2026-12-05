import { test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { allowedProxyRoute } from "../src/lib/proxy-policy";
import { GET, POST, PATCH } from "../src/app/api/backend/[...path]/route";

test("portal can read pending approval context but cannot approve, reject or manage any device", () => {
  const pending = "customer-api/devices/replacement/pending";
  assert.equal(allowedProxyRoute(pending, "GET"), true);
  for (const method of ["POST", "PUT", "PATCH", "DELETE"])
    assert.equal(allowedProxyRoute(pending, method), false);
  for (const path of [
    "customer-api/devices/replacement/request-1/approve",
    "customer-api/devices/replacement/request-1/reject",
    "customer-api/devices/replacement/approve",
    "customer-api/devices/phone/approve",
    "customer-api/devices/phone/reject",
    "customer-api/devices/settings",
    "customer-api/devices",
  ])
    for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE"])
      assert.equal(allowedProxyRoute(path, method), false, `${method} ${path}`);
});

test("pending device details forward the browser ID with WEB context and require login", async () => {
  const originalFetch = globalThis.fetch;
  const originalBase = process.env.FONDEKA_API_BASE_URL;
  process.env.FONDEKA_API_BASE_URL = "https://backend.example";
  let calls = 0;
  globalThis.fetch = async (url, init) => {
    calls++;
    assert.equal(String(url), "https://backend.example/customer-api/devices/replacement/pending");
    assert.equal(init?.method, "GET");
    assert.equal(init?.cache, "no-store");
    const headers = new Headers(init?.headers);
    assert.equal(headers.get("Authorization"), "Bearer customer.token");
    assert.equal(headers.get("X-Device-Id"), "browser");
    assert.equal(headers.get("X-Device-Platform"), "WEB");
    assert.equal(headers.get("X-Device-Session"), null);
    return Response.json({ status: "PENDING", newDeviceId: "browser", approverDevices: [] });
  };
  const url = "http://localhost:4200/api/backend/customer-api/devices/replacement/pending";
  const params = {
    params: Promise.resolve({ path: ["customer-api", "devices", "replacement", "pending"] }),
  };
  try {
    assert.equal((await GET(new NextRequest(url), params)).status, 401);
    assert.equal(calls, 0);
    const response = await GET(
      new NextRequest(url, {
        headers: {
          Authorization: "Bearer customer.token",
          "X-Device-Id": "browser",
        },
      }),
      params,
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalBase === undefined) delete process.env.FONDEKA_API_BASE_URL;
    else process.env.FONDEKA_API_BASE_URL = originalBase;
  }
});

test("Business details allow only GET and PATCH of an exact customer Business resource", () => {
  for (const method of ["GET", "PATCH"])
    assert.equal(allowedProxyRoute("customer-api/businesses/42", method), true);
  for (const method of ["POST", "PUT", "DELETE"])
    assert.equal(allowedProxyRoute("customer-api/businesses/42", method), false);
  for (const path of [
    "customer-api/businesses",
    "customer-api/businesses/42/",
    "customer-api/businesses/42/extra",
    "customer-api/businesses/42/../43",
    "customer-api/businesses/name",
    "admin-api/businesses/42",
    "business-api/v1/businesses/42",
  ])
    assert.equal(allowedProxyRoute(path, "PATCH"), false);
});

test("Business PATCH preserves its exact partial body and customer/device context, with CSRF and no-store", async () => {
  const originalFetch = globalThis.fetch;
  const originalBase = process.env.FONDEKA_API_BASE_URL;
  process.env.FONDEKA_API_BASE_URL = "https://backend.example";
  const body = JSON.stringify({ name: "Atelier Kin", legalName: null });
  let calls = 0;
  globalThis.fetch = async (url, init) => {
    calls++;
    assert.equal(String(url), "https://backend.example/customer-api/businesses/42");
    assert.equal(init?.method, "PATCH");
    assert.equal(init?.body, body);
    const headers = new Headers(init?.headers);
    assert.equal(headers.get("Authorization"), "Bearer customer.token.signature");
    assert.equal(headers.get("X-Device-Id"), "browser-42");
    assert.equal(headers.get("X-Device-Session"), "verified-device");
    assert.equal(headers.get("X-Device-Platform"), "WEB");
    assert.equal(headers.get("Accept-Language"), "fr");
    assert.equal(headers.get("X-API-Key"), null);
    assert.equal(init?.cache, "no-store");
    return Response.json({ id: 42, name: "Atelier Kin", legalName: null });
  };
  const params = { params: Promise.resolve({ path: ["customer-api", "businesses", "42"] }) };
  const url = "http://localhost:4200/api/backend/customer-api/businesses/42";
  const headers = {
    Authorization: "Bearer customer.token.signature",
    "X-Device-Id": "browser-42",
    "X-Device-Session": "verified-device",
    "Accept-Language": "fr",
    "X-API-Key": "must-not-forward",
  };
  try {
    assert.equal(
      (await PATCH(new NextRequest(url, { method: "PATCH", body }), params)).status,
      401,
    );
    assert.equal(
      (
        await PATCH(
          new NextRequest(url, {
            method: "PATCH",
            body,
            headers: { ...headers, Origin: "https://foreign.example" },
          }),
          params,
        )
      ).status,
      403,
    );
    assert.equal(calls, 0);
    const response = await PATCH(
      new NextRequest(url, {
        method: "PATCH",
        body,
        headers: { ...headers, Origin: "http://localhost:4200" },
      }),
      params,
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), { id: 42, name: "Atelier Kin", legalName: null });
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalBase === undefined) delete process.env.FONDEKA_API_BASE_URL;
    else process.env.FONDEKA_API_BASE_URL = originalBase;
  }
});

test("the portal gateway permits scoped credential management but rejects payment/admin mutations", () => {
  assert.equal(allowedProxyRoute("customer-api/businesses/42/api-keys", "GET"), true);
  assert.equal(allowedProxyRoute("customer-api/businesses/42/api-keys", "POST"), true);
  assert.equal(allowedProxyRoute("customer-api/businesses/42/api-keys/8", "DELETE"), true);
  for (const method of ["DELETE", "PATCH", "PUT"])
    assert.equal(allowedProxyRoute("customer-api/businesses/42/api-keys", method), false);
  for (const path of [
    "admin-api/businesses/42/api-keys",
    "business-api/v1/businesses/42/collections",
    "customer-api/businesses/../../admin-api",
    "https://evil.example",
    "customer-api/businesses/42/../43/api-keys",
  ])
    assert.equal(allowedProxyRoute(path, "POST"), false);
});
test("gateway requires customer bearer authentication before contacting the backend", async () => {
  const response = await GET(
    new NextRequest("http://localhost:4200/api/backend/customer-api/businesses"),
    { params: Promise.resolve({ path: ["customer-api", "businesses"] }) },
  );
  assert.equal(response.status, 401);
  assert.equal(response.headers.get("cache-control"), "no-store");
});
test("catalog proxy permits only an exact owned-Business GET route", () => {
  assert.equal(allowedProxyRoute("customer-api/businesses/42/api-catalog", "GET"), true);
  for (const method of ["POST", "PUT", "PATCH", "DELETE"])
    assert.equal(allowedProxyRoute("customer-api/businesses/42/api-catalog", method), false);
  for (const path of [
    "customer-api/businesses/api-catalog",
    "customer-api/businesses/42/api-catalog/extra",
    "customer-api/businesses/42/api-catalog/",
    "customer-api/businesses/42/../43/api-catalog",
    "customer-api/businesses/not-an-id/api-catalog",
    "business-api/v1/businesses/42/api-catalog",
    "admin-api/businesses/42/api-catalog",
  ])
    assert.equal(allowedProxyRoute(path, "GET"), false);
});
test("catalog forwards customer identity, device proof and locale with no-store and no API key", async () => {
  const originalFetch = globalThis.fetch;
  const originalBase = process.env.FONDEKA_API_BASE_URL;
  process.env.FONDEKA_API_BASE_URL = "https://backend.example";
  let calls = 0;
  globalThis.fetch = async (url, init) => {
    calls++;
    assert.equal(
      String(url),
      "https://backend.example/customer-api/businesses/42/api-catalog?currency=KES",
    );
    const headers = new Headers(init?.headers);
    assert.equal(headers.get("Authorization"), "Bearer customer.token.signature");
    assert.equal(headers.get("X-Device-Id"), "browser-42");
    assert.equal(headers.get("X-Device-Session"), "trusted-session");
    assert.equal(headers.get("Accept-Language"), "fr");
    assert.equal(headers.get("X-API-Key"), null);
    assert.equal(init?.cache, "no-store");
    return Response.json({ paymentMethods: [], cryptoNetworks: [] });
  };
  const params = {
    params: Promise.resolve({ path: ["customer-api", "businesses", "42", "api-catalog"] }),
  };
  const url =
    "http://localhost:4200/api/backend/customer-api/businesses/42/api-catalog?currency=KES";
  try {
    const unauthorized = await GET(new NextRequest(url), params);
    assert.equal(unauthorized.status, 401);
    assert.equal(calls, 0);
    const response = await GET(
      new NextRequest(url, {
        headers: {
          Authorization: "Bearer customer.token.signature",
          "X-Device-Id": "browser-42",
          "X-Device-Session": "trusted-session",
          "Accept-Language": "fr",
          "X-API-Key": "never-forward",
        },
      }),
      params,
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), { paymentMethods: [], cryptoNetworks: [] });
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalBase === undefined) delete process.env.FONDEKA_API_BASE_URL;
    else process.env.FONDEKA_API_BASE_URL = originalBase;
  }
});
test("gateway forwards device proof and filters, never cookies or API keys", async () => {
  const originalFetch = globalThis.fetch;
  const originalBase = process.env.FONDEKA_API_BASE_URL;
  process.env.FONDEKA_API_BASE_URL = "https://backend.example";
  let upstream: { url: string; init?: RequestInit } | undefined;
  globalThis.fetch = async (url, init) => {
    upstream = { url: String(url), init };
    return Response.json({ content: [], totalElements: 0 });
  };
  try {
    const response = await GET(
      new NextRequest(
        "http://localhost:4200/api/backend/customer-api/businesses/42/api-transactions?status=PROCESSING&currency=CDF",
        {
          headers: {
            Authorization: "Bearer header.payload.signature",
            "X-Device-Id": "browser-123",
            "X-Device-Session": "proof-token",
            "X-API-Key": "must-not-forward",
            Cookie: "must-not-forward",
          },
        },
      ),
      {
        params: Promise.resolve({ path: ["customer-api", "businesses", "42", "api-transactions"] }),
      },
    );
    assert.equal(response.status, 200);
    assert.equal(
      upstream?.url,
      "https://backend.example/customer-api/businesses/42/api-transactions?status=PROCESSING&currency=CDF",
    );
    const headers = new Headers(upstream?.init?.headers);
    assert.equal(headers.get("X-Device-Id"), "browser-123");
    assert.equal(headers.get("X-Device-Session"), "proof-token");
    assert.equal(headers.get("X-Device-Platform"), "WEB");
    assert.equal(headers.get("X-API-Key"), null);
    assert.equal(headers.get("Cookie"), null);
    assert.equal(upstream?.init?.redirect, "error");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalBase === undefined) delete process.env.FONDEKA_API_BASE_URL;
    else process.env.FONDEKA_API_BASE_URL = originalBase;
  }
});
test("gateway rejects cross-origin writes", async () => {
  const response = await POST(
    new NextRequest("http://localhost:4200/api/backend/customer-api/payment_requests", {
      method: "POST",
      headers: { Authorization: "Bearer token", Origin: "https://another.example" },
      body: "{}",
    }),
    { params: Promise.resolve({ path: ["customer-api", "payment_requests"] }) },
  );
  assert.equal(response.status, 403);
});
