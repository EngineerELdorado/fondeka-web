import type { BusinessApiTopic } from "./business-api-docs";
import type { ApiPaymentKind } from "./api-catalog";
import {
  billPaymentMainLinks,
  billPaymentReferenceLessons,
  billPaymentsTrack,
  paymentQuotesTrack,
} from "./api-guide-bills";
import { apiGuideAvailable } from "./api-guide-availability";
import release from "../../public/docs/business-api/release.json";
export type GuideCopy = readonly [en: string, fr: string];
export type GuideField = {
  key: string;
  note: GuideCopy;
  in?: "header" | "response";
};
export type GuideExample = {
  method: "GET" | "POST";
  path: string;
  fields: GuideField[];
  exampleName?: string;
  incoming?: boolean;
  paymentAction?: "BUSINESS_API_COLLECTION" | "BUSINESS_API_PAYOUT" | "BUSINESS_API_BILL_PAYMENT";
  completeRequestFields?: boolean;
  responseFocus?: "cryptoDetails";
  paymentKind?: "MOBILE_MONEY" | "CRYPTO" | "BALANCE";
};
export type GuideLesson = {
  id: string;
  billCategory?: string;
  title: GuideCopy;
  summary: GuideCopy;
  flow: readonly [GuideCopy, GuideCopy, GuideCopy];
  presentation?: "payload";
  example?: GuideExample;
  exampleVariants?: {
    title: GuideCopy;
    summary: GuideCopy;
    example: GuideExample;
    tips?: GuideCopy[];
  }[];
  confirmation?: {
    lookup: GuideExample;
    webhook: GuideExample;
  };
  tips?: GuideCopy[];
  resources?: {
    file: string;
    label: GuideCopy;
  }[];
  check?: {
    question: GuideCopy;
    answers: GuideCopy[];
    correct: number;
    explanation: GuideCopy;
  };
};
export type GuideTrack = {
  id: BusinessApiTopic["id"];
  title: GuideCopy;
  summary: GuideCopy;
  tone: "green" | "blue" | "violet" | "amber" | "teal" | "rose";
  icon:
    | "map"
    | "rocket"
    | "collect"
    | "send"
    | "crypto-collect"
    | "crypto-send"
    | "states"
    | "webhook"
    | "test"
    | "live"
    | "history"
    | "bills"
    | "recharges";
  lessons: GuideLesson[];
};
const base = "/business-api/v1/businesses/{businessId}";
const field = (key: string, en: string, fr: string, location?: GuideField["in"]): GuideField => ({
  key,
  note: [en, fr],
  in: location,
});
const amount = field(
  "amount",
  "Normal fiat units, with at most two decimals. 10 means 10 USD, never 10 cents or 10 tokens.",
  "Unités fiat normales, avec deux décimales maximum. 10 signifie 10 USD, jamais 10 centimes ou 10 jetons.",
);
const currency = field(
  "currency",
  "The fiat wallet currency. It stays fiat even when the customer pays with crypto.",
  "La devise du portefeuille fiat, même lorsque le client paie en crypto.",
);
const method = field(
  "paymentMethodName",
  "The stable method code, not a translated name. LIVE availability depends on the configured route.",
  "Le code stable du moyen de paiement, pas son nom traduit. La disponibilité LIVE dépend de la route configurée.",
);
const fees = field(
  "feeApplicationMode",
  "EXCLUSIVE adds fees to the requested net. INCLUSIVE deducts fees from the requested gross.",
  "EXCLUSIVE ajoute les frais au montant net demandé. INCLUSIVE déduit les frais du montant brut demandé.",
);
const intent = field(
  "Idempotency-Key",
  "One key per logical payment. After a timeout, retry the identical body with this same key.",
  "Une clé par intention de paiement. Après un délai dépassé, renvoyez le même corps avec cette même clé.",
  "header",
);
const mobileMoneyCountryAccess: GuideCopy = [
  "New mobile money collections and payouts default to DR Congo (CD) in LIVE and SANDBOX. A 403 MOBILE_MONEY_COUNTRY_NOT_ENABLED response lists the available countries; contact Fondeka support to request another market. Discovery and quotes remain available across countries; a successful quote does not grant payment access.",
  "Les nouveaux encaissements et décaissements mobile money sont ouverts par défaut à la RD Congo (CD), en LIVE et SANDBOX. Une réponse 403 MOBILE_MONEY_COUNTRY_NOT_ENABLED indique les pays disponibles ; contactez l’assistance Fondeka pour demander un autre marché. Le catalogue et les devis restent accessibles pour tous les pays ; un devis réussi n’autorise pas le paiement.",
];
const mobileMoneyDomesticPolicy: GuideCopy = [
  "If cross-border transactions are disabled for your account, the method must also belong to your registered country. Otherwise creation returns 403 CROSS_BORDER_TRANSACTION_DISABLED, or TRANSACTION_COUNTRY_REQUIRED if country information is missing. These checks do not restrict discovery or quotes.",
  "Si les transactions transfrontalières sont désactivées pour votre compte, le moyen doit aussi appartenir au pays enregistré de votre compte. Sinon, la création renvoie 403 CROSS_BORDER_TRANSACTION_DISABLED, ou TRANSACTION_COUNTRY_REQUIRED si les informations de pays manquent. Ces contrôles ne limitent ni le catalogue ni les devis.",
];
const network = field(
  "networkName",
  "Choose a supported method/network pair. Use the exact network returned in the payment instructions.",
  "Choisissez une paire moyen/réseau prise en charge. Utilisez le réseau exact des instructions de paiement.",
);
function paymentExample(payout = false, crypto = false): GuideExample {
  return {
    method: "POST",
    path: `${base}/${payout ? "payouts" : "collections"}`,
    exampleName: crypto ? "crypto" : "mobileMoney",
    paymentKind: crypto ? "CRYPTO" : "MOBILE_MONEY",
    responseFocus: crypto ? "cryptoDetails" : undefined,
    fields: [
      amount,
      currency,
      method,
      ...(crypto ? [network] : []),
      ...(!crypto || payout
        ? [
            field(
              "accountRef",
              payout
                ? crypto
                  ? "The recipient’s crypto address on networkName. Use the exact address on the selected network."
                  : "The recipient’s international mobile-money phone number."
                : "The payer’s international phone number. The customer may need to approve a prompt on this phone.",
              payout
                ? crypto
                  ? "L’adresse crypto du bénéficiaire sur networkName. Utilisez l’adresse exacte sur le réseau choisi."
                  : "Le numéro mobile money international du bénéficiaire."
                : "Le numéro international du payeur. Le client peut devoir approuver une demande sur ce téléphone.",
            ),
          ]
        : []),
      fees,
      intent,
    ],
  };
}
const lookup: GuideExample = {
  method: "GET",
  path: `${base}/transactions/{reference}`,
  fields: [
    field(
      "fondekaReference",
      "Fondeka provides this reference so you can check the transaction’s status on Fondeka. Save it exactly and use it in /transactions/{reference}.",
      "Fondeka vous fournit cette référence pour consulter le statut de la transaction chez Fondeka. Conservez-la telle quelle et utilisez-la dans /transactions/{reference}.",
      "response",
    ),
    field(
      "status",
      "ACCEPTED is queued; PROCESSING means execution has started or its outcome is unresolved. Keep polling both states. Only confirmed COMPLETED can support fulfillment after reconciliation.",
      "ACCEPTED est en file d’attente ; PROCESSING signifie que l’exécution a commencé ou que le résultat reste indéterminé. Poursuivez le suivi dans ces deux états. Seul COMPLETED confirmé permet la livraison après rapprochement.",
      "response",
    ),
  ],
};
const collectionEvent: GuideExample = {
  method: "POST",
  path: "https://merchant.example/fondeka/webhooks",
  incoming: true,
  fields: [
    field(
      "id",
      "Deduplicate this stable event ID and check it matches X-Fondeka-Event-Id. Delivery is at least once.",
      "Dédupliquez cet identifiant stable et comparez-le à X-Fondeka-Event-Id. La livraison est au moins une fois.",
    ),
    field(
      "data",
      "Use your Business webhook secret. Check both environments, fondekaReference, status, currency and amount before fulfillment.",
      "Utilisez le secret webhook de votre Business. Vérifiez les deux environnements, fondekaReference, le statut, la devise et amount avant livraison.",
    ),
  ],
};
function confirmationExamples(
  payout = false,
  crypto = false,
): NonNullable<GuideLesson["confirmation"]> {
  const paymentAction = payout ? "BUSINESS_API_PAYOUT" : "BUSINESS_API_COLLECTION";
  return {
    lookup: {
      ...lookup,
      paymentAction,
      paymentKind: crypto ? "CRYPTO" : "MOBILE_MONEY",
      responseFocus: crypto ? "cryptoDetails" : undefined,
    },
    webhook: { ...collectionEvent, paymentAction, paymentKind: crypto ? "CRYPTO" : "MOBILE_MONEY" },
  };
}
const completionCheck: GuideLesson["check"] = {
  question: [
    "A 202 response arrives. Can you fulfill the order?",
    "Vous recevez une réponse 202. Pouvez-vous livrer la commande ?",
  ],
  answers: [
    ["Yes, the request was accepted", "Oui, la demande a été acceptée"],
    [
      "Wait for confirmed completion and reconcile",
      "Attendre la confirmation et rapprocher le paiement",
    ],
  ],
  correct: 1,
  explanation: [
    "202 accepts queued work. Match Business, environment, currency and settlement before fulfillment.",
    "202 accepte le traitement. Vérifiez le Business, l’environnement, la devise et le règlement avant de livrer.",
  ],
};
const paidFlow = [
  ["Your server", "Votre serveur"],
  ["Fondeka", "Fondeka"],
  ["Fiat wallet", "Portefeuille fiat"],
] as const;
const deliveryFlow = [
  ["Signed event", "Événement signé"],
  ["Verify + store", "Vérifier + stocker"],
  ["Fulfill once", "Livrer une fois"],
] as const;
export const apiGuideTracks: GuideTrack[] = [
  {
    id: "overview",
    title: ["Payments for your business", "Les paiements pour votre activité"],
    summary: [
      "Collect and send mobile-money and crypto payments from your application, with settlement in your account’s fiat wallets.",
      "Encaissez et envoyez des paiements mobile money et crypto depuis votre application, avec règlement dans les portefeuilles fiat de votre compte.",
    ],
    icon: "map",
    tone: "blue",
    lessons: [
      {
        id: "map",
        title: ["What the API does", "Ce que fait l’API"],
        summary: [
          "Discover the payment services and routes available for your account before integrating.",
          "Découvrez les services de paiement et les routes disponibles pour votre compte avant l’intégration.",
        ],
        flow: paidFlow,
      },
    ],
  },
  {
    id: "quickstart",
    title: ["Get ready to integrate", "Préparez votre intégration"],
    summary: [
      "Your Business ID, API key and webhook signing secret. Everything you need to get started.",
      "Votre Business ID, votre clé API et votre secret de signature webhook. L’essentiel pour commencer.",
    ],
    icon: "rocket",
    tone: "rose",
    lessons: [
      {
        id: "setup",
        title: ["Integration essentials", "Les essentiels de l’intégration"],
        summary: [
          "Find your Business ID and create your sandbox credentials.",
          "Retrouvez votre Business ID et créez vos identifiants sandbox.",
        ],
        flow: [
          ["Business ID", "Business ID"],
          ["API key", "Clé API"],
          ["Ready to integrate", "Prêt à intégrer"],
        ],
      },
    ],
  },
  {
    id: "mobile-money-collection",
    title: ["Mobile-money collections", "Encaissements mobile money"],
    summary: [
      "The customer approves. Your fiat wallet receives confirmed net funds.",
      "Le client approuve. Votre portefeuille fiat reçoit le net confirmé.",
    ],
    icon: "collect",
    tone: "green",
    lessons: [
      {
        id: "request",
        title: ["Collection request", "Requête d’encaissement"],
        summary: [
          "A collection identifies the payer by their international phone number and a configured method/currency pair.",
          "Un encaissement identifie le payeur par son numéro international et une paire moyen/devise configurée.",
        ],
        flow: [
          ["Customer phone", "Téléphone client"],
          ["Approval", "Approbation"],
          ["Fiat wallet", "Portefeuille fiat"],
        ],
        example: paymentExample(),
        tips: [
          mobileMoneyCountryAccess,
          mobileMoneyDomesticPolicy,
          [
            "These examples use SANDBOX credentials. LIVE ignores the X-Simulate-Error-Code header and processes a real payment; availability and limits depend on the route.",
            "Ces exemples utilisent des clés SANDBOX. LIVE ignore l’en-tête X-Simulate-Error-Code et traite un paiement réel ; disponibilité et limites dépendent de la route.",
          ],
        ],
      },
      {
        id: "confirmation",
        title: ["Two ways to check the payment", "Deux façons de vérifier le paiement"],
        summary: [
          "Look up the current transaction or receive a signed webhook. Both report the outcome of the same payment.",
          "Consultez la transaction actuelle ou recevez un webhook signé. Les deux indiquent le résultat du même paiement.",
        ],
        flow: [
          ["Payment reference", "Référence du paiement"],
          ["Lookup or webhook", "Consultation ou webhook"],
          ["Confirmed outcome", "Résultat confirmé"],
        ],
        confirmation: confirmationExamples(),
        check: completionCheck,
      },
    ],
  },
  {
    id: "mobile-money-payout",
    title: ["Mobile-money payouts", "Décaissements mobile money"],
    summary: [
      "A payout reserves the gross fiat amount once and reports the recipient’s payment outcome.",
      "Un décaissement réserve le montant fiat brut une fois et indique le résultat du paiement au bénéficiaire.",
    ],
    icon: "send",
    tone: "blue",
    lessons: [
      {
        id: "request",
        title: ["Payout request", "Requête de décaissement"],
        summary: [
          "The account wallet covers the gross amount. accountRef is the recipient’s mobile-money phone number.",
          "Le portefeuille du compte couvre le montant brut. accountRef est le numéro mobile money du bénéficiaire.",
        ],
        flow: [
          ["Fiat wallet", "Portefeuille fiat"],
          ["Gross reserved", "Brut réservé"],
          ["Recipient phone", "Téléphone bénéficiaire"],
        ],
        example: paymentExample(true),
        tips: [mobileMoneyCountryAccess, mobileMoneyDomesticPolicy],
      },
      {
        id: "refund",
        title: ["Two ways to check the payout", "Deux façons de vérifier le décaissement"],
        summary: [
          "Completion never debits twice. A failed payout does not automatically mean refunded.",
          "La confirmation ne débite jamais deux fois. Un échec ne signifie pas automatiquement un remboursement.",
        ],
        flow: [
          ["Accepted", "Accepté"],
          ["Track reference", "Suivre la référence"],
          ["Reconcile", "Rapprocher"],
        ],
        confirmation: confirmationExamples(true),
        check: {
          question: [
            "A payout is FAILED. Is its wallet refund confirmed?",
            "Un décaissement est FAILED. Son remboursement est-il confirmé ?",
          ],
          answers: [
            ["The wallet has been refunded", "Le portefeuille a été remboursé"],
            [
              "Reconcile; no refund is confirmed",
              "Rapprocher ; aucun remboursement n’est confirmé",
            ],
          ],
          correct: 1,
          explanation: [
            "Check wallet records or contact support to confirm the refund. Failure status alone cannot.",
            "Consultez les écritures du portefeuille ou l’assistance pour confirmer le remboursement. L’état d’échec ne suffit pas.",
          ],
        },
      },
    ],
  },
  {
    id: "crypto-collection",
    title: ["Crypto collections", "Encaissements crypto"],
    summary: [
      "A crypto collection creates a fiat-priced external invoice and returns exact token payment instructions.",
      "Un encaissement crypto crée une facture externe en fiat et retourne les instructions exactes de paiement en crypto.",
    ],
    icon: "crypto-collect",
    tone: "violet",
    lessons: [
      {
        id: "invoice",
        title: ["Crypto collection request", "Requête d’encaissement crypto"],
        summary: [
          "USDT is the payment method. USD is the fiat price. No payer address is required.",
          "USDT est le moyen de paiement. USD est le prix fiat. Aucune adresse payeur n’est requise.",
        ],
        flow: [
          ["Fiat amount", "Montant fiat"],
          ["Crypto invoice", "Facture crypto"],
          ["Fiat settlement", "Règlement fiat"],
        ],
        example: paymentExample(false, true),
        resources: [
          {
            file: "crypto-sandbox-simulations.md",
            label: ["Crypto sandbox simulations", "Simulations crypto en sandbox"],
          },
        ],
        tips: [
          [
            "An external invoice never spends the merchant’s own crypto balance.",
            "Une facture externe ne consomme jamais le solde crypto du marchand.",
          ],
        ],
      },
      {
        id: "instructions",
        title: ["Invoice instructions", "Instructions de facture"],
        summary: [
          "cryptoDetails is omitted until instructions are ready. Refresh the existing fondekaReference; do not create a second invoice.",
          "cryptoDetails est omis tant que les instructions ne sont pas prêtes. Actualisez fondekaReference ; ne créez pas une seconde facture.",
        ],
        flow: [
          ["Reference", "Référence"],
          ["Invoice ready", "Facture prête"],
          ["Exact instructions", "Instructions exactes"],
        ],
        example: {
          ...lookup,
          responseFocus: "cryptoDetails",
          fields: [
            field(
              "cryptoDetails",
              "Omitted while invoice creation is queued. Once available, use the exact returned address, network, token amount and expiry.",
              "Omis pendant la création de facture. Utilisez ensuite l’adresse, le réseau, le montant crypto et l’expiration exacts retournés.",
              "response",
            ),
            field(
              "amount",
              "Reconcile actual confirmed net settlement. Underpayments and overpayments can change this amount.",
              "Rapprochez le règlement net réel confirmé. Un paiement insuffisant ou excédentaire peut modifier ce montant.",
              "response",
            ),
          ],
        },
        check: {
          question: [
            "Does amount:10 with currency:USD mean 10 USDT?",
            "amount:10 avec currency:USD signifie-t-il 10 USDT ?",
          ],
          answers: [
            ["Yes, it is the token quantity", "Oui, c’est la quantité de jetons"],
            ["No, use cryptoDetails.amountInCrypto", "Non, utilisez cryptoDetails.amountInCrypto"],
          ],
          correct: 1,
          explanation: [
            "Request amounts are always fiat. Token instructions come from the provider quote; never pay an expired invoice.",
            "Les montants demandés sont toujours fiat. Les instructions crypto viennent du devis fournisseur ; ne payez jamais une facture expirée.",
          ],
        },
      },
      {
        id: "confirmation",
        title: ["Two ways to confirm settlement", "Deux façons de confirmer le règlement"],
        summary: [
          "Look up the existing transaction or verify its signed webhook, then reconcile the actual fiat settlement.",
          "Consultez la transaction existante ou vérifiez son webhook signé, puis rapprochez le règlement fiat réel.",
        ],
        flow: [
          ["Payment reference", "Référence du paiement"],
          ["Lookup or webhook", "Consultation ou webhook"],
          ["Fiat settlement", "Règlement fiat"],
        ],
        confirmation: confirmationExamples(false, true),
        tips: [
          [
            "Use amount in the confirmed currency for the completed collection’s net credit. Compare it with the original order amount; crypto underpayments or overpayments can differ from the quote.",
            "Utilisez amount dans la devise confirmée pour le crédit net de l’encaissement terminé. Comparez-le au montant de commande initial ; un paiement crypto insuffisant ou excédentaire peut différer du devis.",
          ],
        ],
        check: completionCheck,
      },
    ],
  },
  {
    id: "crypto-payout",
    title: ["Crypto payouts", "Décaissements crypto"],
    summary: [
      "A crypto payout debits a fiat wallet and sends the quoted token amount on the selected network.",
      "Un décaissement crypto débite un portefeuille fiat et envoie le montant crypto coté sur le réseau choisi.",
    ],
    icon: "crypto-send",
    tone: "teal",
    lessons: [
      {
        id: "destination",
        title: ["Crypto payout request", "Requête de décaissement crypto"],
        summary: [
          "accountRef is the recipient’s crypto address. networkName identifies the network for that address.",
          "accountRef est l’adresse crypto du bénéficiaire. networkName identifie le réseau de cette adresse.",
        ],
        flow: [
          ["Fiat gross", "Brut fiat"],
          ["Token quote", "Devis crypto"],
          ["Crypto address", "Adresse crypto"],
        ],
        example: paymentExample(true, true),
        resources: [
          {
            file: "crypto-sandbox-simulations.md",
            label: ["Crypto sandbox simulations", "Simulations crypto en sandbox"],
          },
        ],
        tips: [
          [
            "Wrong-network transfers can be unrecoverable. LIVE method/network availability and payout eligibility must be confirmed.",
            "Les transferts sur un mauvais réseau peuvent être irrécupérables. Confirmez la disponibilité LIVE et l’éligibilité au décaissement.",
          ],
        ],
      },
      {
        id: "reconcile",
        title: ["Two ways to check the payout", "Deux façons de vérifier le décaissement"],
        summary: [
          "Track the existing payment through unknown outcomes. The wallet debit remains fiat-denominated.",
          "Suivez le paiement existant lorsque le résultat est inconnu. Le débit du portefeuille reste en fiat.",
        ],
        flow: [
          ["Reference", "Référence"],
          ["Confirmation", "Confirmation"],
          ["Reconciliation", "Rapprochement"],
        ],
        confirmation: confirmationExamples(true, true),
        check: {
          question: [
            "A payout times out. Which retry is safe?",
            "Un décaissement dépasse le délai. Quelle relance est correcte ?",
          ],
          answers: [
            [
              "Same key, identical body, reconcile the reference",
              "Même clé, corps identique, rapprochement de la référence",
            ],
            ["A new key for a replacement payout", "Une nouvelle clé pour un autre décaissement"],
          ],
          correct: 0,
          explanation: [
            "A timeout does not prove failure. Preserve the accepted intent and investigate unresolved outcomes.",
            "Un délai dépassé ne prouve pas un échec. Conservez l’intention acceptée et examinez les résultats non résolus.",
          ],
        },
      },
    ],
  },
  billPaymentsTrack,
  {
    id: "recharges",
    title: ["Airtime and data bundles", "Crédit et forfaits internet"],
    summary: [
      "Use your fiat wallet to recharge a mobile number. Fund your sandbox wallet to try both products first.",
      "Rechargez un numéro de téléphone avec votre portefeuille en monnaie locale. Vous pouvez d’abord tester les deux produits avec le solde de votre portefeuille de test.",
    ],
    icon: "recharges",
    tone: "teal",
    lessons: [
      {
        id: "discover",
        title: ["Find offers", "Rechercher des offres"],
        summary: [
          "Look up a number in international format. For variable airtime, include the requested amount. This lookup never debits your wallet.",
          "Indiquez le numéro au format international. Pour une recharge à montant libre, précisez le montant. Cette recherche ne débite pas votre portefeuille.",
        ],
        flow: [
          ["Choose a product", "Choisir un produit"],
          ["Check the operator", "Vérifier l’opérateur"],
          ["Compare terms and total cost", "Comparer les conditions et le coût total"],
        ],
        example: {
          method: "POST",
          path: `${base}/recharges/catalog`,
          exampleName: "bundles",
          fields: [],
          completeRequestFields: true,
        },
      },
      {
        id: "request",
        title: ["Send airtime", "Envoyer du crédit"],
        summary: [
          "Enter the face amount in the wallet currency. If several offers match, use a catalog offer code instead. Keep the same idempotency key and body on retries.",
          "Saisissez le montant nominal dans la devise du portefeuille. Si plusieurs offres correspondent, utilisez le code d’une offre du catalogue. Conservez la clé d’idempotence et le même contenu pour chaque nouvel essai.",
        ],
        flow: [
          ["Confirm the number", "Confirmer le numéro"],
          ["Check the wallet price", "Vérifier le prix débité"],
          ["Save the reference", "Conserver la référence"],
        ],
        tips: [
          [
            "Set FONDEKA_RECHARGE_INTENT to a unique idempotency key for this purchase. Reuse it with the identical request if the connection drops.",
            "Définissez FONDEKA_RECHARGE_INTENT avec une clé d’idempotence unique pour cet achat. En cas de coupure, réutilisez-la avec la même demande.",
          ],
        ],
        example: {
          method: "POST",
          path: `${base}/recharges`,
          exampleName: "airtime",
          paymentKind: "BALANCE",
          fields: [],
          completeRequestFields: true,
        },
      },
      {
        id: "offers",
        title: ["Buy a data bundle", "Acheter un forfait internet"],
        summary: [
          "Replace COPY_FROM_CATALOG with the selected offerCode for the same recipient and currency. Check the allowance and validity even if two offers have the same price.",
          "Remplacez COPY_FROM_CATALOG par le code offerCode choisi pour ce bénéficiaire et cette devise. Vérifiez le volume et la validité, même si deux offres ont le même prix.",
        ],
        flow: [
          ["Select the bundle", "Choisir le forfait"],
          ["Cap the wallet debit", "Plafonner le débit"],
          ["Submit once", "Envoyer une seule fois"],
        ],
        tips: [
          [
            "Set FONDEKA_RECHARGE_INTENT to a unique idempotency key for this purchase. Reuse it with the identical request if the connection drops.",
            "Définissez FONDEKA_RECHARGE_INTENT avec une clé d’idempotence unique pour cet achat. En cas de coupure, réutilisez-la avec la même demande.",
          ],
        ],
        example: {
          method: "POST",
          path: `${base}/recharges`,
          exampleName: "bundle",
          paymentKind: "BALANCE",
          fields: [],
          completeRequestFields: true,
        },
      },
      {
        id: "confirmation",
        title: ["Confirm delivery", "Confirmer la livraison"],
        summary: [
          "HTTP 202 confirms acceptance. Wait for COMPLETED before confirming delivery. Verify signed business_api.recharge.completed or business_api.recharge.failed events and check refunded after a failure.",
          "Le code HTTP 202 indique que la demande a été acceptée. Attendez COMPLETED pour confirmer la livraison. Vérifiez la signature des événements business_api.recharge.completed ou business_api.recharge.failed et le champ refunded en cas d’échec.",
        ],
        flow: [
          ["Use fondekaReference", "Utiliser fondekaReference"],
          ["Read the status", "Lire le statut"],
          ["Check the refund", "Vérifier le remboursement"],
        ],
        example: { method: "GET", path: `${base}/recharges/{reference}`, fields: [] },
      },
      {
        id: "history",
        title: ["Review purchases", "Consulter les achats"],
        summary: [
          "List purchases in the key’s environment. Filter by orderReference to reconcile a customer order.",
          "Consultez les achats dans l’environnement de la clé. Filtrez par orderReference pour retrouver une commande.",
        ],
        flow: [
          ["Select the environment", "Choisir l’environnement"],
          ["Find the order", "Trouver la commande"],
          ["Match the debit", "Rapprocher le débit"],
        ],
        example: { method: "GET", path: `${base}/recharges`, fields: [] },
      },
    ],
  },
  paymentQuotesTrack,
  {
    id: "concepts",
    title: ["Follow the money", "Suivez les fonds"],
    summary: [
      "Net, fees, gross and actual settlement each have a different job.",
      "Net, frais, brut et règlement réel jouent chacun un rôle précis.",
    ],
    icon: "states",
    tone: "blue",
    lessons: [
      {
        id: "wallets",
        title: ["Read your account wallets", "Consultez vos portefeuilles"],
        summary: [
          "LIVE credentials read real fiat balances. SANDBOX credentials read virtual balances, shared across the account’s Businesses.",
          "Les clés LIVE consultent les soldes fiat réels. Les clés SANDBOX consultent les soldes virtuels, partagés entre les Business du compte.",
        ],
        flow: paidFlow,
        example: {
          method: "GET",
          path: base + "/wallets",
          fields: [
            field(
              "balance",
              "The available account balance in this currency and environment.",
              "Le solde disponible du compte dans cette devise et cet environnement.",
              "response",
            ),
            field(
              "environment",
              "Determined by the API key. The portal environment switch does not change a credential’s environment.",
              "Déterminé par la clé API. Le sélecteur du portail ne change pas l’environnement d’une clé.",
              "response",
            ),
          ],
        },
      },
      {
        id: "amounts",
        title: ["Read an amount breakdown", "Lisez le détail des montants"],
        summary: [
          "Illustrative sandbox fees: 10 USD net + 0.30 USD fees = 10.30 USD gross.",
          "Frais sandbox illustratifs : 10 USD nets + 0,30 USD de frais = 10,30 USD bruts.",
        ],
        flow: [
          ["10 USD net", "10 USD nets"],
          ["+ 0.30 USD fees", "+ 0,30 USD de frais"],
          ["10.30 USD gross", "10,30 USD bruts"],
        ],
        example: {
          ...lookup,
          fields: [
            field(
              "amount",
              "Net fiat amount after fees. A completed collection shows the actual wallet credit; before completion, this is the accepted quote.",
              "Montant fiat net après frais. Pour un encaissement terminé, c’est le crédit réel du portefeuille ; avant confirmation, c’est le devis accepté.",
              "response",
            ),
            field(
              "fee",
              "One combined fee in the payment’s fiat currency. grossAmount = amount + fee.",
              "Les frais totaux dans la devise fiat du paiement. grossAmount = amount + fee.",
              "response",
            ),
            field(
              "grossAmount",
              "Net amount plus fee. Accepted payouts reserve/debit this amount once; completed collections show the reconciled gross.",
              "Montant net plus frais. Les décaissements acceptés réservent/débitent ce montant une fois ; les encaissements terminés indiquent le brut réel.",
              "response",
            ),
          ],
        },
      },
      {
        id: "states",
        title: ["Separate acceptance from completion", "Distinguez acceptation et confirmation"],
        summary: [
          "ACCEPTED is queued. PROCESSING is executing or unresolved. COMPLETED and FAILED are final.",
          "ACCEPTED est en file d’attente. PROCESSING est en cours d’exécution ou indéterminé. COMPLETED et FAILED sont finaux.",
        ],
        flow: [
          ["ACCEPTED", "ACCEPTED"],
          ["PROCESSING", "PROCESSING"],
          ["COMPLETED / FAILED", "COMPLETED / FAILED"],
        ],
        tips: [
          [
            "Collections credit only after confirmation. Payouts debit/reserve gross at acceptance and never debit again on completion.",
            "Les encaissements créditent après confirmation. Les décaissements réservent/débitent le brut à l’acceptation, jamais une seconde fois à la confirmation.",
          ],
          [
            "FAILED includes cancellation/expiry; check wallet records or support for refunds. PROCESSING includes unresolved provider/manual review: keep fondekaReference and do not automatically replace.",
            "FAILED inclut annulation/expiration ; vérifiez les écritures du portefeuille ou contactez l’assistance pour les remboursements. PROCESSING inclut les rapprochements fournisseur/manuels non résolus : conservez fondekaReference, sans remplacement automatique.",
          ],
        ],
        check: completionCheck,
      },
    ],
  },
  {
    id: "webhooks",
    title: [
      "Turn events into trusted updates",
      "Transformez les événements en mises à jour fiables",
    ],
    summary: [
      "Verify. Store. Acknowledge. Fulfill once.",
      "Vérifiez. Stockez. Acquittez. Livrez une fois.",
    ],
    icon: "webhook",
    tone: "violet",
    lessons: [
      {
        id: "envelope",
        title: ["Inspect the event envelope", "Examinez l’enveloppe de l’événement"],
        summary: [
          "A terminal event contains a complete payment snapshot, not just a status.",
          "Un événement final contient un instantané complet du paiement, pas seulement un état.",
        ],
        flow: deliveryFlow,
        example: collectionEvent,
      },
      {
        id: "verify",
        title: ["Verify the exact bytes", "Vérifiez les octets exacts"],
        summary: [
          "HMAC-SHA256(signing secret, timestamp + '.' + raw body). Compare in constant time.",
          "HMAC-SHA256(secret de signature, timestamp + '.' + corps brut). Comparez en temps constant.",
        ],
        flow: [
          ["Raw bytes", "Octets bruts"],
          ["HMAC + ±300s", "HMAC + ±300 s"],
          ["Durable inbox", "Boîte durable"],
        ],
        resources: [
          {
            file: "examples/node/webhook.mjs",
            label: ["Node.js verification example", "Exemple de vérification Node.js"],
          },
          {
            file: "examples/python/webhook.py",
            label: ["Python verification example", "Exemple de vérification Python"],
          },
        ],
        tips: [
          [
            "Read X-Fondeka-Timestamp and X-Fondeka-Signature (v1=lowercase hex). Use the webhook secret, not the API key. Parse JSON only after verification.",
            "Lisez X-Fondeka-Timestamp et X-Fondeka-Signature (v1=hex minuscule). Utilisez le secret webhook, pas la clé API. Analysez le JSON après vérification.",
          ],
          [
            "Commit the verified event before 2xx. Retries: up to 10 attempts; event ID/body stay fixed, timestamp/signature change. No ordering guarantee.",
            "Validez le stockage avant 2xx. Jusqu’à 10 tentatives ; identifiant/corps fixes, timestamp/signature renouvelés. Aucun ordre garanti.",
          ],
        ],
        check: {
          question: [
            "Which secret verifies the webhook signature?",
            "Quel secret vérifie la signature webhook ?",
          ],
          answers: [
            ["The API key", "La clé API"],
            ["The separate webhook signing secret", "Le secret de signature webhook distinct"],
          ],
          correct: 1,
          explanation: [
            "Keep the last configured receiver and original signing secret for accepted payments, even after key revocation. During a URL change, keep the previous receiver available for attempts already in flight.",
            "Gardez le dernier récepteur configuré et le secret de signature d’origine pour les paiements acceptés, même après révocation. Lors d’un changement d’URL, gardez l’ancien récepteur disponible pour les tentatives déjà en cours.",
          ],
        },
      },
    ],
  },
  {
    id: "testing",
    title: ["Practice the difficult outcomes", "Entraînez-vous aux cas difficiles"],
    summary: [
      "Test failures, pending confirmations and retries with virtual funds before going live.",
      "Testez les échecs, confirmations en attente et relances avec des fonds virtuels avant la production.",
    ],
    icon: "test",
    tone: "amber",
    lessons: [
      {
        id: "error-codes",
        title: ["Discover endpoint errors", "Découvrez les erreurs par endpoint"],
        summary: [
          "Read the catalog before choosing a simulation.",
          "Consultez le catalogue avant de choisir une simulation.",
        ],
        flow: [
          ["Endpoint", "Endpoint"],
          ["Request or processing", "Requête ou traitement"],
          ["Supported code", "Code pris en charge"],
        ],
        example: { method: "GET", path: `${base}/error-codes`, fields: [] },
      },
      {
        id: "scenarios",
        title: ["Choose an endpoint error", "Choisissez une erreur de l’endpoint"],
        summary: [
          "Use a new logical intent when changing a processing outcome. Accepted retries preserve the original code.",
          "Créez une nouvelle intention pour changer de résultat de traitement. Les relances acceptées conservent le code d’origine.",
        ],
        flow: [
          ["Error code", "Code d’erreur"],
          ["Sandbox worker", "Traitement sandbox"],
          ["Expected state", "État attendu"],
        ],
        example: {
          ...paymentExample(),
          fields: [
            field(
              "X-Simulate-Error-Code",
              "Test how your integration handles an error without contacting a real payment provider.",
              "Testez la gestion d’une erreur par votre intégration sans contacter de fournisseur de paiement réel.",
              "header",
            ),
            intent,
          ],
        },
      },
      {
        id: "crypto-collection-scenarios",
        title: ["Test a crypto collection", "Testez un encaissement crypto"],
        summary: [
          "Choose invoice expiry, an unavailable network or pending confirmations from this operation’s CRYPTO processingErrors. Read resultingStatus before testing.",
          "Choisissez l’expiration de facture, un réseau indisponible ou des confirmations en attente parmi les processingErrors CRYPTO de cette opération. Consultez resultingStatus avant le test.",
        ],
        flow: [
          ["SANDBOX request", "Requête SANDBOX"],
          ["ACCEPTED → PROCESSING", "ACCEPTED → PROCESSING"],
          ["Failed or still pending", "Échec ou attente persistante"],
        ],
        example: {
          ...paymentExample(false, true),
          fields: [
            field(
              "X-Simulate-Error-Code",
              "Select a supported CRYPTO processing condition from this endpoint’s error catalog. No provider or blockchain is called.",
              "Sélectionnez une condition de traitement CRYPTO prise en charge dans le catalogue d’erreurs de cet endpoint. Aucun fournisseur ni blockchain n’est contacté.",
              "header",
            ),
            intent,
          ],
        },
        tips: [
          [
            "CRYPTO_INVOICE_EXPIRED ends FAILED with no wallet credit. cryptoDetails.expiresAt matches the scheduled sandbox deadline; the final backend status is authoritative.",
            "CRYPTO_INVOICE_EXPIRED finit FAILED sans crédit au portefeuille. cryptoDetails.expiresAt correspond à l’échéance sandbox prévue ; l’état final du backend fait foi.",
          ],
          [
            "CRYPTO_CONFIRMATIONS_PENDING stays PROCESSING with no credit, failureCode or terminal webhook. Poll with backoff. There is no resolve-pending endpoint; use a fresh intent for a separate terminal test.",
            "CRYPTO_CONFIRMATIONS_PENDING reste PROCESSING sans crédit, failureCode ni webhook final. Espacez les consultations. Aucun endpoint ne résout cette attente ; utilisez une nouvelle intention pour un test final distinct.",
          ],
          [
            "Sandbox payment instructions are unpayable fixtures. Never send real crypto to them. These scenarios do not simulate partial or overpaid settlement amounts.",
            "Les instructions sandbox sont des données de test non payables. N’y envoyez jamais de vraies cryptos. Ces scénarios ne simulent pas les montants de règlement partiels ou excédentaires.",
          ],
        ],
        resources: [
          {
            file: "crypto-sandbox-simulations.md",
            label: ["Crypto sandbox simulations", "Simulations crypto en sandbox"],
          },
        ],
      },
      {
        id: "crypto-payout-scenarios",
        title: ["Test a crypto payout", "Testez un décaissement crypto"],
        summary: [
          "Use a configured method and network, a destination and enough virtual funds for the gross debit. Choose a compatible payout condition from the current catalog.",
          "Utilisez un moyen et un réseau configurés, une destination et un solde virtuel suffisant pour le débit brut. Choisissez une condition compatible avec le décaissement dans le catalogue actuel.",
        ],
        flow: [
          ["Virtual gross debit", "Débit brut virtuel"],
          ["Sandbox processing", "Traitement sandbox"],
          ["Inspect state and ledger", "Vérifier état et écritures"],
        ],
        example: {
          ...paymentExample(true, true),
          fields: [
            field(
              "X-Simulate-Error-Code",
              "Test CRYPTO_ADDRESS_INVALID, CRYPTO_NETWORK_UNAVAILABLE, CRYPTO_TRANSFER_REJECTED or CRYPTO_CONFIRMATIONS_PENDING only when advertised for this operation.",
              "Testez CRYPTO_ADDRESS_INVALID, CRYPTO_NETWORK_UNAVAILABLE, CRYPTO_TRANSFER_REJECTED ou CRYPTO_CONFIRMATIONS_PENDING uniquement si le catalogue les annonce pour cette opération.",
              "header",
            ),
            intent,
          ],
        },
        tips: [
          [
            "CRYPTO_TRANSFER_REJECTED fails before broadcast. Acceptance debits the virtual gross amount once; failure refunds it once only if the policy saved at acceptance permits it. Check PAYOUT_DEBIT and any linked PAYOUT_REFUND.",
            "CRYPTO_TRANSFER_REJECTED échoue avant diffusion. L’acceptation débite une fois le brut virtuel ; l’échec le rembourse une seule fois si la politique enregistrée à l’acceptation le permet. Vérifiez PAYOUT_DEBIT et tout PAYOUT_REFUND associé.",
          ],
          [
            "CRYPTO_CONFIRMATIONS_PENDING remains PROCESSING and keeps the original gross debit reserved, with no automatic refund or terminal webhook. Never treat an unresolved payout as a failed transfer.",
            "CRYPTO_CONFIRMATIONS_PENDING reste PROCESSING et conserve le débit brut d’origine réservé, sans remboursement automatique ni webhook final. Ne considérez jamais un décaissement non résolu comme un transfert échoué.",
          ],
          [
            "Authentication, ownership, access, route, amount and wallet checks still apply. Unsupported operation/payment-type combinations return 400 INVALID_TEST_ERROR_CODE before acceptance.",
            "Les contrôles d’authentification, de propriété, d’accès, de route, de montant et de portefeuille restent applicables. Une combinaison opération/type de paiement non prise en charge renvoie 400 INVALID_TEST_ERROR_CODE avant acceptation.",
          ],
        ],
        resources: [
          {
            file: "crypto-sandbox-simulations.md",
            label: ["Crypto sandbox simulations", "Simulations crypto en sandbox"],
          },
        ],
      },
      {
        id: "fund",
        title: ["Add virtual funds", "Ajoutez des fonds virtuels"],
        summary: [
          "Funding is synchronous, account-scoped and isolated from real wallets.",
          "L’approvisionnement est synchrone, au niveau du compte et isolé des portefeuilles réels.",
        ],
        flow: [
          ["Virtual top-up", "Approvisionnement virtuel"],
          ["Sandbox wallet", "Portefeuille sandbox"],
          ["Test payout", "Décaissement de test"],
        ],
        example: {
          method: "POST",
          path: `${base}/sandbox-wallets/top-ups`,
          fields: [
            field(
              "amount",
              "From 0.01 to 1,000,000 units per top-up. Maximum 100 new top-ups per account/currency wallet per UTC day; identical replay uses no extra quota slot.",
              "De 0,01 à 1 000 000 d’unités par apport. Maximum 100 nouveaux apports par portefeuille de compte et de devise, par jour UTC ; une relance identique ne consomme pas de quota.",
            ),
            currency,
            intent,
          ],
        },
        tips: [
          [
            "Read /wallets and /sandbox-wallets/USD/entries?page=0&size=20. History totals live in the response’s page object.",
            "Consultez /wallets et /sandbox-wallets/USD/entries?page=0&size=20. Les totaux de l’historique sont dans l’objet page.",
          ],
        ],
      },
      {
        id: "convert",
        title: ["Quote, then convert", "Obtenez un devis, puis convertissez"],
        summary: [
          "A quote reserves nothing. Execute separately with an idempotency key and current synthetic rates.",
          "Un devis ne réserve rien. Exécutez séparément avec une clé d’idempotence et les taux synthétiques actuels.",
        ],
        flow: [
          ["USD quote", "Devis USD"],
          ["Confirm conversion", "Confirmer la conversion"],
          ["EUR wallet", "Portefeuille EUR"],
        ],
        example: {
          method: "POST",
          path: `${base}/sandbox-wallets/convert/quote`,
          fields: [
            amount,
            field(
              "sourceCurrency",
              "The fiat wallet to debit. Source and target must differ and have configured fixture rates.",
              "Le portefeuille fiat à débiter. Source et cible doivent différer et disposer de taux de test configurés.",
            ),
            field(
              "targetCurrency",
              "The fiat wallet to credit. POST /sandbox-wallets/convert executes with the same fields plus an Idempotency-Key header.",
              "Le portefeuille fiat à créditer. POST /sandbox-wallets/convert exécute avec les mêmes champs et un en-tête Idempotency-Key.",
            ),
          ],
        },
        check: {
          question: [
            "A request times out. Should you generate a new key?",
            "Une requête dépasse le délai. Faut-il créer une nouvelle clé ?",
          ],
          answers: [
            [
              "No, recover using the same key and body",
              "Non, récupérez le résultat avec la même clé et le même corps",
            ],
            ["Yes, to start over", "Oui, pour recommencer"],
          ],
          correct: 0,
          explanation: [
            "Reconcile the original intent. HTTP 409 means a key was reused with different content; 429 requires backoff.",
            "Rapprochez l’intention d’origine. HTTP 409 indique une clé réutilisée avec un contenu différent ; 429 demande d’espacer les requêtes.",
          ],
        },
      },
      {
        id: "execute-conversion",
        title: ["Execute the conversion", "Exécutez la conversion"],
        summary: [
          "Confirm once with a stable idempotency key. The returned conversion links the debit and credit.",
          "Confirmez une fois avec une clé d’idempotence stable. La conversion retournée relie débit et crédit.",
        ],
        flow: [
          ["USD debit", "Débit USD"],
          ["Conversion", "Conversion"],
          ["EUR credit", "Crédit EUR"],
        ],
        example: {
          method: "POST",
          path: base + "/sandbox-wallets/convert",
          fields: [
            intent,
            field(
              "targetAmount",
              "The authoritative target amount from the backend, not a locally rounded estimate.",
              "Le montant cible de référence fourni par le backend, pas une estimation arrondie localement.",
              "response",
            ),
          ],
        },
      },
      {
        id: "history",
        title: ["Read the wallet ledger", "Lisez le registre du portefeuille"],
        summary: [
          "Entries are immutable and ordered by newest sequence. Read zero-based pagination totals from page.",
          "Les écritures sont immuables, classées par séquence décroissante. Les totaux de pagination, à partir de zéro, se trouvent dans page.",
        ],
        flow: [
          ["Wallet", "Portefeuille"],
          ["Ledger entries", "Écritures"],
          ["Reconcile", "Rapprocher"],
        ],
        example: {
          method: "GET",
          path: base + "/sandbox-wallets/{currency}/entries",
          fields: [
            field(
              "page",
              "Zero-based page number. The response page object contains size, number, totalElements and totalPages.",
              "Numéro de page à partir de zéro. L’objet page de la réponse contient size, number, totalElements et totalPages.",
              "response",
            ),
          ],
        },
      },
    ],
  },
  {
    id: "go-live",
    title: ["Ready for your first live payment?", "Prêt pour votre premier paiement réel ?"],
    summary: [
      "LIVE payments are enabled by default. Use separate LIVE credentials for production.",
      "Les paiements LIVE sont activés par défaut. Utilisez des clés LIVE distinctes pour la production.",
    ],
    icon: "live",
    tone: "green",
    lessons: [
      {
        id: "prepare",
        title: ["Review production readiness", "Vérifiez votre préparation"],
        summary: [
          "Confirm route availability, fees, limits, account eligibility and payout funding.",
          "Confirmez routes, frais, limites, éligibilité du compte et fonds pour les décaissements.",
        ],
        flow: [
          ["Sandbox tested", "Sandbox testé"],
          ["LIVE key", "Clé LIVE"],
          ["Reconcile first payment", "Rapprocher le premier paiement"],
        ],
        tips: [
          [
            "Test duplicates, timeouts and failed payments. Deploy raw-byte webhook verification, durable storage and monitoring for unresolved outcomes.",
            "Testez doublons, délais dépassés et échecs. Déployez vérification webhook sur octets bruts, stockage durable et suivi des résultats non résolus.",
          ],
          [
            "Issue a separate LIVE key with your production HTTPS webhook URL. LIVE ignores the X-Simulate-Error-Code header. The base URL and v1 routes stay the same.",
            "Émettez une clé LIVE distincte avec l’URL webhook HTTPS de production. LIVE ignore l’en-tête X-Simulate-Error-Code. URL de base et routes v1 restent identiques.",
          ],
          [
            "Contact Fondeka support for LIVE activation only if the API returns 403 BUSINESS_API_LIVE_PAYMENTS_DISABLED. You can continue testing in SANDBOX while access is restored.",
            "Contactez l’assistance Fondeka pour une activation LIVE uniquement si l’API renvoie 403 BUSINESS_API_LIVE_PAYMENTS_DISABLED. Vous pouvez poursuivre les tests en SANDBOX pendant le rétablissement de l’accès.",
          ],
          [
            "Keep secrets server-side. Sandbox clients deliberately reject LIVE keys; deploy your reviewed production integration explicitly.",
            "Gardez les secrets côté serveur. Les clients sandbox refusent les clés LIVE ; déployez explicitement votre intégration de production validée.",
          ],
          [
            "Request budgets are shared across a Business’s keys and LIVE/SANDBOX environments. Cache catalogs, debounce quotes and reduce concurrency. A rate-rejected attempt creates no new payment. Keep any earlier accepted payment reference.",
            "Les budgets de requêtes sont partagés entre les clés d’un Business et les environnements LIVE/SANDBOX. Mettez les catalogues en cache, espacez les devis et réduisez la concurrence. Une tentative refusée par la limite ne crée aucun paiement. Conservez la référence de tout paiement déjà accepté.",
          ],
          [
            "On HTTP 429 or a retryable 503, honor a valid positive Retry-After response header in seconds. Fall back to details.retryAfterSeconds, then exponential backoff. Keep any longer delay, add jitter, bound retries and retain the same Idempotency-Key and payload for payment retries.",
            "Sur HTTP 429 ou un 503 réessayable, respectez un en-tête de réponse Retry-After entier positif en secondes. À défaut, utilisez details.retryAfterSeconds, puis un délai exponentiel. Conservez tout délai plus long, ajoutez une variation aléatoire, limitez les tentatives et gardez la même Idempotency-Key et le même contenu pour les paiements.",
          ],
        ],
        resources: [
          {
            label: ["Rate limits and error handling", "Limites de requêtes et gestion des erreurs"],
            file: "errors.md",
          },
        ],
        check: {
          question: [
            "Does switching the portal header make a sandbox key LIVE?",
            "Changer l’en-tête du portail transforme-t-il une clé sandbox en LIVE ?",
          ],
          answers: [
            ["Yes", "Oui"],
            ["No, issue a separate LIVE credential", "Non, émettez une clé LIVE distincte"],
          ],
          correct: 1,
          explanation: [
            "The key selects the environment. First confirm a small valid live payment against its webhook, amounts and wallet movement.",
            "La clé sélectionne l’environnement. Vérifiez d’abord un petit paiement réel valide avec son webhook, ses montants et son mouvement de portefeuille.",
          ],
        },
      },
    ],
  },
  {
    id: "changelog",
    title: ["What’s in v1", "Ce que contient v1"],
    summary: [
      `Documentation contract ${release.version}`,
      `Contrat documentaire ${release.version}`,
    ],
    icon: "history",
    tone: "blue",
    lessons: [
      {
        id: "release",
        title: ["Meet the published contract", "Découvrez le contrat publié"],
        summary: [
          "Mobile money, crypto, wallet reads, sandbox funding/conversions and signed terminal events.",
          "Mobile money, crypto, lecture des portefeuilles, fonds/conversions sandbox et événements finaux signés.",
        ],
        flow: [
          ["Collect + send", "Encaisser + envoyer"],
          ["Track + verify", "Suivre + vérifier"],
          ["Reconcile", "Rapprocher"],
        ],
        tips: [
          [
            "Every merchant HTTP attempt returns a new X-Request-Id. Payment references and webhook event IDs serve different purposes.",
            "Chaque tentative HTTP marchande retourne un nouveau X-Request-Id. Les références de paiement et identifiants webhook ont des rôles distincts.",
          ],
          [
            "The /v1 path is the API major version; the OpenAPI info.version identifies the documentation release.",
            "Le chemin /v1 est la version majeure de l’API ; info.version d’OpenAPI identifie la version documentaire.",
          ],
        ],
      },
    ],
  },
];
type GuideMenuLink = { kind: "guide"; id: BusinessApiTopic["id"] };
type GuideCatalogLink = {
  kind: "catalog";
  id: "payment-methods";
  title: GuideCopy;
};
type GuideGroup = {
  kind: "group";
  title: GuideCopy;
  tone: GuideTrack["tone"];
  children: GuideMenuLink[];
};
export type GuideCatalogGroup = GuideGroup & {
  id: "mobile-money" | "crypto";
  catalogKind: ApiPaymentKind;
};
export type GuideLessonGroup = GuideGroup & {
  id: "bills" | "recharges";
  track: GuideTrack;
  actions: (Pick<GuideLesson, "id" | "title" | "billCategory"> & {
    icon: "electricity" | "tv" | "airtime" | "data";
  })[];
  reference: GuideLesson[];
};
export type GuideMenuGroup = GuideCatalogGroup | GuideLessonGroup;

