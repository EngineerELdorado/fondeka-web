import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as contract from "../src/lib/enhanced-kyc";

const source = ts.transpileModule(readFileSync("src/lib/enhanced-kyc-client.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const pdf = new File(["%PDF-1.7\nfictional test document"], "proof.pdf", {
  type: "application/pdf",
});
const document = contract.kycDocuments(
  { enhancedKycDocumentRequirements: [{ code: "PROOF_OF_ADDRESS", supportedFormats: ["pdf"] }] },
  "en",
)[0];
function client(response?: unknown) {
  const calls: { path: string; init?: RequestInit }[] = [];
  const uploads: unknown[][] = [];
  const exports: typeof import("../src/lib/enhanced-kyc-client") = {} as never;
  runInNewContext(source, {
    exports,
    URL,
    DOMException,
    Uint8Array,
    require(name: string) {
      if (name === "./enhanced-kyc") return contract;
      if (name === "./data")
        return {
          request: async (path: string, init?: RequestInit) => {
            calls.push({ path, init });
            return response;
          },
        };
      if (name === "./storage-upload")
        return {
          uploadToStorage: async (...args: unknown[]) => {
            uploads.push(args);
          },
        };
      throw new Error(`Unexpected dependency ${name}`);
    },
  });
  return { ...exports, calls, uploads };
}

test("document validation rejects wrong MIME, renamed content, empty files and unsupported formats before upload", async () => {
  const c = client();
  assert.deepEqual(JSON.parse(JSON.stringify(await c.validateKycFile(pdf, document))), {
    ext: "pdf",
    contentType: "application/pdf",
  });
  for (const file of [
    new File(["%PDF-1.7"], "image.jpg", { type: "image/jpeg" }),
    new File(["fake"], "proof.pdf", { type: "application/pdf" }),
    new File([], "empty.pdf"),
    new File(["%PDF-1.7"], "proof.pdf", { type: "text/plain" }),
  ])
    await assert.rejects(
      c.uploadKycDocument(file, document, new AbortController().signal, () => {}),
    );
  assert.equal(c.calls.length, 0);
  assert.equal(c.uploads.length, 0);
});

test("MIME requirements and known extensions must both permit a format", () => {
  const c = client();
  assert.deepEqual(
    Array.from(
      c.kycAcceptedFormats({
        ...document,
        formats: ["jpg", "png", "pdf"],
        contentTypes: ["image/*"],
      }),
    ),
    ["jpg", "png"],
  );
  assert.deepEqual(Array.from(c.kycAcceptedFormats({ ...document, formats: ["exe"] })), []);
});

test("uploads use only the enhanced-KYC scope, respect server limits and retain exact original bytes", async () => {
  const signed = {
    url: "https://storage.example/upload?X-Amz-Signature=fixture",
    headers: { "content-type": "application/pdf" },
    method: "PUT",
    publicUrl: "https://storage.example/enhanced-kyc/1/proof.pdf",
    maxBytes: 1000,
  };
  const c = client(signed);
  const signal = new AbortController().signal;
  const uploaded = await c.uploadKycDocument(pdf, document, signal, () => {});
  assert.equal(c.calls[0].path, "/customer-api/storage/presign");
  assert.equal(c.calls[0].init?.method, "POST");
  assert.deepEqual(JSON.parse(c.calls[0].init!.body as string), {
    scope: "enhanced-kyc",
    ext: "pdf",
    contentType: "application/pdf",
  });
  assert.equal(c.uploads[0][0], signed);
  assert.equal(c.uploads[0][1], pdf);
  assert.equal(uploaded.url, signed.publicUrl);
  assert.equal(uploaded.fileName, pdf.name);
  const small = client({ ...signed, maxBytes: 1 });
  await assert.rejects(
    small.uploadKycDocument(pdf, document, signal, () => {}),
    /upload limit/,
  );
  assert.equal(small.uploads.length, 0);
});

test("cancellation prevents presigning and missing or unsafe saved URLs never enter submission state", async () => {
  const controller = new AbortController();
  controller.abort();
  const c = client();
  await assert.rejects(
    c.uploadKycDocument(pdf, document, controller.signal, () => {}),
    { name: "AbortError" },
  );
  assert.equal(c.calls.length, 0);
  for (const publicUrl of [
    undefined,
    "http://storage.example/proof.pdf",
    "https://storage.example/proof.pdf?secret=fixture",
  ]) {
    const invalid = client({ maxBytes: 1000, publicUrl });
    await assert.rejects(
      invalid.uploadKycDocument(pdf, document, new AbortController().signal, () => {}),
    );
    assert.equal(invalid.uploads.length, 0);
  }
});

test("latest reads accept 204; submissions issue one POST and require a recognized server result", async () => {
  assert.equal(await client(undefined).fetchEnhancedKyc(), undefined);
  const c = client({ id: 8, status: "PENDING" });
  const payload = {
    purpose: "FORCED_ACCOUNT_VERIFICATION",
    documents: [{ type: "PROOF_OF_ADDRESS", url: "https://storage.example/proof.pdf" }],
  };
  assert.equal(
    (await c.submitEnhancedKyc(payload, new AbortController().signal)).status,
    "PENDING",
  );
  assert.equal(c.calls.length, 1);
  assert.equal(c.calls[0].path, contract.enhancedKycPath);
  assert.equal(c.calls[0].init?.method, "POST");
  assert.deepEqual(JSON.parse(c.calls[0].init!.body as string), payload);
  await assert.rejects(
    client(undefined).submitEnhancedKyc(payload, new AbortController().signal),
    /could not be confirmed/,
  );
  await assert.rejects(
    client({ id: 8, status: "UNKNOWN" }).submitEnhancedKyc(payload, new AbortController().signal),
    /verification status/,
  );
});
