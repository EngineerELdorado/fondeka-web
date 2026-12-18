"use client";
import { useEffect, useMemo, useState } from "react";
import { Download, FileText, Share2 } from "lucide-react";
import { buildBillReceipt, billReceiptHtml, type BillReceipt } from "@/lib/bill-receipt";
import type { Json } from "@/lib/reseller";
import { useI18n } from "@/lib/i18n";
import { Modal } from "./ui";

export function ResellerReceipt({
  transaction,
  transactionId,
  context,
}: {
  transaction: Json;
  transactionId: number;
  context?: Json;
}) {
  const { t, language } = useI18n();
  const receipt = useMemo(
    () => buildBillReceipt(transaction, transactionId, language, context),
    [transaction, transactionId, language, context],
  );
  const [view, setView] = useState(false);
  if (!receipt) return null;
  return (
    <>
      <button className="button secondary" onClick={() => setView(true)}>
        <FileText size={17} />
        {t("View receipt", "Voir le reçu")}
      </button>
      {view && (
        <ReceiptDocument
          key={`${transactionId}:${language}`}
          receipt={receipt}
          onClose={() => setView(false)}
        />
      )}
    </>
  );
}
function ReceiptDocument({ receipt, onClose }: { receipt: BillReceipt; onClose: () => void }) {
  const { t } = useI18n();
  const html = useMemo(() => billReceiptHtml(receipt), [receipt]);
  const [pdf, setPdf] = useState<{ blob: Blob; url: string }>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [retry, setRetry] = useState(0);
  const [sharing, setSharing] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let active = true,
      url: string | undefined;
    setPdf(undefined);
    setError("");
    void (async () => {
      const [{ billReceiptPdf }, regular, bold] = await Promise.all([
        import("@/lib/bill-receipt-pdf"),
        fetch("/fonts/receipts/Geist-Regular.ttf", { signal: controller.signal }).then(
          (response) => {
            if (!response.ok) throw new Error();
            return response.arrayBuffer();
          },
        ),
        fetch("/fonts/receipts/Geist-Bold.ttf", { signal: controller.signal }).then((response) => {
          if (!response.ok) throw new Error();
          return response.arrayBuffer();
        }),
      ]);
      const bytes = await billReceiptPdf(receipt, new Uint8Array(regular), new Uint8Array(bold));
      if (!active) return;
      const blob = new Blob([new Uint8Array(bytes).buffer], { type: "application/pdf" });
      url = URL.createObjectURL(blob);
      setPdf({ blob, url });
    })().catch(() => {
      if (active)
        setError(
          t(
            "The PDF could not be prepared. Please retry.",
            "Le PDF n’a pas pu être préparé. Réessayez.",
          ),
        );
    });
    return () => {
      active = false;
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [receipt, retry, t]);
  function download() {
    if (!pdf) return;
    const link = document.createElement("a");
    link.href = pdf.url;
    link.download = receipt.fileName;
    link.click();
  }
  async function share() {
    if (!pdf) return;
    const file = new File([pdf.blob], receipt.fileName, { type: "application/pdf" });
    setNotice("");
    setSharing(true);
    try {
      if (navigator.canShare?.({ files: [file] }) && navigator.share)
        await navigator.share({ files: [file], title: t("Payment receipt", "Reçu de paiement") });
      else {
        download();
        setNotice(
          t(
            "File sharing is unavailable in this browser. The PDF has been downloaded.",
            "Le partage de fichiers est indisponible dans ce navigateur. Le PDF a été téléchargé.",
          ),
        );
      }
    } catch (failure) {
      if (!(failure instanceof DOMException && failure.name === "AbortError"))
        setNotice(
          t(
            "Sharing failed. You can download the PDF instead.",
            "Le partage a échoué. Vous pouvez télécharger le PDF.",
          ),
        );
    } finally {
      setSharing(false);
    }
  }
  return (
    <Modal
      title={t("Payment receipt", "Reçu de paiement")}
      className="bill-receipt-dialog"
      onClose={onClose}
    >
      <iframe
        className="bill-receipt-preview"
        title={t("Payment receipt", "Reçu de paiement")}
        sandbox=""
        referrerPolicy="no-referrer"
        srcDoc={html}
      />
      {error && (
        <div className="activation-error" role="alert">
          <p>{error}</p>
          <button className="text-button" onClick={() => setRetry((value) => value + 1)}>
            {t("Retry", "Réessayer")}
          </button>
        </div>
      )}
      {notice && (
        <p className="muted" role="status">
          {notice}
        </p>
      )}
      <div className="reseller-actions bill-receipt-actions">
        <button className="button secondary" disabled={!pdf} onClick={download}>
          <Download size={17} />
          {!pdf && !error
            ? t("Preparing PDF…", "Préparation du PDF…")
            : t("Download PDF", "Télécharger le PDF")}
        </button>
        <button className="button primary" disabled={!pdf || sharing} onClick={() => void share()}>
          <Share2 size={17} />
          {sharing ? t("Sharing…", "Partage…") : t("Share", "Partager")}
        </button>
      </div>
    </Modal>
  );
}