const recharges = guideTrack("recharges");
const rechargeActions: GuideLessonGroup["actions"] = [
  { ...guideLesson(recharges, "request"), icon: "airtime" },
  { ...guideLesson(recharges, "offers"), icon: "data" },
];

export const apiGuideMenuItems: (GuideMenuLink | GuideMenuGroup | GuideCatalogLink)[] = [
  { kind: "guide", id: "overview" },
  { kind: "guide", id: "quickstart" },
  {
    kind: "group",
    id: "mobile-money",
    title: ["Mobile money payments", "Paiements mobile money"],
    tone: "green",
    catalogKind: "MOBILE_MONEY",
    children: [
      { kind: "guide", id: "mobile-money-collection" },
      { kind: "guide", id: "mobile-money-payout" },
      { kind: "guide", id: "webhooks" },
    ],
  },
  {
    kind: "group",
    id: "crypto",
    title: ["Crypto payments", "Paiements cryptos"],
    tone: "blue",
    catalogKind: "CRYPTO",
    children: [
      { kind: "guide", id: "crypto-collection" },
      { kind: "guide", id: "crypto-payout" },
      { kind: "guide", id: "webhooks" },
    ],
  },
  {
    kind: "group",
    id: "bills",
    title: billPaymentsTrack.title,
    tone: billPaymentsTrack.tone,
    track: billPaymentsTrack,
    actions: billPaymentMainLinks.map((link) => ({
      id: link.id,
      title: link.title,
      billCategory: link.category,
      icon: link.id === "request" ? "electricity" : "tv",
    })),
    reference: billPaymentReferenceLessons,
    children: [
      { kind: "guide", id: "bill-payments" },
      { kind: "guide", id: "webhooks" },
    ],
  },
  {
    kind: "group",
    id: "recharges",
    title: recharges.title,
    tone: recharges.tone,
    track: recharges,
    actions: rechargeActions,
    reference: recharges.lessons.filter(
      (lesson) => !rechargeActions.some((action) => action.id === lesson.id),
    ),
    children: [
      { kind: "guide", id: "recharges" },
      { kind: "guide", id: "webhooks" },
    ],
  },
  {
    kind: "catalog",
    id: "payment-methods",
    title: ["Available payment methods", "Moyens de paiement disponibles"],
  },
  { kind: "guide", id: "go-live" },
];
export const apiGuideMenuTracks = [
  ...new Set(
    apiGuideMenuItems
      .flatMap((item) =>
        item.kind === "group" ? item.children : item.kind === "guide" ? [item] : [],
      )
      .map((item) => guideTrack(item.id)),
  ),
];
export function hasLessonMenu(id: string) {
  return apiGuideMenuItems.some((item) => "track" in item && item.track.id === id);
}
export function guideMenuGroupForTrack(id: string, preferred?: string | null) {
  const groups = apiGuideMenuItems.filter(
    (item): item is GuideMenuGroup =>
      item.kind === "group" && item.children.some((child) => child.id === id),
  );
  return (groups.find((group) => group.id === preferred) || groups[0])?.id;
}
export function availableGuideMenuTracks(billPaymentsApiReady: unknown = false) {
  return apiGuideMenuTracks.filter((track) => apiGuideAvailable(track.id, billPaymentsApiReady));
}
export function guideTrack(id: string) {
  return apiGuideTracks.find((track) => track.id === id) ?? apiGuideTracks[0];
}
export function guideLesson(track: GuideTrack, id?: string | null) {
  const lessonId = track.id === "bill-payments" && id === "tv-change" ? "television" : id;
  return track.lessons.find((lesson) => lesson.id === lessonId) ?? track.lessons[0];
}
export const guideMilestoneIds = apiGuideTracks.flatMap((track) =>
  track.lessons.map((lesson) => `${track.id}:${lesson.id}`),
);
export function parseGuideProgress(value: string | null): string[] {
  try {
    const parsed: unknown = JSON.parse(value || "[]");
    return Array.isArray(parsed)
      ? [
          ...new Set(
            parsed
              .map((id) => (id === "bill-payments:tv-change" ? "bill-payments:television" : id))
              .filter(
                (id): id is string => typeof id === "string" && guideMilestoneIds.includes(id),
              ),
          ),
        ]
      : [];
  } catch {
    return [];
  }
}
