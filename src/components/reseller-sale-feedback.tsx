"use client";

import { useEffect, useRef, useState } from "react";
import { resellerSaleFeedback, type ResellerOperation } from "@/lib/reseller-operation";
import { useI18n } from "@/lib/i18n";
import { useOperationState } from "./reseller-context";
import { ResellerOperationStatus } from "./reseller-operation-status";
import { Modal } from "./ui";

export function ResellerSaleFeedback({
  client,
  refresh,
}: {
  client: ResellerOperation;
  refresh: () => Promise<void>;
}) {
  const { t } = useI18n();
  const state = useOperationState(client);
  const feedback = resellerSaleFeedback(state);
  const [opened, setOpened] = useState<string>();
  const refreshed = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (feedback?.phase !== "completed" || refreshed.current === feedback.key) return;
    refreshed.current = feedback.key;
    void refresh().catch(() => {});
  }, [feedback?.phase, feedback?.key, refresh]);
  const open =
    !!feedback && (opened === feedback.key || state.dismissedFeedbackKey !== feedback.key);
  const content = (
    <ResellerOperationStatus
      client={client}
      refresh={refresh}
      onOpen={!open && state.record ? () => setOpened(feedback?.key) : undefined}
    />
  );
  if (!open) return content;
  return (
    <Modal
      title={t("Customer sale", "Vente client")}
      className="reseller-sale-dialog"
      busy={state.busy && !state.record?.transactionId}
      onClose={() => {
        setOpened(undefined);
        client.dismissFeedback(feedback.key);
      }}
    >
      {feedback.phase === "submitting" ? (
        <div className="reseller-submitting" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          <h2>{t("Submitting your payment…", "Envoi du paiement…")}</h2>
          <p className="muted">
            {t(
              "Keep this window open while your sale is submitted.",
              "Gardez cette fenêtre ouverte pendant l’envoi de votre vente.",
            )}
          </p>
        </div>
      ) : (
        content
      )}
    </Modal>
  );
}
