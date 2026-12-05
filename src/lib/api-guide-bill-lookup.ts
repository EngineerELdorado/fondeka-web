import type { GuideCopy } from "./api-guide-content";

type LookupField = {
  name: string;
  description: GuideCopy;
};
type LookupGroup = {
  path: string;
  fields: LookupField[];
};
const field = (name: string, en: string, fr: string): LookupField => ({
  name,
  description: [en, fr],
});

/** Localized explanations for the published optional lookup response fields. */
export const billLookupResponseGroups: LookupGroup[] = [
  {
    path: "additionalInfo",
    fields: [
      field("address", "Available customer address.", "Adresse du client si disponible."),
      field(
        "subscriptions",
        "Current TV subscription details when available. Do not invent a subscription number or infer the purchased option from this lookup.",
        "Détails de l’abonnement TV actuel si disponibles. N’inventez pas de numéro d’abonnement et ne déduisez pas l’option à acheter de cette recherche.",
      ),
      field(
        "paymentRequirements",
        "Relevant selection flags, biller selectors, amount hints or limits and customer notices. Collect only inputs supported by the selected biller's payment contract.",
        "Indicateurs de sélection, sélecteurs fournisseur, montants indicatifs ou limites et notices client pertinents. Recueillez uniquement les champs pris en charge par le contrat de paiement du fournisseur choisi.",
      ),
    ],
  },
  {
    path: "additionalInfo.subscriptions[]",
    fields: [
      field(
        "subscriptionNumber",
        "Optional legacy subscription identifier. It may be absent from an offer/option selection lookup.",
        "Identifiant d’ancien abonnement facultatif. Il peut être absent d’une recherche pour une sélection d’offre et d’option.",
      ),
      field(
        "offerCode",
        "Optional exact local catalogue code for the current offer. Use a unique exact match for a default selection; retain the complete code, including |. Never match translated names.",
        "Code local exact de l’offre actuelle, facultatif. Utilisez une correspondance exacte et unique pour le choix par défaut ; conservez le code complet, y compris |. Ne rapprochez jamais les noms traduits.",
      ),
      field(
        "name",
        "Optional current-package display text from mainOffer. It can include a localized explanation in parentheses.",
        "Texte d’affichage facultatif du forfait actuel, issu de mainOffer. Il peut inclure une explication traduite entre parenthèses.",
      ),
      field(
        "expiresAt",
        "Optional subscription expiry from endOfSubscription. Use the returned date; do not calculate it from payment time.",
        "Expiration facultative de l’abonnement, issue de endOfSubscription. Utilisez la date retournée ; ne la calculez pas à partir de la date de paiement.",
      ),
      field(
        "price",
        "Optional lookup/display price, not a final payment total, fee quote or price reservation.",
        "Prix de recherche ou d’affichage facultatif, sans valeur de total final, de devis de frais ou de réservation du prix.",
      ),
      field(
        "currency",
        "Optional currency of the subscription price.",
        "Devise facultative du prix de l’abonnement.",
      ),
      field(
        "canBeRenewed",
        "Existing renewal availability. A false legacy renewal flag does not prevent the documented Canal+ offer/option selection flow.",
        "Disponibilité du renouvellement existant. Un ancien indicateur de renouvellement à false ne bloque pas la sélection d’offre et d’option Canal+ documentée.",
      ),
      field(
        "canBeFlashRenewed",
        "Existing quick-renewal availability. Do not enable quick renewal without support; a missing flag is not false.",
        "Disponibilité du renouvellement rapide existant. N’activez pas ce renouvellement sans prise en charge ; un indicateur absent ne vaut pas false.",
      ),
      field(
        "note",
        "Optional customer-facing subscription note.",
        "Note d’abonnement facultative destinée au client.",
      ),
    ],
  },
  {
    path: "additionalInfo.paymentRequirements",
    fields: [
      field(
        "offerRequired",
        "When true, select an offer from this product’s catalogue.",
        "Si true, choisissez une offre dans le catalogue de ce produit.",
      ),
      field(
        "optionRequired",
        "When true, select an option belonging to the chosen offer. An omitted option is not a known no-option choice.",
        "Si true, choisissez une option appartenant à l’offre choisie. Une option absente ne correspond pas à un choix connu sans option.",
      ),
      field(
        "serviceId",
        "Available biller service selector. Send it only when required by documented payment inputs; it is not a Fondeka database ID.",
        "Sélecteur de service fournisseur disponible. Envoyez-le uniquement si les champs de paiement documentés l’exigent ; ce n’est pas un identifiant de base de données Fondeka.",
      ),
      field(
        "customerId",
        "Available biller customer selector. Send it only when required by documented payment inputs; it is not the Fondeka owner’s account ID.",
        "Sélecteur de client fournisseur disponible. Envoyez-le uniquement si les champs de paiement documentés l’exigent ; ce n’est pas l’identifiant du compte propriétaire Fondeka.",
      ),
      field(
        "requiresInvoice",
        "Invoice-based input is required when explicitly true. Use the invoice selector supported by this biller’s purchase contract.",
        "Un champ de facture est requis lorsque la valeur est explicitement true. Utilisez le sélecteur de facture pris en charge par le contrat d’achat du fournisseur.",
      ),
      field(
        "requiredFields",
        "Configured biller field descriptors. Preserve their supplied structure; do not invent required inputs from a product name.",
        "Descripteurs de champs fournisseur configurés. Conservez la structure fournie ; ne déduisez pas de champs obligatoires du nom d’un produit.",
      ),
      field(
        "useLocalAmount",
        "Existing biller amount-input mode, when returned.",
        "Mode existant de saisie du montant fournisseur, si retourné.",
      ),
      field(
        "amountCurrencyCode",
        "Currency of biller amount input, distinct from the chosen wallet currency.",
        "Devise de saisie du montant fournisseur, distincte de la devise du portefeuille choisi.",
      ),
      field(
        "fixedAmount",
        "Optional configured denomination, returned as a number or a legacy scalar string. Keep its currency; this is not a gross payment total or fee quote.",
        "Valeur fixe configurée facultative, retournée comme nombre ou ancienne chaîne scalaire. Conservez sa devise ; ce n’est ni un total brut de paiement ni un devis de frais.",
      ),
      field(
        "fixedAmounts",
        "Available configured denominations, whose items can be numbers or legacy strings. They are not payment totals.",
        "Valeurs fixes configurées disponibles, dont les éléments peuvent être des nombres ou d’anciennes chaînes. Ce ne sont pas des totaux de paiement.",
      ),
      field(
        "minAmount",
        "Applicable minimum amount as a number or legacy string. Keep its currency. The minimum metadata alias is normalized to this name; it is not a gross total or permission to pay.",
        "Montant minimum applicable, sous forme de nombre ou d’ancienne chaîne. Conservez sa devise. L’alias de métadonnée minimum est normalisé vers ce nom ; ce n’est ni un total brut ni une autorisation de paiement.",
      ),
      field(
        "maxAmount",
        "Applicable maximum amount as a number or legacy string. Keep its currency. The maximum metadata alias is normalized to this name; it is not a gross total or permission to pay.",
        "Montant maximum applicable, sous forme de nombre ou d’ancienne chaîne. Conservez sa devise. L’alias de métadonnée maximum est normalisé vers ce nom ; ce n’est ni un total brut ni une autorisation de paiement.",
      ),
      field(
        "amount",
        "Available lookup amount hint as a number or legacy string. Keep its currency. It is not an authoritative gross total or fee calculation and must not automatically initiate a payment.",
        "Montant indicatif disponible, sous forme de nombre ou d’ancienne chaîne. Conservez sa devise. Il ne constitue ni un total brut faisant autorité ni un calcul de frais et ne doit pas déclencher automatiquement un paiement.",
      ),
      field(
        "currency",
        "Currency associated with lookup amounts or limits. SNEL city LIVE limits use USD even when another displayCurrency is requested.",
        "Devise des montants ou limites de recherche. Les limites LIVE de SNEL par ville utilisent USD même si une autre displayCurrency est demandée.",
      ),
      field(
        "network",
        "Fixed service network: GOMA, BKV or KINSHASA for SNEL city products. It cannot override the city selected by billProductCode.",
        "Réseau de service fixe : GOMA, BKV ou KINSHASA pour les produits SNEL par ville. Il ne peut pas remplacer la ville choisie par billProductCode.",
      ),
      field(
        "meterVerified",
        "Explicit meter-verification result. SNEL city lookup returns false; successful format validation does not verify the meter or its owner.",
        "Résultat explicite de vérification du compteur. La recherche SNEL par ville retourne false ; la validation du format ne vérifie ni le compteur ni son propriétaire.",
      ),
      field(
        "notice",
        "Customer instruction or delivery notice. Render as plain text.",
        "Instruction client ou notice de livraison. Affichez-la comme du texte brut.",
      ),
      field(
        "sandbox",
        "Synthetic lookup marker. The API key selects the environment; this response field is not a request option.",
        "Indicateur de recherche fictive. La clé API choisit l’environnement ; ce champ de réponse n’est pas une option de requête.",
      ),
    ],
  },
];

export const billLookupResponseLabels: Record<string, GuideCopy> = {
  canalSelection: ["Canal+ offer/option selection", "Canal+ : sélection d’offre et d’option"],
  legacyTv: ["TV using a legacy subscription number", "TV : ancien numéro d’abonnement"],
  minimalUtility: ["Minimal utility response", "Réponse minimale de service public"],
  snelCity: ["SNEL Goma: unverified meter", "SNEL Goma : compteur non vérifié"],
  utilityRequirements: [
    "Utility biller selectors",
    "Sélecteurs du fournisseur de services publics",
  ],
};
