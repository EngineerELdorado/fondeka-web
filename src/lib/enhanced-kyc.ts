export const enhancedKycPath = "/customer-api/kyc/enhanced-verification";
export const enhancedKycLatestPath = `${enhancedKycPath}/latest`;
export const enhancedKycAccountPath = "/customer-api/accounts/my-account";
export type KycLanguage = "en" | "fr";
export type KycDocument = {
  key: string;
  code: string;
  title: string;
  description: string;
  required: boolean;
  groupCode: string;
  groupTitle: string;
  minRequired: number;
  formats: string[];
  contentTypes: string[];
  sources: string[];
};
export type KycDocumentType = { code: string; title: string; requiresBack: boolean };
export type KycSection = {
  key: string;
  title: string;
  minRequired: number;
  documents: KycDocument[];
  grouped: boolean;
};
export type KycUpload = { url: string; fileName: string; contentType: string; size: number };
export type KycSubmission = {
  purpose: "FORCED_ACCOUNT_VERIFICATION";
  countryCode?: string;
  documentType?: string;
  proofOfAddressUrl?: string;
  sourceOfFundsUrl?: string;
  idDocumentFrontUrl?: string;
  idDocumentBackUrl?: string;
  selfieUrl?: string;
  documents: {
    type: string;
    key: string;
    title: string;
    url: string;
    fileName: string;
    contentType: string;
    required: boolean;
  }[];
};
export type KycLatest = {
  id: number;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewNote: string;
  reviewedAt?: string;
  updatedAt?: string;
};
export const kycObject = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const text = (...values: unknown[]) =>
  values.find((value): value is string => typeof value === "string" && !!value.trim())?.trim() ||
  "";
const array = (...values: unknown[]) =>
  values.find((value): value is unknown[] => Array.isArray(value));
const list = (value: unknown) =>
  Array.isArray(value)
    ? value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
    : [];
const code = (value: string) =>
  value
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toUpperCase();
const humanize = (value: string) =>
  value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase());

