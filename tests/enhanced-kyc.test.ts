import test from "node:test";
import assert from "node:assert/strict";
import {
  enhancedKycRequired,
  enhancedKycRequirements,
  enhancedKycMessage,
  enhancedKycWarning,
  kycDocumentTypes,
  kycDocuments,
  kycSections,
  kycFilesComplete,
  kycSubmission,
  kycLatest,
  type KycUpload,
} from "../src/lib/enhanced-kyc";

const file: KycUpload = {
  url: "https://storage.example/enhanced-kyc/1/document.pdf",
  fileName: "document.pdf",
  contentType: "application/pdf",
  size: 20,
};
const account = {
  forceEnhancedKycVerification: true,
  countryCode: "cd",
  kyc: "APPROVED",
  enhancedKycDocumentRequirements: [
    {
      code: "PROOF_OF_ADDRESS",
      required: true,
      groupCode: "ADDRESS",
      groupTitle: "Address",
      minRequiredInGroup: 1,
      supportedFormats: ["pdf"],
    },
    {
      code: "RESIDENCE_CERTIFICATE",
      required: true,
      groupCode: "ADDRESS",
      groupTitle: "Address",
      minRequiredInGroup: 1,
      supportedFormats: ["pdf"],
    },
    { code: "POLICE_RECORD", title: "Police record", required: true, allowedSources: ["FILES"] },
  ],
};

test("enhanced-verification gating matches mobile flags and authoritative empty requirements", () => {
  assert.equal(enhancedKycRequired(account), true);
  assert.equal(enhancedKycRequired({ ...account, enhancedKycDocumentRequirements: [] }), false);
  assert.deepEqual(
    enhancedKycRequirements({
      enhancedKycDocumentRequirements: [],
      enhancedKycRequiredDocuments: ["POLICE_RECORD"],
    }),
    [],
  );
  for (const data of [
    {},
    null,
    { forceEnhancedKycVerification: "true" },
    { enhancedKycVerificationRequired: 1 },
  ])
    assert.equal(enhancedKycRequired(data), false);
  for (const data of [
    { forceEnhancedKycVerification: false, enhancedKycVerificationRequired: true },
    { enhanced_verification_required: true },
    { enhancedKyc: { required: true, documentRequirements: ["POLICE_RECORD"] } },
  ])
    assert.equal(enhancedKycRequired(data), true);
});

test("backend messages, warnings, custom documents and source restrictions remain plain data", () => {
  assert.equal(
    enhancedKycMessage({ enhancedVerification: { message: "Please add documents." } }),
    "Please add documents.",
  );
  assert.equal(
    enhancedKycWarning({ enhancedKyc: { documentWarning: "Use a recent statement." } }),
    "Use a recent statement.",
  );
  const documents = kycDocuments(account, "fr");
  assert.equal(documents[0].title, "Justificatif de domicile");
  assert.equal(documents[2].code, "POLICE_RECORD");
  assert.deepEqual(documents[2].sources, ["FILES"]);
  assert.deepEqual(documents[0].formats, ["pdf"]);
});

test("grouped alternatives count toward a quota rather than requiring every alternative", () => {
  const documents = kycDocuments(account, "en");
  assert.equal(kycSections(documents).length, 2);
  assert.equal(kycFilesComplete(documents, { proofOfAddress: file }), false);
  assert.equal(kycFilesComplete(documents, { proofOfAddress: file, POLICERECORD: file }), true);
  assert.equal(
    kycFilesComplete(documents, { RESIDENCECERTIFICATE: file, POLICERECORD: file }),
    true,
  );
  assert.equal(
    kycFilesComplete(documents, { proofOfAddress: file, RESIDENCECERTIFICATE: file }),
    false,
  );
});

test("impossible group quotas and malformed or duplicate requirements cannot unlock submission", () => {
  const documents = kycDocuments(
    {
      enhancedKycDocumentRequirements: [{ code: "RECORD", groupCode: "A", minRequiredInGroup: 2 }],
    },
    "en",
  );
  assert.equal(kycFilesComplete(documents, { RECORD: file }), false);
  for (const requirements of [
    [{}],
    [null],
    ["SELFIE", "SELFIE"],
    [{ code: "RECORD", minRequiredInGroup: -1 }],
  ])
    assert.throws(
      () => kycDocuments({ enhancedKycDocumentRequirements: requirements }, "en"),
      /Invalid verification/,
    );
  assert.equal(kycFilesComplete([], {}), false);
});

