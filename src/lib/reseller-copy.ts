const french: Record<string, string> = {
  "Reseller requirements could not be verified. Refresh before continuing.":
    "Impossible de vérifier les conditions revendeur. Actualisez avant de continuer.",
  "Reseller requirements changed. Refresh and review them again.":
    "Les conditions revendeur ont changé. Actualisez et vérifiez-les à nouveau.",
  "Reseller account could not be verified.": "Impossible de vérifier le compte revendeur.",
  "Commission history is unavailable.": "L’historique des commissions est indisponible.",
  "Choose a country.": "Choisissez un pays.",
  "The payment contract for this product is unavailable. Please contact support.":
    "Le paiement de ce produit est indisponible. Contactez l’assistance.",
  "The stock funding minimum is unavailable.":
    "Le minimum d’approvisionnement du stock est indisponible.",
  "The wallet credit quote could not be verified.":
    "Impossible de vérifier le devis de crédit du portefeuille.",
  "This payment does not fund the full stock minimum.":
    "Ce paiement ne couvre pas la totalité du minimum de stock.",
  "A qualifying stock funding quote is unavailable.":
    "Aucun devis d’approvisionnement admissible n’est disponible.",
  "The price changed or the quote expired. Review a new quote before confirming.":
    "Le prix a changé ou le devis a expiré. Vérifiez un nouveau devis avant de confirmer.",
  "Saved payment recovery is unavailable. Contact support before starting another operation.":
    "La récupération du paiement enregistré est indisponible. Contactez l’assistance avant de lancer une autre opération.",
  "The operation could not be confirmed. Check its status before trying again.":
    "L’opération n’a pas pu être confirmée. Vérifiez son statut avant de réessayer.",
  "The payment response could not be verified. Check its status before continuing.":
    "La réponse du paiement n’a pas pu être vérifiée. Vérifiez son statut avant de continuer.",
  "Enrollment status is unavailable. Check again.":
    "Le statut d’activation est indisponible. Vérifiez à nouveau.",
  "The commission credit could not be verified.":
    "Le crédit des commissions n’a pas pu être vérifié.",
  "An enrollment payment exists. Retry the original request to identify its outcome.":
    "Un paiement d’activation existe. Réessayez la demande d’origine pour identifier son résultat.",
  "Enrollment payment recovery is unavailable.":
    "La récupération du paiement d’activation est indisponible.",
  "Load payment recovery before continuing.":
    "Chargez la récupération du paiement avant de continuer.",
  "Resolve the previous operation before starting another one.":
    "Terminez l’opération précédente avant d’en commencer une autre.",
  "The sale outcome is uncertain. Contact support before making another purchase for this customer.":
    "Le résultat de la vente est incertain. Contactez l’assistance avant de refaire un achat pour ce client.",
  "This operation is still pending. Check its status.":
    "Cette opération est toujours en cours. Vérifiez son statut.",
  "This browser cannot safely recover payments. Please use a supported browser.":
    "Ce navigateur ne permet pas de récupérer les paiements en toute sécurité. Utilisez un navigateur compatible.",
};
export const resellerError = (message: string, language: "en" | "fr") =>
  language === "fr" ? french[message] || message : message;
const labels: Record<string, [string, string]> = {
  COMPLETED: ["Completed", "Terminé"],
  PROCESSING: ["Processing", "En cours"],
  ACCEPTED: ["Accepted", "Accepté"],
  PENDING: ["Pending", "En attente"],
  APPROVED: ["Confirmed", "Confirmé"],
  FAILED: ["Failed", "Échec"],
  CANCELED: ["Canceled", "Annulé"],
  CANCELLED: ["Canceled", "Annulé"],
  REFUNDED: ["Refunded", "Remboursé"],
  EXPIRED: ["Expired", "Expiré"],
  ACTIVATED: ["Activated", "Activé"],
  NOT_ACTIVATED: ["Not activated", "Non activé"],
  REVERSED: ["Reversed", "Annulé"],
  VOID: ["Canceled", "Annulé"],
  EARN: ["Commission earned", "Commission gagnée"],
  REDEEM: ["Moved to wallet", "Transféré au portefeuille"],
  REVERSAL: ["Commission reversal", "Annulation de commission"],
  ENROLLMENT_REMOVED: ["The reseller enrollment changed", "L’inscription revendeur a changé"],
  PAYMENT_REFUNDED: ["The payment was refunded", "Le paiement a été remboursé"],
  PAYMENT_FAILED: ["The payment failed", "Le paiement a échoué"],
  PAYMENT_CANCELED: ["The payment was canceled", "Le paiement a été annulé"],
  REQUIREMENTS_CHANGED: [
    "Activation requirements changed",
    "Les conditions d’activation ont changé",
  ],
  SUSPENDED: ["Reseller access suspended", "Accès revendeur suspendu"],
  PROGRAM_DISABLED: ["The reseller program is paused", "Le programme revendeur est suspendu"],
};
export function resellerLabel(value: unknown, language: "en" | "fr") {
  const code = String(value || "");
  return (
    labels[code]?.[language === "fr" ? 1 : 0] ||
    code
      .toLowerCase()
      .replace(/_/g, " ")
      .replace(/^./, (c) => c.toUpperCase())
  );
}