export function enhancedKycRequirements(value: unknown) {
  const a = kycObject(value),
    k = kycObject(a.enhancedKyc),
    v = kycObject(a.enhancedVerification);
  return array(
    a.enhancedKycDocumentRequirements,
    a.enhanced_kyc_document_requirements,
    a.enhancedKycRequiredDocuments,
    a.enhanced_kyc_required_documents,
    a.enhancedVerificationDocumentRequirements,
    a.enhanced_verification_document_requirements,
    k.documentRequirements,
    k.requiredDocuments,
    v.documentRequirements,
    v.requiredDocuments,
  );
}
export function enhancedKycRequired(value: unknown) {
  const a = kycObject(value),
    k = kycObject(a.enhancedKyc),
    v = kycObject(a.enhancedVerification);
  const primary = [
    a.forceEnhancedKycVerification,
    a.force_enhanced_kyc_verification,
    a.forceEnhancedVerification,
    a.force_enhanced_verification,
  ].find((value) => value != null);
  if (primary === true) {
    const requirements = enhancedKycRequirements(a);
    return requirements === undefined || requirements.length > 0;
  }
  return [
    a.enhancedKycVerificationRequired,
    a.enhanced_kyc_verification_required,
    a.enhancedVerificationRequired,
    a.enhanced_verification_required,
    k.required,
    v.required,
  ].some((value) => value === true);
}
export function enhancedKycMessage(value: unknown) {
  const a = kycObject(value),
    k = kycObject(a.enhancedKyc),
    v = kycObject(a.enhancedVerification);
  return text(
    a.enhancedKycVerificationMessage,
    a.enhanced_kyc_verification_message,
    a.enhancedVerificationMessage,
    a.enhanced_verification_message,
    k.message,
    v.message,
  );
}
export function enhancedKycWarning(value: unknown) {
  const a = kycObject(value),
    k = kycObject(a.enhancedKyc),
    v = kycObject(a.enhancedVerification);
  return text(
    a.enhancedKycWarningMessage,
    a.enhanced_kyc_warning_message,
    a.enhancedKycDocumentWarning,
    a.enhanced_kyc_document_warning,
    a.documentWarning,
    a.documentWarningMessage,
    a.warningMessage,
    k.warningMessage,
    k.documentWarning,
    v.warningMessage,
    v.documentWarning,
  );
}
const aliases: Record<string, string> = {
  PROOF_OF_ADDRESS: "proofOfAddress",
  ADDRESS_PROOF: "proofOfAddress",
  PROOF_ADDRESS: "proofOfAddress",
  PROOF_OF_INCOME: "sourceOfFunds",
  SOURCE_OF_FUNDS: "sourceOfFunds",
  SOURCE_OF_FUNDS_PROOF: "sourceOfFunds",
  INCOME_PROOF: "sourceOfFunds",
  ID_DOCUMENT_FRONT: "idDocumentFront",
  ID_FRONT: "idDocumentFront",
  ID_DOCUMENT: "idDocumentFront",
  ID_DOCUMENT_BACK: "idDocumentBack",
  ID_BACK: "idDocumentBack",
  SELFIE: "selfie",
};
const names: Record<string, [string, string]> = {
  proofOfAddress: ["Proof of address", "Justificatif de domicile"],
  sourceOfFunds: ["Proof of income", "Justificatif de revenus"],
  idDocumentFront: ["ID document front", "Pièce d’identité : recto"],
  idDocumentBack: ["ID document back", "Pièce d’identité : verso"],
  selfie: ["Selfie", "Selfie"],
};
export function kycDocumentTypes(value: unknown): KycDocumentType[] {
  const a = kycObject(value),
    k = kycObject(a.enhancedKyc),
    v = kycObject(a.enhancedVerification);
  return (
    array(
      a.kycDocumentTypes,
      a.kyc_document_types,
      k.kycDocumentTypes,
      k.kyc_document_types,
      v.kycDocumentTypes,
      v.kyc_document_types,
    ) || []
  ).map((item) => {
    const source = typeof item === "string" ? { code: item } : kycObject(item);
    const raw = text(source.code, source.type, source.documentType, source.id);
    if (!raw || raw.length > 64) throw new Error("Invalid identity document requirements.");
    return {
      code: code(raw),
      title: text(source.title, source.label, source.displayName) || humanize(raw),
      requiresBack: [
        source.requiresBack,
        source.requires_back,
        source.backRequired,
        source.back_required,
      ].some((value) => value === true),
    };
  });
}
export function kycDocuments(
  value: unknown,
  language: KycLanguage,
  selectedType?: KycDocumentType,
): KycDocument[] {
  const a = kycObject(value);
  const approved = ["APPROVED", "PROVISIONALLY_APPROVED"].includes(
    text(a.kycStatus, a.kyc).toUpperCase(),
  );
  const defaults = [
    { code: "PROOF_OF_ADDRESS" },
    { code: "SOURCE_OF_FUNDS" },
    ...(!approved
      ? [
          { code: "ID_DOCUMENT_FRONT", required: false },
          { code: "ID_DOCUMENT_BACK", required: false },
          { code: "SELFIE", required: false, allowedSources: ["CAMERA"] },
        ]
      : []),
  ];
  const seen = new Set<string>();
  let documents = (enhancedKycRequirements(a) ?? defaults).map((item) => {
    const source = typeof item === "string" ? { code: item } : kycObject(item);
    const raw = text(
      source.key,
      source.code,
      source.type,
      source.documentType,
      source.name,
      source.id,
    );
    if (!raw || raw.length > 128) throw new Error("Invalid verification document requirements.");
    const normalized = code(raw);
    const key =
      aliases[normalized] ||
      raw
        .replace(/[^a-zA-Z0-9]+(.)/g, (_, c: string) => c.toUpperCase())
        .replace(/[^a-zA-Z0-9]/g, "");
    if (!key || seen.has(key) || normalized.length > 64)
      throw new Error("Invalid verification document requirements.");
    seen.add(key);
    const minValue = source.minRequiredInGroup ?? source.min_required_in_group;
    const minRequired = minValue == null ? 1 : Number(minValue);
    if (!Number.isSafeInteger(minRequired) || minRequired < 0)
      throw new Error("Invalid verification document group.");
    const formats = list(
      source.supportedFormats ??
        source.formats ??
        source.extensions ??
        source.fileExtensions ??
        source.acceptedExtensions,
    )
      .map((value) => value.toLowerCase().replace(/^\./, ""))
      .map((value) => (value === "jpeg" ? "jpg" : value));
    const sources = list(source.allowedSources ?? source.sources ?? source.inputSources).map(
      (value) => value.toUpperCase(),
    );
    return {
      key,
      code: normalized,
      title:
        names[key]?.[language === "fr" ? 1 : 0] ||
        text(source.title, source.label, source.displayName) ||
        humanize(raw),
      description: text(source.subtitle, source.description, source.hint),
      required: source.required !== false,
      groupCode: text(source.groupCode, source.group_code),
      groupTitle: text(source.groupTitle, source.group_title),
      minRequired,
      formats: formats.length ? formats : ["jpg", "png", "webp", "pdf"],
      contentTypes: list(
        source.supportedContentTypes ??
          source.acceptedContentTypes ??
          source.mimeTypes ??
          source.contentTypes,
      ),
      sources: sources.length ? sources : ["FILES", "GALLERY"],
    };
  });
  if (selectedType && documents.some((item) => item.key === "idDocumentFront")) {
    if (!selectedType.requiresBack)
      documents = documents.filter((item) => item.key !== "idDocumentBack");
    else if (!documents.some((item) => item.key === "idDocumentBack")) {
      const front = documents.find((item) => item.key === "idDocumentFront")!;
      documents.push({
        ...front,
        key: "idDocumentBack",
        code: "ID_DOCUMENT_BACK",
        title: names.idDocumentBack[language === "fr" ? 1 : 0],
      });
    }
  }
  const identityOrder = ["idDocumentFront", "idDocumentBack", "selfie"];
  const rank = (key: string) => {
    const index = identityOrder.indexOf(key);
    return index < 0 ? identityOrder.length : index;
  };
  return documents.sort((a, b) => rank(a.key) - rank(b.key));
}
export function kycSections(documents: KycDocument[]): KycSection[] {
  const sections: KycSection[] = [];
  for (const document of documents) {
    if (!document.groupCode) {
      sections.push({
        key: `document:${document.key}`,
        title: document.title,
        minRequired: document.required ? 1 : 0,
        documents: [document],
        grouped: false,
      });
      continue;
    }
    let group = sections.find((item) => item.key === `group:${document.groupCode}`);
    if (!group) {
      group = {
        key: `group:${document.groupCode}`,
        title: document.groupTitle || humanize(document.groupCode),
        minRequired: document.minRequired,
        documents: [],
        grouped: true,
      };
      sections.push(group);
    }
    group.documents.push(document);
    group.minRequired = Math.max(group.minRequired, document.minRequired);
  }
  return sections;
}
export const kycFilesComplete = (documents: KycDocument[], uploads: Record<string, KycUpload>) =>
  documents.length > 0 &&
  documents.some((document) => !!uploads[document.key]) &&
  kycSections(documents).every(
    (section) =>
      section.documents.filter((item) => uploads[item.key]).length >= section.minRequired,
  );