test("ID type controls front/back fields, preserves identity-first ordering and does not invent a selfie", () => {
  const data = {
    ...account,
    enhancedKycDocumentRequirements: ["POLICE_RECORD", "ID_DOCUMENT_FRONT", "SELFIE"],
    kycDocumentTypes: [
      { code: "PASSPORT", title: "Passport", requiresBack: false },
      { code: "NATIONAL_ID", title: "National ID", requiresBack: true },
    ],
  };
  const [passport, card] = kycDocumentTypes(data);
  const passportDocs = kycDocuments(data, "en", passport);
  assert.deepEqual(
    passportDocs.map((item) => item.key),
    ["idDocumentFront", "selfie", "POLICERECORD"],
  );
  const cardDocs = kycDocuments(data, "en", card);
  assert.deepEqual(
    cardDocs.map((item) => item.key),
    ["idDocumentFront", "idDocumentBack", "selfie", "POLICERECORD"],
  );
  assert.ok(cardDocs.some((item) => item.key === "idDocumentBack" && item.required));
  assert.ok(
    !kycDocuments({ enhancedKycDocumentRequirements: ["ID_DOCUMENT_FRONT"] }, "en", card).some(
      (item) => item.key === "selfie",
    ),
  );
  assert.ok(
    !kycDocuments(
      { enhancedKycDocumentRequirements: ["ID_DOCUMENT_FRONT", "ID_DOCUMENT_BACK"] },
      "en",
      passport,
    ).some((item) => item.key === "idDocumentBack"),
  );
});

test("missing metadata uses mobile-compatible defaults but an explicit empty list stays empty", () => {
  assert.deepEqual(
    kycDocuments({ kyc: "PROVISIONALLY_APPROVED" }, "en").map((item) => item.key),
    ["proofOfAddress", "sourceOfFunds"],
  );
  assert.deepEqual(
    kycDocuments({ kyc: "APPROVED" }, "en").map((item) => item.key),
    ["proofOfAddress", "sourceOfFunds"],
  );
  const documents = kycDocuments({}, "en");
  assert.equal(documents.find((item) => item.key === "selfie")?.required, false);
  assert.deepEqual(documents.find((item) => item.key === "selfie")?.sources, ["CAMERA"]);
  assert.deepEqual(kycDocuments({ enhancedKycDocumentRequirements: [] }, "en"), []);
});

test("optional uploads still require one selected document before submitting", () => {
  const documents = kycDocuments(
    { enhancedKycDocumentRequirements: [{ code: "RECORD", required: false }] },
    "en",
  );
  assert.equal(kycFilesComplete(documents, {}), false);
  assert.equal(kycFilesComplete(documents, { RECORD: file }), true);
});

test("submissions use the customer purpose, current requirements and legacy URL compatibility without unrelated uploads", () => {
  const documents = kycDocuments(account, "en");
  const payload = kycSubmission(account, documents, {
    proofOfAddress: file,
    POLICERECORD: file,
    staleDocument: file,
  });
  assert.equal(payload.purpose, "FORCED_ACCOUNT_VERIFICATION");
  assert.equal(payload.countryCode, "CD");
  assert.equal(payload.proofOfAddressUrl, file.url);
  assert.deepEqual(
    payload.documents.map((item) => item.type),
    ["PROOF_OF_ADDRESS", "POLICE_RECORD"],
  );
  assert.ok(!JSON.stringify(payload).includes("staleDocument"));
  assert.throws(() => kycSubmission(account, documents, {}), /required documents/);
});

test("latest status accepts no-content, preserves review notes and excludes saved document URLs", () => {
  assert.equal(kycLatest(null), undefined);
  for (const status of ["PENDING", "APPROVED", "REJECTED"]) {
    const result = kycLatest({
      id: 1,
      status,
      reviewNote: "Please use a clear photo.",
      documents: [file],
      idDocumentFrontUrl: file.url,
    });
    assert.equal(result?.status, status);
    assert.equal(result?.reviewNote, "Please use a clear photo.");
    assert.ok(!JSON.stringify(result).includes(file.url));
  }
  assert.throws(() => kycLatest({ id: 1, status: "UNKNOWN" }), /verification status/);
});
