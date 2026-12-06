"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Clock3, Monitor, RefreshCw, ShieldCheck, Smartphone } from "lucide-react";
import { browserApprovalDetails, checkBrowserApproval, registerBrowser } from "@/lib/device";
import { BrowserApprovalFlow, type BrowserApprovalState } from "@/lib/browser-approval";
import { useI18n } from "@/lib/i18n";
import { useUiText } from "@/lib/use-ui-text";
import { Brand } from "./ui";
import { ThemeToggle } from "./theme-toggle";

export function DeviceVerification({
  onVerified,
  onLogout,
}: {
  onVerified: () => void;
  onLogout: () => void;
}) {
  const [flow] = useState(
    () =>
      new BrowserApprovalFlow({
        register: registerBrowser,
        approved: checkBrowserApproval,
        pending: browserApprovalDetails,
      }),
  );
  const state = useSyncExternalStore(flow.subscribe, flow.snapshot, flow.snapshot);
  useEffect(() => {
    const visibility = () => flow.setVisible(document.visibilityState !== "hidden");
    visibility();
    flow.start();
    document.addEventListener("visibilitychange", visibility);
    return () => {
      flow.stop();
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [flow]);
  useEffect(() => {
    if (state.phase === "approved") onVerified();
  }, [state.phase, onVerified]);
  return (
    <DeviceVerificationView
      state={state}
      onCheck={() => void flow.check()}
      onResend={() => void flow.resend()}
      onLogout={onLogout}
    />
  );
}

export function DeviceVerificationView({
  state,
  onCheck,
  onResend,
  onLogout,
}: {
  state: BrowserApprovalState;
  onCheck: () => void;
  onResend: () => void;
  onLogout: () => void;
}) {
  const { t, language } = useI18n();
  const uiText = useUiText();
  const waiting = state.phase === "waiting";
  const expired = state.phase === "expired";
  const rejected = state.phase === "rejected";
  const error = state.error as { name?: unknown; message?: unknown; code?: string } | undefined;
  const storageError = error?.name === "SecurityError" || error?.name === "QuotaExceededError";
  const errorMessage = storageError
    ? t(
        "Browser storage is unavailable. Allow site storage and try verification again.",
        "Le stockage du navigateur est indisponible. Autorisez le stockage du site, puis réessayez la vérification.",
      )
    : typeof error?.message === "string" && error.message.trim()
      ? uiText(error.message)
      : t(
          "Device verification failed. Please try again.",
          "La vérification du navigateur a échoué. Veuillez réessayer.",
        );
  const expiry =
    state.expiresAt !== undefined
      ? new Intl.DateTimeFormat(language, { hour: "2-digit", minute: "2-digit" }).format(
          state.expiresAt,
        )
      : undefined;
  return (
    <main id="main-content" className="verification-screen">
      <div className="auth-theme-toggle">
        <ThemeToggle />
      </div>
      <Brand />
      <div className="verification-card">
        <span className="empty-icon">
          <Monitor size={28} aria-hidden="true" />
        </span>
        <div className="verification-heading">
          {waiting && (
            <span className="verification-status" role="status">
              <Clock3 size={14} aria-hidden="true" />
              {t("Waiting for approval", "En attente d’approbation")}
            </span>
          )}
          <h1>
            {expired
              ? t("Approval request expired", "La demande d’approbation a expiré")
              : rejected
                ? t("Browser access not approved", "Accès du navigateur non approuvé")
                : state.phase === "approved"
                  ? t("Opening your workspace…", "Ouverture de votre espace…")
                  : t(
                      "Approve this browser from the app",
                      "Approuvez ce navigateur depuis l’application",
                    )}
          </h1>
        </div>
        <p className="muted">
          {expired
            ? t(
                "Send a new request, then approve it from a trusted Fondeka app.",
                "Envoyez une nouvelle demande, puis approuvez-la depuis votre application Fondeka de confiance.",
              )
            : rejected
              ? t(
                  "Use a trusted device or contact Fondeka support for help accessing your account.",
                  "Utilisez un appareil de confiance ou contactez l’assistance Fondeka pour accéder à votre compte.",
                )
              : state.phase === "approved"
                ? t(
                    "Approval confirmed. Completing secure sign-in.",
                    "Approbation confirmée. Finalisation de la connexion sécurisée.",
                  )
                : t(
                    "Open Fondeka on one of your trusted phones. Approve this browser’s access request from notifications or from the trusted devices list on your profile screen.",
                    "Ouvrez Fondeka sur l’un de vos téléphones de confiance. Approuvez la demande d’accès de ce navigateur depuis les notifications ou depuis la liste de vos appareils de confiance sur l’écran Profil.",
                  )}
        </p>
        {waiting && (
          <section
            className="verification-approvers"
            aria-labelledby="verification-approvers-title"
          >
            <h2 id="verification-approvers-title">
              {t("Devices that can approve", "Appareils pouvant approuver")}
            </h2>
            <p className="muted">
              {state.approverDevices.length > 1
                ? t(
                    "Use any of these trusted devices.",
                    "Utilisez l’un de ces appareils de confiance.",
                  )
                : state.approverDevices.length === 1
                  ? t(
                      "Approve the request on this trusted device.",
                      "Approuvez la demande sur cet appareil de confiance.",
                    )
                  : t(
                      "Trusted device details are unavailable. Open the Fondeka app on a phone you previously trusted for this account.",
                      "Les détails des appareils de confiance sont indisponibles. Ouvrez l’application Fondeka sur un téléphone déjà approuvé pour ce compte.",
                    )}
            </p>
            {state.approverDevices.length > 0 && (
              <ul>
                {state.approverDevices.map((device) => (
                  <li key={device.deviceId}>
                    <span className="verification-device-icon">
                      <Smartphone size={20} aria-hidden="true" />
                    </span>
                    <div>
                      <strong>
                        {device.deviceName || t("Trusted phone", "Téléphone de confiance")}
                      </strong>
                      <span>{device.platform === "IOS" ? "iPhone / iPad" : "Android"}</span>
                    </div>
                    <ShieldCheck size={18} aria-hidden="true" />
                  </li>
                ))}
              </ul>
            )}
            {expiry && (
              <p className="verification-expiry">
                <Clock3 size={14} aria-hidden="true" />
                {t("Request expires at", "La demande expire à")}{" "}
                <time dateTime={new Date(state.expiresAt!).toISOString()}>{expiry}</time>
              </p>
            )}
          </section>
        )}
        {waiting && (
          <p className="verification-auto-check" role="status">
            {state.networkIssue
              ? t(
                  "We couldn’t refresh approval details. Checking again automatically. You can also try now.",
                  "Impossible d’actualiser l’approbation. La vérification réessaie automatiquement. Vous pouvez aussi réessayer maintenant.",
                )
              : t(
                  "This page checks automatically and will continue once approval is confirmed.",
                  "Cette page vérifie automatiquement et continuera dès que l’approbation sera confirmée.",
                )}
          </p>
        )}
        {state.phase === "error" && (
          <p className="form-error" role="alert">
            {errorMessage}
          </p>
        )}
        {!rejected && state.phase !== "approved" && (
          <button
            className="button primary"
            disabled={state.busy}
            onClick={waiting || error?.code === "BROWSER_VERIFICATION_FAILED" ? onCheck : onResend}
          >
            {state.busy ? (
              <span className="spinner" aria-hidden="true" />
            ) : (
              <RefreshCw size={17} aria-hidden="true" />
            )}
            <span>
              {state.busy
                ? t("Verifying…", "Vérification…")
                : waiting
                  ? t("Check approval", "Vérifier l’approbation")
                  : expired
                    ? t("Send a new request", "Envoyer une nouvelle demande")
                    : t("Try verification again", "Réessayer la vérification")}
            </span>
          </button>
        )}
        <button className="text-button" onClick={onLogout}>
          <span>{t("Sign out", "Se déconnecter")}</span>
        </button>
      </div>
    </main>
  );
}
