import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { allowedProxyRoute } from "../src/lib/proxy-policy";
import { GET, POST } from "../src/app/api/backend/[...path]/route";

test("enhanced verification exposes only the customer's submission and latest-status routes", () => {
  for (const [path, verb] of [
    ["customer-api/kyc/enhanced-verification", "POST"],
    ["customer-api/kyc/enhanced-verification/latest", "GET"],
  ]) {
    for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE"])
      assert.equal(allowedProxyRoute(path, method), method === verb);
    assert.equal(allowedProxyRoute(path + "/extra", verb), false);
  }
  for (const path of [
    "admin-api/kyc/enhanced-verification",
    "customer-api/kyc/enhanced-verification/approve",
    "customer-api/kyc/enhanced-verification/1",
    "customer-api/kyc/start",
  ])
    assert.equal(allowedProxyRoute(path, "POST"), false);
});

test("KYC submission preserves customer/device identity, locale, original payload and CSRF protection", async () => {
  const originalFetch = globalThis.fetch,
    originalBase = process.env.FONDEKA_API_BASE_URL;
  process.env.FONDEKA_API_BASE_URL = "https://backend.example";
  const body = JSON.stringify({
    purpose: "FORCED_ACCOUNT_VERIFICATION",
    documents: [{ type: "POLICE_RECORD", url: "https://storage.example/enhanced-kyc/1/proof.pdf" }],
  });
  let calls = 0;
  globalThis.fetch = async (url, init) => {
    calls++;
    assert.equal(String(url), "https://backend.example/customer-api/kyc/enhanced-verification");
    assert.equal(init?.method, "POST");
    assert.equal(init?.body, body);
    assert.equal(init?.cache, "no-store");
    const headers = new Headers(init?.headers);
    assert.equal(headers.get("Authorization"), "Bearer customer.token");
    assert.equal(headers.get("X-Device-Id"), "browser");
    assert.equal(headers.get("X-Device-Session"), "proof");
    assert.equal(headers.get("X-Device-Platform"), "WEB");
    assert.equal(headers.get("Accept-Language"), "fr");
    assert.equal(headers.get("X-API-Key"), null);
    return Response.json({ id: 8, status: "PENDING" });
  };
  const params = {
    params: Promise.resolve({ path: ["customer-api", "kyc", "enhanced-verification"] }),
  };
  const url = "https://portal.example/api/backend/customer-api/kyc/enhanced-verification";
  const headers = {
    Authorization: "Bearer customer.token",
    "X-Device-Id": "browser",
    "X-Device-Session": "proof",
    "Accept-Language": "fr",
    "X-API-Key": "do-not-forward",
  };
  try {
    assert.equal((await POST(new NextRequest(url, { method: "POST", body }), params)).status, 401);
    assert.equal(
      (
        await POST(
          new NextRequest(url, {
            method: "POST",
            body,
            headers: { ...headers, Origin: "https://foreign.example" },
          }),
          params,
        )
      ).status,
      403,
    );
    assert.equal(calls, 0);
    const response = await POST(
      new NextRequest(url, {
        method: "POST",
        body,
        headers: { ...headers, Origin: "https://portal.example" },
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

test("no prior submission is forwarded as 204, without inventing a pending or approved result", async () => {
  const originalFetch = globalThis.fetch,
    originalBase = process.env.FONDEKA_API_BASE_URL;
  process.env.FONDEKA_API_BASE_URL = "https://backend.example";
  globalThis.fetch = async () => new Response(null, { status: 204 });
  try {
    const response = await GET(
      new NextRequest(
        "https://portal.example/api/backend/customer-api/kyc/enhanced-verification/latest",
        { headers: { Authorization: "Bearer customer.token" } },
      ),
      {
        params: Promise.resolve({
          path: ["customer-api", "kyc", "enhanced-verification", "latest"],
        }),
      },
    );
    assert.equal(response.status, 204);
    assert.equal(await response.text(), "");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalBase === undefined) delete process.env.FONDEKA_API_BASE_URL;
    else process.env.FONDEKA_API_BASE_URL = originalBase;
  }
});
