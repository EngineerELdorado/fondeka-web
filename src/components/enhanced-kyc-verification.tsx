"use client";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  FileUp,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useUiText } from "@/lib/use-ui-text";
import { useQuery } from "@/lib/use-query";
import { demoMode } from "@/lib/auth";
import { StorageUploadError, storageUploadCopy } from "@/lib/storage-upload";
import {
  enhancedKycAccountPath,
  enhancedKycRequired,
  enhancedKycMessage,
  enhancedKycWarning,
  kycDocumentTypes,
  kycDocuments,
  kycSections,
  kycFilesComplete,
  kycSubmission,
  type KycDocument,
  type KycLatest,
  type KycUpload,
} from "@/lib/enhanced-kyc";
import {
  fetchEnhancedKyc,
  submitEnhancedKyc,
  uploadKycDocument,
  kycAcceptedFormats,
} from "@/lib/enhanced-kyc-client";
import { useWorkspace } from "./workspace-provider";
import { Brand, ErrorState, Loading } from "./ui";
import { ThemeToggle } from "./theme-toggle";
import { VerificationCamera } from "./verification-camera";
const defaultServices = {
  latest: fetchEnhancedKyc,
  submit: submitEnhancedKyc,
  upload: uploadKycDocument,
};

const errors: Record<string, string> = {
  "Choose a supported file type.": "Choisissez un type de fichier compatible.",
  "Choose a non-empty document up to 100 MB.": "Choisissez un document non vide de 100 Mo maximum.",
  "This file does not match its format. Choose the original photo or PDF.":
    "Ce fichier ne correspond pas à son format. Choisissez la photo ou le PDF d’origine.",
  "This document exceeds the upload limit. Choose a smaller file.":
    "Ce document dépasse la limite d’envoi. Choisissez un fichier plus petit.",
  "The document upload could not be prepared. Please try again.":
    "L’envoi du document n’a pas pu être préparé. Veuillez réessayer.",
  "Add all required documents before submitting.":
    "Ajoutez tous les documents requis avant l’envoi.",
  "Add at least one requested document.": "Ajoutez au moins un document demandé.",
  "Your submission could not be confirmed. Check its status before trying again.":
    "Votre envoi n’a pas pu être confirmé. Vérifiez son statut avant de réessayer.",
  "Couldn’t read verification status. Please refresh.":
    "Impossible de consulter le statut de vérification. Veuillez actualiser.",
  "Invalid verification document requirements.":
    "La liste des documents demandés est indisponible. Actualisez ou contactez l’assistance.",
  "Invalid identity document requirements.":
    "Les types de pièces d’identité sont indisponibles. Actualisez ou contactez l’assistance.",
  "Invalid verification document group.":
    "La liste des documents demandés est indisponible. Actualisez ou contactez l’assistance.",
};
function useKycError() {
  const { t } = useI18n();
  const uiText = useUiText();
  return (error: unknown) => {
    if (error instanceof StorageUploadError) return t(...storageUploadCopy(error));
    const message = error instanceof Error ? error.message : "";
    return message
      ? errors[message]
        ? t(message, errors[message])
        : uiText(message)
      : t(
          "Something went wrong. Please try again.",
          "Une erreur s’est produite. Veuillez réessayer.",
        );
  };
}
function VerificationFrame({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { logout } = useWorkspace();
  return (
    <main className="enhanced-kyc-screen" id="main-content">
      <div className="auth-theme-toggle">
        <ThemeToggle />
      </div>
      <Brand />
      <div className="enhanced-kyc-layout">{children}</div>
      <button className="text-button" onClick={() => void logout()}>
        {t("Sign out", "Se déconnecter")}
      </button>
    </main>
  );
}
export function EnhancedKycBoundary({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { accountKey } = useWorkspace();
  const account = useQuery<unknown>(demoMode ? null : enhancedKycAccountPath);
  const [submitted, setSubmitted] = useState<KycLatest>();
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState("");
  const refresh = account.refetch;
  useEffect(() => {
    if (demoMode) return;
    let hidden = document.visibilityState === "hidden";
    const resume = () => {
      if (document.visibilityState === "hidden") hidden = true;
      else if (hidden) {
        hidden = false;
        void refresh();
      }
    };
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 60_000);
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [refresh]);
  if (demoMode) return children;
  if (account.error || (!account.data && account.refreshError))
    return (
      <VerificationFrame>
        <ErrorState message={account.error || account.refreshError!} retry={() => void refresh()} />
      </VerificationFrame>
    );
  if (account.loading || !account.data)
    return (
      <VerificationFrame>
        <Loading rows={3} />
      </VerificationFrame>
    );
  if (submitted)
    return (
      <VerificationFrame>
        <div className="panel enhanced-kyc-status" role="status">
          <span className="enhanced-kyc-icon">
            <Clock3 size={28} />
          </span>
          <h1>{t("Documents submitted", "Documents envoyés")}</h1>
          <p>
            {t(
              "Your documents have been submitted for review. We’ll let you know when the review is complete.",
              "Vos documents ont été envoyés pour examen. Nous vous informerons dès que l’examen sera terminé.",
            )}
          </p>
          {checkError && (
            <p className="form-error" role="alert">
              {checkError}
            </p>
          )}
          <button
            className="button primary"
            disabled={checking}
            onClick={async () => {
              if (checking) return;
              setChecking(true);
              setCheckError("");
              const current = await refresh();
              if (current) setSubmitted(undefined);
              else
                setCheckError(
                  t(
                    "Couldn’t refresh your account. Please try again.",
                    "Impossible d’actualiser votre compte. Veuillez réessayer.",
                  ),
                );
              setChecking(false);
            }}
          >
            {checking ? t("Checking…", "Vérification…") : t("Continue", "Continuer")}
          </button>
        </div>
      </VerificationFrame>
    );
  if (!enhancedKycRequired(account.data)) return children;
  return (
    <VerificationFrame>
      <EnhancedKycVerification
        key={accountKey}
        account={account.data}
        onSubmitted={setSubmitted}
        onRefresh={() => refresh()}
      />
    </VerificationFrame>
  );
}

export function EnhancedKycVerification({
  account,
  onSubmitted,
  onRefresh,
  services = defaultServices,
}: {
  account: unknown;
  onSubmitted: (submission: KycLatest) => void;
  onRefresh: () => Promise<unknown>;
  services?: typeof defaultServices;
}) {
  const { t, language } = useI18n();
  const explain = useKycError();
  const [selectedCode, setSelectedCode] = useState("");
  const [expandedDocument, setExpandedDocument] = useState<string | null>("");
  const formId = useId();
  const [uploads, setUploads] = useState<Record<string, KycUpload>>({});
  const [latest, setLatest] = useState<KycLatest>();
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [loadError, setLoadError] = useState<unknown>();
  const [failure, setFailure] = useState<unknown>();
  const [uploadError, setUploadError] = useState<{ key: string; error: unknown }>();
  const [operation, setOperation] = useState("");
  const [progress, setProgress] = useState(0);
  const [camera, setCamera] = useState<KycDocument>();
  const lock = useRef(false);
  const abort = useRef<AbortController | null>(null);
  const alive = useRef(true);
  const config = useMemo(() => {
    try {
      const types = kycDocumentTypes(account);
      const selected = types.find((type) => type.code === selectedCode) || types[0];
      const documents = kycDocuments(account, language, selected);
      return { types, selected, documents, sections: kycSections(documents) };
    } catch (error) {
      return { error, types: [], documents: [], sections: [] };
    }
  }, [account, language, selectedCode]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      abort.current?.abort();
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setLoadError(undefined);
    services
      .latest(controller.signal)
      .then(
        (result) => {
          if (active) setLatest(result);
        },
        (error) => {
          if (active) setLoadError(error);
        },
      )
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [revision, services]);
  const complete = kycFilesComplete(config.documents, uploads);
  async function upload(document: KycDocument, file: File) {
    if (lock.current) return;
    lock.current = true;
    setOperation(document.key);
    setUploadError(undefined);
    setProgress(0);
    const controller = new AbortController();
    abort.current = controller;
    try {
      const uploaded = await services.upload(file, document, controller.signal, (percent) => {
        if (alive.current) setProgress(percent);
      });
      if (alive.current && !controller.signal.aborted)
        setUploads((previous) => ({ ...previous, [document.key]: uploaded }));
    } catch (error) {
      if (alive.current && !controller.signal.aborted) setUploadError({ key: document.key, error });
    } finally {
      lock.current = false;
      if (alive.current) {
        setOperation("");
        setProgress(0);
      }
      abort.current = null;
    }
  }
  async function submit() {
    if (lock.current || !complete) return;
    lock.current = true;
    setOperation("submit");
    setFailure(undefined);
    const controller = new AbortController();
    abort.current = controller;
    try {
      const result = await services.submit(
        kycSubmission(account, config.documents, uploads, config.selected),
        controller.signal,
      );
      if (alive.current && !controller.signal.aborted) {
        setUploads({});
        onSubmitted(result);
      }
    } catch (error) {
      if (alive.current && !controller.signal.aborted) setFailure(error);
    } finally {
      lock.current = false;
      if (alive.current) setOperation("");
      abort.current = null;
    }
  }
  if (config.error || loadError)
    return (
      <ErrorState
        message={explain(config.error || loadError)}
        retry={() => {
          setRevision((value) => value + 1);
          void onRefresh();
        }}
      />
    );
  if (loading) return <Loading rows={4} />;
  const warning = enhancedKycWarning(account);
  const count = config.sections.reduce(
    (sum, section) =>
      sum +
      Math.min(
        section.minRequired,
        section.documents.filter((document) => uploads[document.key]).length,
      ),
    0,
  );
  const total = config.sections.reduce((sum, section) => sum + section.minRequired, 0);
  const documentNumbers = new Map(
    config.sections
      .flatMap((section) => section.documents)
      .map((document, index) => [document.key, index + 1]),
  );
  const currentDocument =
    expandedDocument === null
      ? null
      : documentNumbers.has(expandedDocument)
        ? expandedDocument
        : config.sections[0]?.documents[0]?.key;
  const nextDocument = config.sections
    .find(
      (section) =>
        section.documents.filter((document) => uploads[document.key]).length < section.minRequired,
    )
    ?.documents.find((document) => !uploads[document.key]);
  return (
    <>
      <header className="enhanced-kyc-heading">
        <span className="enhanced-kyc-icon">
          <ShieldCheck size={26} />
        </span>
        <div>
          <h1>{t("Enhanced verification", "Vérification complémentaire")}</h1>
          <p>
            {enhancedKycMessage(account) ||
              t(
                "We need a few documents before you can continue using your account.",
                "Nous avons besoin de quelques documents avant que vous puissiez continuer à utiliser votre compte.",
              )}
          </p>
        </div>
      </header>
      <form
        className="panel enhanced-kyc-form"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {latest && (
          <div
            className={`info-box enhanced-kyc-review ${latest.status === "REJECTED" ? "rejected" : ""}`}
          >
            <strong>
              {latest.status === "REJECTED"
                ? t("Changes requested", "Documents à corriger")
                : latest.status === "PENDING"
                  ? t("Documents under review", "Documents en cours d’examen")
                  : t("Additional documents requested", "Documents complémentaires demandés")}
            </strong>
            <p>
              {latest.reviewNote ||
                t(
                  "Please add the documents requested below.",
                  "Veuillez ajouter les documents demandés ci-dessous.",
                )}
            </p>
          </div>
        )}
        {warning && <p className="info-box">{warning}</p>}
        <div className="enhanced-kyc-progress">
          <span>{t("Required documents", "Documents requis")}</span>
          <strong>
            {count} / {total}
          </strong>
          <progress
            max={Math.max(1, total)}
            value={count}
            aria-label={t("Required documents uploaded", "Documents requis envoyés")}
          />
        </div>
        {config.types.length > 0 &&
          config.documents.some((document) => document.key === "idDocumentFront") && (
            <label className="enhanced-kyc-type">
              {t("ID document type", "Type de pièce d’identité")}
              <select
                value={config.selected?.code}
                disabled={!!operation}
                onChange={(event) => {
                  setSelectedCode(event.target.value);
                  setUploads((previous) =>
                    Object.fromEntries(
                      Object.entries(previous).filter(
                        ([key]) => !["idDocumentFront", "idDocumentBack", "selfie"].includes(key),
                      ),
                    ),
                  );
                  setUploadError(undefined);
                }}
              >
                {config.types.map((type) => (
                  <option key={type.code} value={type.code}>
                    {type.title}
                  </option>
                ))}
              </select>
            </label>
          )}
        {config.sections.map((section) => (
          <section key={section.key} className="enhanced-kyc-section" aria-label={section.title}>
            {section.grouped && (
              <div className="enhanced-kyc-group-heading">
                <h2>{section.title}</h2>
                <p>
                  {t(
                    `Upload at least ${section.minRequired} document${section.minRequired === 1 ? "" : "s"} from this section.`,
                    `Ajoutez au moins ${section.minRequired} document${section.minRequired === 1 ? "" : "s"} de cette section.`,
                  )}
                </p>
              </div>
            )}
            <div className="enhanced-kyc-documents">
              {section.documents.map((document) => {
                const file = uploads[document.key];
                const formats = kycAcceptedFormats(document);
                const canChoose = document.sources.some((source) =>
                  ["FILES", "GALLERY"].includes(source),
                );
                const canCapture =
                  document.sources.includes("CAMERA") &&
                  formats.some((ext) => ["jpg", "png"].includes(ext));
                const busy = operation === document.key;
                const expanded = currentDocument === document.key;
                const bodyId = `${formId}-${document.key}`;
                const requirement = section.grouped
                  ? t("Choose from this section", "Au choix dans cette section")
                  : document.required
                    ? t("Required", "Requis")
                    : t("Optional", "Facultatif");
                return (
                  <div
                    key={document.key}
                    className={`enhanced-kyc-document ${expanded ? "expanded" : ""} ${file ? "uploaded" : ""}`}
                  >
                    <h2 className="enhanced-kyc-document-title">
                      <button
                        type="button"
                        aria-expanded={expanded}
                        aria-controls={bodyId}
                        disabled={!!operation}
                        onClick={() => setExpandedDocument(expanded ? null : document.key)}
                      >
                        <span className="enhanced-kyc-document-number" aria-hidden="true">
                          {documentNumbers.get(document.key)}
                        </span>
                        <span className="enhanced-kyc-document-name">
                          <span className="sr-only">
                            {t(
                              `Document ${documentNumbers.get(document.key)} of ${documentNumbers.size}: `,
                              `Document ${documentNumbers.get(document.key)} sur ${documentNumbers.size} : `,
                            )}
                          </span>
                          <span>{document.title}</span>
                          {(file || !expanded) && (
                            <small>{file ? file.fileName : requirement}</small>
                          )}
                        </span>
                        {file && (
                          <CheckCircle2
                            className="enhanced-kyc-document-check"
                            size={20}
                            aria-label={t("Added", "Ajouté")}
                          />
                        )}
                        <ChevronDown
                          className="enhanced-kyc-document-chevron"
                          size={18}
                          aria-hidden="true"
                        />
                      </button>
                    </h2>
                    {expanded && (
                      <div className="enhanced-kyc-document-body" id={bodyId}>
                        <span className="enhanced-kyc-document-step">
                          {t(
                            `Document ${documentNumbers.get(document.key)} of ${documentNumbers.size}`,
                            `Document ${documentNumbers.get(document.key)} sur ${documentNumbers.size}`,
                          )}{" "}
                          · {requirement}
                        </span>
                        {document.description && <p>{document.description}</p>}
                        <small className="muted">
                          {formats.map((ext) => ext.toUpperCase()).join(", ")} ·{" "}
                          {t("Up to 100 MB", "100 Mo maximum")}
                        </small>
                        {file && (
                          <div className="enhanced-kyc-file">
                            <Check size={15} />
                            <span>{file.fileName}</span>
                            <button
                              type="button"
                              className="icon-button"
                              disabled={!!operation}
                              aria-label={`${t("Remove", "Retirer")} · ${document.title}`}
                              onClick={() =>
                                setUploads((previous) =>
                                  Object.fromEntries(
                                    Object.entries(previous).filter(
                                      ([key]) => key !== document.key,
                                    ),
                                  ),
                                )
                              }
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        )}
                        <div className="enhanced-kyc-document-actions">
                          {canChoose && formats.length > 0 && (
                            <label className={`button secondary ${operation ? "disabled" : ""}`}>
                              <FileUp size={16} />
                              {file
                                ? t("Replace file", "Remplacer le fichier")
                                : t("Choose file", "Choisir un fichier")}
                              <input
                                className="sr-only"
                                type="file"
                                aria-label={`${file ? t("Replace", "Remplacer") : t("Upload", "Importer")} · ${document.title}`}
                                disabled={!!operation}
                                accept={formats
                                  .flatMap((ext) =>
                                    ext === "jpg" ? [".jpg", ".jpeg"] : [`.${ext}`],
                                  )
                                  .join(",")}
                                onChange={(event) => {
                                  const selected = event.target.files?.[0];
                                  event.target.value = "";
                                  if (selected) void upload(document, selected);
                                }}
                              />
                            </label>
                          )}
                          {canCapture && (
                            <button
                              type="button"
                              className="button secondary"
                              disabled={!!operation}
                              onClick={() => setCamera(document)}
                            >
                              <Camera size={16} />
                              {t("Take photo", "Prendre une photo")}
                            </button>
                          )}
                          {!canCapture && (!canChoose || !formats.length) && (
                            <p className="muted">
                              {t(
                                "Use the Fondeka app to provide this document, or contact support.",
                                "Utilisez l’application Fondeka pour fournir ce document, ou contactez l’assistance.",
                              )}
                            </p>
                          )}
                        </div>
                        {busy && (
                          <div className="media-upload-progress">
                            <span role="status">
                              {t("Uploading…", "Envoi en cours…")} {progress}%
                            </span>
                            <progress
                              max={100}
                              value={progress}
                              aria-label={`${t("Upload progress", "Progression de l’envoi")} · ${document.title}`}
                            />
                            <button
                              type="button"
                              className="text-button"
                              onClick={() => abort.current?.abort()}
                            >
                              {t("Cancel upload", "Annuler l’envoi")}
                            </button>
                          </div>
                        )}
                        {uploadError?.key === document.key && (
                          <p className="form-error" role="alert">
                            {explain(uploadError.error)}
                          </p>
                        )}
                        {file && nextDocument && nextDocument.key !== document.key && (
                          <button
                            type="button"
                            className="text-button enhanced-kyc-next"
                            disabled={!!operation}
                            onClick={() => {
                              setExpandedDocument(nextDocument.key);
                              requestAnimationFrame(() => {
                                window.document
                                  .getElementById(`${formId}-${nextDocument.key}`)
                                  ?.previousElementSibling?.querySelector("button")
                                  ?.focus();
                              });
                            }}
                          >
                            {t("Next document", "Document suivant")}
                            <ChevronDown size={16} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
        {!config.documents.length && (
          <ErrorState
            message={t(
              "No document requirements are available. Refresh or contact support.",
              "Aucun document demandé n’est disponible. Actualisez ou contactez l’assistance.",
            )}
            retry={() => void onRefresh()}
          />
        )}
        {!!failure && (
          <p className="form-error" role="alert">
            {explain(failure)}
          </p>
        )}
        <div className="form-actions enhanced-kyc-submit">
          <button
            type="button"
            className="text-button"
            disabled={!!operation}
            onClick={() => {
              setRevision((value) => value + 1);
              void onRefresh();
            }}
          >
            <RefreshCw size={16} />
            {t("Check status", "Vérifier le statut")}
          </button>
          <button type="submit" className="button primary" disabled={!complete || !!operation}>
            {operation === "submit" ? <span className="spinner" /> : <ShieldCheck size={17} />}
            {operation === "submit"
              ? t("Submitting…", "Envoi en cours…")
              : t("Submit documents", "Envoyer les documents")}
          </button>
        </div>
      </form>
      {camera && (
        <VerificationCamera
          title={camera.title}
          selfie={camera.key === "selfie"}
          format={kycAcceptedFormats(camera).includes("jpg") ? "jpg" : "png"}
          onClose={() => setCamera(undefined)}
          onCapture={(file) => {
            const document = camera;
            setCamera(undefined);
            void upload(document, file);
          }}
        />
      )}
    </>
  );
}
