"use client";
import { request } from "./data";
import { uploadToStorage } from "./storage-upload";
import {
  enhancedKycPath,
  enhancedKycLatestPath,
  kycLatest,
  type KycDocument,
  type KycUpload,
} from "./enhanced-kyc";

export const kycMimeTypes: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
};
export function kycAcceptedFormats(document: KycDocument) {
  return document.formats.filter(
    (ext) =>
      kycMimeTypes[ext] &&
      (!document.contentTypes.length ||
        document.contentTypes.some(
          (type) =>
            type === kycMimeTypes[ext] ||
            type === "*/*" ||
            type === `${kycMimeTypes[ext].split("/")[0]}/*`,
        )),
  );
}
export async function validateKycFile(file: File, document: KycDocument) {
  const raw = file.name.split(".").pop()?.toLowerCase();
  const ext = raw === "jpeg" ? "jpg" : raw || "";
  const contentType = kycMimeTypes[ext];
  if (
    !kycAcceptedFormats(document).includes(ext) ||
    (file.type && file.type !== "application/octet-stream" && file.type !== contentType)
  )
    throw new Error("Choose a supported file type.");
  if (!file.size || file.size > 100 * 1024 * 1024)
    throw new Error("Choose a non-empty document up to 100 MB.");
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const starts = (expected: number[]) => expected.every((value, index) => bytes[index] === value);
  const valid =
    ext === "jpg"
      ? starts([255, 216, 255])
      : ext === "png"
        ? starts([137, 80, 78, 71, 13, 10, 26, 10])
        : ext === "pdf"
          ? starts([37, 80, 68, 70, 45])
          : starts([82, 73, 70, 70]) &&
            [87, 69, 66, 80].every((value, index) => bytes[index + 8] === value);
  if (!valid)
    throw new Error("This file does not match its format. Choose the original photo or PDF.");
  return { ext, contentType };
}
export async function uploadKycDocument(
  file: File,
  document: KycDocument,
  signal: AbortSignal,
  onProgress: (progress: number) => void,
): Promise<KycUpload> {
  const { ext, contentType } = await validateKycFile(file, document);
  if (signal.aborted) throw new DOMException("Aborted", "AbortError");
  const signed = await request<{
    url: string;
    method: string;
    headers: Record<string, string>;
    publicUrl: string;
    maxBytes: number;
  }>("/customer-api/storage/presign", {
    method: "POST",
    signal,
    body: JSON.stringify({ scope: "enhanced-kyc", ext, contentType }),
  });
  if (signal.aborted) throw new DOMException("Aborted", "AbortError");
  if (!Number.isSafeInteger(signed.maxBytes) || signed.maxBytes <= 0 || file.size > signed.maxBytes)
    throw new Error("This document exceeds the upload limit. Choose a smaller file.");
  const destination = new URL(signed.publicUrl);
  if (
    destination.protocol !== "https:" ||
    destination.username ||
    destination.password ||
    destination.search ||
    destination.hash
  )
    throw new Error("The document upload could not be prepared. Please try again.");
  await uploadToStorage(signed, file, { contentType, signal, onProgress });
  return { url: signed.publicUrl, fileName: file.name, size: file.size, contentType };
}
export async function fetchEnhancedKyc(signal?: AbortSignal) {
  return kycLatest(await request<unknown>(enhancedKycLatestPath, { signal }));
}
export async function submitEnhancedKyc(payload: unknown, signal: AbortSignal) {
  const result = kycLatest(
    await request<unknown>(enhancedKycPath, {
      method: "POST",
      signal,
      body: JSON.stringify(payload),
    }),
  );
  if (!result)
    throw new Error(
      "Your submission could not be confirmed. Check its status before trying again.",
    );
  return result;
}