export function kycSubmission(
  account: unknown,
  documents: KycDocument[],
  uploads: Record<string, KycUpload>,
  documentType?: KycDocumentType,
): KycSubmission {
  if (!kycFilesComplete(documents, uploads))
    throw new Error("Add all required documents before submitting.");
  const legacy: Record<string, string> = {};
  const submitted = documents
    .filter((item) => uploads[item.key])
    .map((item) => {
      const file = uploads[item.key];
      if (names[item.key]) legacy[`${item.key}Url`] = file.url;
      return {
        type: item.code,
        key: item.key,
        title: item.title,
        url: file.url,
        fileName: file.fileName,
        contentType: file.contentType,
        required: item.required,
      };
    });
  if (!submitted.length) throw new Error("Add at least one requested document.");
  const countryCode = text(kycObject(account).countryCode).toUpperCase();
  return {
    purpose: "FORCED_ACCOUNT_VERIFICATION",
    ...(countryCode ? { countryCode } : {}),
    ...legacy,
    ...(documentType ? { documentType: documentType.code } : {}),
    documents: submitted,
  };
}
export function kycLatest(value: unknown): KycLatest | undefined {
  if (value == null) return;
  const source = kycObject(value);
  if (
    !Number.isSafeInteger(source.id) ||
    !["PENDING", "APPROVED", "REJECTED"].includes(String(source.status))
  )
    throw new Error("Couldn’t read verification status. Please refresh.");
  return {
    id: source.id as number,
    status: source.status as KycLatest["status"],
    reviewNote: text(source.reviewNote),
    reviewedAt: text(source.reviewedAt) || undefined,
    updatedAt: text(source.updatedAt) || undefined,
  };
}
