import { resolveGuideSchema, type ApiSchema, type GuideSpec } from "./api-guide-contract";
import type { GuideExample } from "./api-guide-content";
import { billLookupResponseGroups } from "./api-guide-bill-lookup";
import {
  billAdditionalInfoFields,
  billFieldDefinitions,
  priceCapFields,
} from "./api-guide-bill-fields";

export type GuideFieldScope = "body" | "header" | "path" | "query" | "response";
export type GuideSchemaField = {
  name: string;
  path: string;
  depth: number;
  schema: ApiSchema;
  required: boolean;
  location: GuideFieldScope;
  component?: string;
  /** A value in this published example's open extension map, not a declared DTO property. */
  extension?: boolean;
};

function componentName(schema?: ApiSchema) {
  const reference = schema?.$ref || schema?.allOf?.find((part) => part.$ref)?.$ref;
  return reference?.startsWith("#/components/schemas/")
    ? reference.slice("#/components/schemas/".length)
    : undefined;
}

function catalogueTvExample(example: GuideExample) {
  return (
    example.paymentKind === "BALANCE" &&
    /^tv(?:Rwanda|DRC)(?:NoOption|WithOption)$/.test(example.exampleName || "")
  );
}

type SchemaStructure = string | { [key: string]: SchemaStructure } | SchemaStructure[];

/** Preserve scalar unions such as legacy number-or-string lookup amount hints. */
export function guideSchemaType(schema: ApiSchema, depth = 0): string {
  if (depth > 12) return "object";
  const alternatives = schema.oneOf || schema.anyOf;
  const types = schema.type
    ? [
        schema.type === "array" && schema.items
          ? `array<${guideSchemaType(schema.items, depth + 1)}>`
          : schema.type,
      ]
    : alternatives?.length
      ? alternatives.flatMap((part) => guideSchemaType(part, depth + 1).split(" | "))
      : ["object"];
  if (schema.nullable) types.push("null");
  return [...new Set(types)].join(" | ");
}

/** Complete schema shape; leaf values are type labels, never fabricated payment data. */
export function guideSchemaStructure(spec: GuideSpec, schema?: ApiSchema): SchemaStructure {
  function shape(
    value: ApiSchema | undefined,
    ancestors: Set<string>,
    depth: number,
  ): SchemaStructure {
    const resolved = resolveGuideSchema(spec, value);
    const component = componentName(value) || componentName(resolved);
    const type = guideSchemaType(resolved);
    if (depth > 12 || (component && ancestors.has(component))) return type;
    const next = new Set(ancestors);
    if (component) next.add(component);
    if (resolved.type === "array") return [shape(resolved.items, next, depth + 1)];
    if (resolved.properties)
      return Object.fromEntries(
        Object.entries(resolved.properties).map(([key, property]) => [
          key,
          shape(property, next, depth + 1),
        ]),
      );
    return type;
  }
  return shape(schema, new Set(), 0);
}

/** Enumerate the complete declared shape, including nullable objects and array items. */
export function guideSchemaFields(
  spec: GuideSpec,
  schema: ApiSchema | undefined,
  location: GuideFieldScope,
  prefix = "",
): GuideSchemaField[] {
  function walk(
    value: ApiSchema | undefined,
    path: string,
    depth: number,
    ancestors: Set<string>,
  ): GuideSchemaField[] {
    if (!value || depth > 12) return [];
    const root = resolveGuideSchema(spec, value);
    const component = componentName(value) || componentName(root);
    if (component && ancestors.has(component)) return [];
    const nextAncestors = new Set(ancestors);
    if (component) nextAncestors.add(component);
    if (root.type === "array") return walk(root.items, `${path}[]`, depth, nextAncestors);
    return Object.entries(root.properties || {}).flatMap(([name, property]) => {
      const fieldPath = path ? `${path}.${name}` : name;
      return [
        {
          name,
          path: fieldPath,
          depth,
          component,
          schema: resolveGuideSchema(spec, property),
          required: root.required?.includes(name) || false,
          location,
        },
        ...walk(property, fieldPath, depth + 1, nextAncestors),
      ];
    });
  }
  return walk(schema, prefix, 0, new Set());
}

/** Keep documentation on the current payment page and its published request payload. */
export function guidePageFields(
  fields: GuideSchemaField[],
  example: GuideExample,
  body?: unknown,
): GuideSchemaField[] {
  const bodyPaths = new Set(
    body === undefined ? [] : guideCodePaths(JSON.stringify(body, null, 2)).filter(Boolean),
  );
  const kind =
    example.paymentKind ||
    (example.exampleName === "mobileMoney"
      ? "MOBILE_MONEY"
      : example.exampleName === "crypto" || example.responseFocus === "cryptoDetails"
        ? "CRYPTO"
        : undefined);
  const request = body && typeof body === "object" ? (body as Record<string, unknown>) : undefined;
  const additionalInfo = request?.additionalInfo;
  const expanded = fields.flatMap((field): GuideSchemaField[] => {
    if (
      field.location !== "body" ||
      field.path !== "additionalInfo" ||
      !field.schema.additionalProperties ||
      example.incoming ||
      !example.path.includes("/bill-") ||
      !additionalInfo ||
      typeof additionalInfo !== "object" ||
      Array.isArray(additionalInfo)
    )
      return [field];
    return [
      field,
      ...Object.entries(additionalInfo).map(([name, value]) => ({
        name,
        path: `additionalInfo.${name}`,
        depth: field.depth + 1,
        schema: {
          type: Array.isArray(value) ? "array" : value === null ? "object" : typeof value,
          example: value,
          ...(value === null ? { nullable: true } : {}),
        },
        required: false,
        location: "body" as const,
        extension: true,
      })),
    ];
  });
  return expanded
    .filter((field) => {
      if (
        field.location === "body" &&
        !example.incoming &&
        !example.completeRequestFields &&
        body !== undefined &&
        !bodyPaths.has(field.path)
      )
        return false;
      if (kind === "MOBILE_MONEY" && /(?:^|\.)cryptoDetails\./.test(field.path)) return false;
      return true;
    })
    .map((field) => {
      if (field.location !== "body" || example.incoming || !kind) return field;
      const requiredForPage =
        (catalogueTvExample(example) &&
          ["additionalInfo", "additionalInfo.offerCode", "additionalInfo.optionCode"].includes(
            field.path,
          )) ||
        (kind === "BALANCE" &&
          (example.exampleName === "tvRenewal" || example.exampleName === "tvChange") &&
          ([
            "additionalInfo",
            "additionalInfo.operation",
            "additionalInfo.subscriptionNumber",
          ].includes(field.path) ||
            (example.exampleName === "tvChange" &&
              ["additionalInfo.offerCode", "additionalInfo.optionCode"].includes(field.path)))) ||
        field.path === "paymentMethodName" ||
        (field.path === "networkName" && kind === "CRYPTO") ||
        (field.path === "accountRef" &&
          (kind === "MOBILE_MONEY" || example.path.endsWith("/payouts")));
      return requiredForPage ? { ...field, required: true } : field;
    });
}

const missingContractDescriptions: Record<string, Record<string, string>> = {
  Balance: {
    environment:
      "The credential environment for this wallet: real funds in LIVE or virtual funds in SANDBOX.",
  },
  BusinessApiTransactionResource: {
    action: "Identifies a Business API collection, payout or bill payment.",
    service:
      "Identifies the Fondeka service that owns this payment; BUSINESS_API for this resource.",
  },
  BusinessApiWebhookEvent: {
    type: "Identifies the collection or payout and its terminal outcome. It must match data.action and data.status.",
  },
  PageMetadata: {
    number: "Zero-based index of the returned page; the first page is 0.",
    size: "Configured number of entries per page, not the number of entries actually returned.",
    totalElements: "Total number of matching entries across every page.",
    totalPages: "Total number of pages available for this result and page size.",
  },
  PagedModelEntry: {
    content: "The sandbox wallet entries in this page, ordered by newest sequence first.",
    page: "Pagination metadata for the returned entries: page index, page size and result totals.",
  },
};

// Localized explanations follow the published schema; constraints and enums remain schema-derived.
const descriptionsFr: Record<string, Record<string, string>> = {
  Balance: {
    balance:
      "Solde disponible dans cet environnement. Les Business d’un même compte partagent les portefeuilles.",
    currency: "Code de la devise fiat du portefeuille, par exemple USD ou CDF.",
    environment: "Environnement de la clé : fonds réels en LIVE, fonds virtuels en SANDBOX.",
  },
  BusinessApiTransactionRequest: {
    accountRef:
      "Téléphone international du payeur pour un encaissement mobile money, ou téléphone/adresse crypto du bénéficiaire pour un décaissement. Facultatif pour un encaissement crypto.",
    amount:
      "Montant fiat dans currency, jamais une quantité de jetons. EXCLUSIVE demande le net ; INCLUSIVE demande le brut. Deux décimales maximum.",
    currency:
      "Code de la devise fiat de règlement ou du portefeuille débité. La disponibilité dépend de la route configurée.",
    feeApplicationMode:
      "EXCLUSIVE ajoute les frais au net demandé ; INCLUSIVE déduit les frais du brut demandé. null utilise la politique de la route, EXCLUSIVE par défaut en sandbox.",
    networkId:
      "Ancien identifiant du réseau crypto. Préférez networkName. Si les deux sont fournis, ils doivent correspondre.",
    networkName:
      "Code stable du réseau crypto. Obligatoire pour la crypto sauf si networkId est fourni. Le réseau doit être compatible avec le moyen de paiement.",
    paymentMethodId:
      "Ancien identifiant du moyen de paiement. Préférez paymentMethodName. Si les deux sont fournis, ils doivent correspondre.",
    paymentMethodName:
      "Code stable du moyen de paiement. Fournissez ce champ ou paymentMethodId. Un code présent dans la liste n’assure pas sa disponibilité sur la route.",
  },
  BusinessApiTransactionResource: {
    action:
      "Indique si ce paiement de l’API Business est un encaissement, un décaissement ou une facture.",
    amount:
      "Montant fiat net après frais. Pour un encaissement terminé, c’est le crédit net réel du portefeuille ; avant confirmation, c’est le devis accepté.",
    cryptoDetails:
      "Instructions de l’encaissement crypto ou destination du décaissement. Ce champ est omis pour le mobile money ou tant que les instructions ne sont pas disponibles.",
    currency: "Devise fiat utilisée pour amount, grossAmount et fee.",
    environment: "Environnement déterminé par la clé API, et non par l’URL.",
    failureCode:
      "Code sûr décrivant un échec de paiement, lorsqu’il est disponible. Ce n’est pas un code d’erreur HTTP.",
    failureMessage:
      "Message d’échec affichable lorsqu’il est fourni. Sa présence n’est pas garantie pour chaque résultat.",
    grossAmount:
      "Montant fiat brut, frais inclus, débité pour un décaissement. Pour un encaissement terminé, c’est le brut réellement reçu.",
    fee: "Frais fiat totaux, toutes composantes incluses. grossAmount = amount + fee.",
    service: "Service Fondeka auquel appartient ce paiement : BUSINESS_API pour cette ressource.",
    status:
      "ACCEPTED : en file d’attente d’exécution. PROCESSING : exécution commencée ou résultat fournisseur/rapprochement indéterminé. COMPLETED : succès confirmé. FAILED : échec confirmé, y compris annulation ou expiration. Poursuivez le suivi de la même référence pour ACCEPTED et PROCESSING.",
  },
  BusinessApiWebhookEvent: {
    createdAt:
      "Date de création de l’instantané de l’événement, différente de l’horodatage d’une tentative de livraison.",
    data: "Instantané du paiement au moment de l’événement. Vérifiez l’environnement, fondekaReference, le statut, la devise et les montants. Utilisez le secret webhook de votre Business.",
    environment:
      "Doit correspondre à l’environnement attendu par votre intégration et à data.environment.",
    id: "Identifiant stable de l’événement, également fourni dans X-Fondeka-Event-Id. Dédupliquez cette valeur lors des nouvelles tentatives.",
    type: "Indique l’encaissement ou le décaissement et son résultat final. Doit correspondre à data.action et data.status.",
  },
  CryptoDetails: {
    address:
      "Adresse de paiement crypto pour un encaissement, ou adresse du bénéficiaire pour un décaissement, sur le réseau indiqué.",
    amountInCrypto:
      "Quantité exacte de jetons à payer ou envoyer. Cette valeur est distincte du montant fiat du paiement.",
    cryptoCurrency: "Devise ou jeton crypto, distinct de la devise fiat du paiement.",
    exchangeRate:
      "Taux du devis exprimé en unités exchangeRateCurrency par jeton. Les taux LIVE sont en USD par jeton ; les taux sandbox sont synthétiques.",
    exchangeRateCurrency:
      "Devise de exchangeRate : USD en LIVE, devise fiat du paiement en SANDBOX. Elle est distincte de la devise du portefeuille.",
    expiresAt: "Expiration éventuelle de la facture crypto. Ne payez pas une facture expirée.",
    invoiceUrl: "Lien éventuel vers la facture produite par le fournisseur externe.",
    network: "Code du réseau crypto à utiliser ; il doit correspondre à l’adresse de destination.",
  },
  Conversion: {
    createdAt: "Date de réalisation de la conversion. null pour un simple devis.",
    environment: "Toujours SANDBOX pour cette conversion de fonds virtuels.",
    feeAmount: "Frais dans la devise source, actuellement nuls en sandbox.",
    id: "Identifiant de la conversion réalisée. null tant qu’il s’agit d’un devis.",
    netSourceAmount: "Montant source après déduction des frais de conversion.",
    rate: "Nombre synthétique d’unités cibles par unité source. targetAmount reste la valeur de référence après arrondi.",
    sourceAmount: "Montant débité ou estimé dans la devise source.",
    sourceCurrency: "Devise du portefeuille débité.",
    sourceWallet: "Instantané du portefeuille source renvoyé par le backend.",
    status:
      "QUOTED ne réserve aucun fonds ; COMPLETED indique que les deux écritures ont été enregistrées atomiquement.",
    targetAmount: "Montant crédité dans la devise cible, arrondi à deux décimales.",
    targetCurrency: "Devise du portefeuille crédité.",
    targetWallet: "Instantané du portefeuille cible renvoyé par le backend.",
  },
  ConversionRequest: {
    amount: "Montant à convertir dans la devise source, avec deux décimales maximum.",
    sourceCurrency: "Devise fiat du portefeuille à débiter.",
    targetCurrency:
      "Devise fiat à créditer. Elle doit être différente de la source et disposer d’un taux de test configuré.",
  },
  Entry: {
    amount: "Montant signé de l’écriture : positif pour un crédit, négatif pour un débit.",
    balanceAfter: "Solde du portefeuille immédiatement après cette écriture.",
    businessId: "Business à l’origine de l’opération. Le portefeuille appartient au compte.",
    conversionId:
      "Identifiant commun reliant les écritures de débit et de crédit d’une conversion ; null pour les autres opérations.",
    createdAt: "Date de création de l’écriture.",
    currency: "Devise fiat de cette écriture.",
    environment: "Toujours SANDBOX pour ces écritures de fonds virtuels.",
    id: "Identifiant immuable de l’écriture dans le registre.",
    kind: "Motif du mouvement : financement, encaissement, décaissement, remboursement ou conversion.",
    paymentReference:
      "Référence du paiement sandbox lié. null pour les financements et les conversions.",
    sequence: "Numéro croissant qui détermine l’ordre des écritures.",
  },
  PageMetadata: {
    number: "Index de la page renvoyée, à partir de zéro. La première page est 0.",
    size: "Nombre d’écritures demandé par page, différent du nombre effectivement renvoyé.",
    totalElements: "Nombre total d’écritures correspondantes sur l’ensemble des pages.",
    totalPages: "Nombre total de pages disponibles pour ce résultat et cette taille de page.",
  },
  PagedModelEntry: {
    content: "Écritures sandbox de cette page, de la séquence la plus récente à la plus ancienne.",
    page: "Informations de pagination : index, taille et totaux du résultat.",
  },
  TopUp: {
    amount:
      "Montant de financement virtuel, avec deux décimales maximum. Aucun fonds réel n’est transféré.",
    currency: "Code de la devise fiat du portefeuille virtuel à financer.",
  },
  BusinessApiError: {
    access: "Résumé de l’accès actuel, lorsque le code BUSINESS_TOOLS_ACCESS_REQUIRED est renvoyé.",
    blacklistedReason: "Champ de compatibilité décrivant la restriction d’un compte.",
    code: "Alias de compatibilité réservé aux erreurs d’accès aux outils Business.",
    details:
      "Contexte structuré facultatif : chaînes, nombres, booléens, tableaux ou objets. Un pays mobile money non activé renvoie requestedCountryCode si connu, availableCountryCodes, availableCountries et contactSupport.",
    errorCode: "Code stable exploitable par votre programme pour identifier l’erreur de requête.",
    message:
      "Description lisible de l’erreur. Ne l’utilisez pas comme valeur de branchement dans votre code.",
    reason: "Champ de compatibilité décrivant la restriction d’un compte.",
    requestId: "Identifiant de support généré par le serveur, également présent dans X-Request-Id.",
    status: "Statut HTTP de la requête, également fourni dans statusCode.",
    statusCode: "Alias de compatibilité du statut HTTP fourni dans status.",
  },
};

const parameterDescriptionsFr: Record<string, string> = {
  "X-API-Key":
    "Clé secrète propre au Business, à conserver sur votre serveur. Elle détermine également l’environnement LIVE ou SANDBOX.",
  "Idempotency-Key":
    "Clé obligatoire par intention logique. Réutilisez-la avec un contenu identique pour les nouvelles tentatives ; un contenu différent provoque un conflit 409.",
  "X-Simulate-Error-Code":
    "Cet en-tête facultatif simule un refus de requête ou un résultat après acceptation en SANDBOX. Choisissez un code annoncé pour l’opération et le type de paiement ; resultingStatus indique FAILED ou PROCESSING. LIVE ignore cet en-tête.",
  "X-Fondeka-Event-Id":
    "Identifiant stable de l’événement, identique à id dans le corps. Utilisez-le pour dédupliquer les livraisons.",
  "X-Fondeka-Timestamp":
    "Horodatage Unix en secondes de la tentative de livraison actuelle. Vérifiez sa fraîcheur avant de traiter l’événement.",
  "X-Fondeka-Signature":
    "Signature HMAC créée avec le secret webhook de la clé, et non avec la clé API. Vérifiez-la sur les octets bruts exacts.",
  businessId: "Business ID associé à votre clé API. Une clé d’un autre Business est refusée.",
  reference:
    "Valeur fondekaReference renvoyée lors de l’envoi, dans le même Business et le même environnement. Le paramètre de l’URL reste nommé reference.",
  currency:
    "Code de devise fiat, normalisé en majuscules. Pour la liste des portefeuilles, omettez ce filtre pour tous les retourner.",
  page: "Index de page à partir de zéro ; la première page est 0.",
  size: "Nombre d’écritures par page, entre 1 et 100, avec 20 par défaut.",
  billProductCode:
    "Code produit retourné par le catalogue de factures, comme SOCODEE, VIRUNGA ou SNEL.",
  offerCode: "Code de l’offre retourné pour le produit choisi.",
  countryCode:
    "Code pays du marché. Sans ce filtre, le pays du propriétaire du compte est utilisé.",
  category:
    "Filtre de catégorie facultatif, insensible à la casse et représenté comme une chaîne ouverte.",
  displayCurrency:
    "Devise fiat demandée pour afficher les montants du catalogue ou de la recherche.",
  orderReference: "Filtre exact sur votre référence marchande de commande ou facture.",
};

const parameterDescriptionsEn: Record<string, string> = {
  billProductCode: "Product code returned by the bill catalog, such as SOCODEE, VIRUNGA or SNEL.",
  offerCode: "Offer code returned for the selected product.",
  countryCode: "Optional market country code. Defaults to the account owner's country.",
  category: "Optional case-insensitive category filter represented as an open string.",
  displayCurrency: "Requested fiat display currency for catalog or lookup prices.",
  orderReference: "Exact filter on your merchant order or invoice reference.",
};

const orderReferenceDefinition = [
  "Your own order or transaction reference. Use it to find this payment in your system. Fondeka returns it in payment responses and webhooks; it is separate from Idempotency-Key.",
  "Votre propre référence de commande ou de transaction. Elle vous permet de retrouver ce paiement dans votre système. Fondeka la renvoie dans les réponses et les webhooks ; elle est distincte de la clé Idempotency-Key.",
] as const;

type FieldNotes = Record<string, readonly [string, string]>;
const recharge: FieldNotes = {
  type: ["Choose AIRTIME or DATA_BUNDLE.", "Choisissez AIRTIME ou DATA_BUNDLE."],
  countryCode: ["Two-letter recipient country code.", "Code pays à deux lettres du bénéficiaire."],
  currency: ["Currency of the fiat wallet to debit.", "Devise du portefeuille à débiter."],
  phoneNumber: [
    "Mobile number in E.164 format, including +.",
    "Numéro mobile au format E.164 avec le signe +.",
  ],
  amount: [
    "Face amount in wallet currency for airtime only. Omit when selecting an offer.",
    "Montant nominal du crédit dans la devise du portefeuille. Omettez ce champ si vous sélectionnez une offre.",
  ],
  offerCode: [
    "Copy the exact catalog code for this recipient. Required for bundles. Omit amount when using a code.",
    "Copiez le code exact du catalogue pour ce numéro. Obligatoire pour les forfaits. Omettez amount si vous utilisez un code.",
  ],
  environment: ["Environment selected by the API key.", "Environnement déterminé par la clé API."],
  orderReference: orderReferenceDefinition,
  ...priceCapFields,
};
const rechargePrice: FieldNotes = {
  amount: ["Wallet principal after discount, before fees.", "Montant après remise et avant frais."],
  currency: recharge.currency,
  fee: ["Fee charged in the wallet currency.", "Frais prélevés dans la devise du portefeuille."],
  grossAmount: ["Total debit including fees.", "Débit total, frais inclus."],
};

const invoiceFields: FieldNotes = {
  invoices: ["Invoices returned for the customer.", "Factures retournées pour le client."],
  amount: ["Amount in the stated currency.", "Montant dans la devise indiquée."],
  currency: ["Currency of this amount.", "Devise de ce montant."],
  balance: ["Outstanding invoice balance.", "Solde de facture à payer."],
  convertedBalance: [
    "Balance expressed in the payment currency.",
    "Solde dans la devise de paiement.",
  ],
  rate: ["Exchange rate used for this balance.", "Taux de change appliqué à ce solde."],
  date: ["Invoice issue date.", "Date d’émission de la facture."],
  invoiceId: [
    "Opaque identifier for invoice selection.",
    "Identifiant opaque de la facture à sélectionner.",
  ],
  invoiceNumber: [
    "Invoice number printed for the customer.",
    "Numéro de facture affiché pour le client.",
  ],
  paidAmount: ["Amount already paid.", "Montant déjà payé."],
  payable: ["Whether payment is currently possible.", "Indique si le paiement est possible."],
  paymentBalance: ["Amount due in payment currency.", "Solde dû dans la devise de paiement."],
  paymentCurrency: ["Accepted payment currency.", "Devise de paiement acceptée."],
  status: ["Current invoice status.", "Statut actuel de la facture."],
  unavailableReason: ["Why payment is unavailable.", "Motif d’indisponibilité du paiement."],
  outstandingBalances: ["Outstanding balances by currency.", "Soldes impayés par devise."],
  estimatedProcessingTime: ["Estimated processing window.", "Délai de traitement estimé."],
  invoicePaymentCurrency: ["Currency used to pay invoices.", "Devise de règlement des factures."],
  invoiceSelectionAllowed: [
    "Whether a specific invoice can be chosen.",
    "Indique si une facture peut être choisie.",
  ],
  invoiceSelectionOrder: ["Order used to allocate payments.", "Ordre d’affectation des paiements."],
  partialPaymentAllowed: [
    "Whether partial payment is accepted.",
    "Indique si le paiement partiel est accepté.",
  ],
  province: ["Province associated with this bill.", "Province associée à la facture."],
  provinceId: [
    "Province identifier returned by the catalog.",
    "Identifiant de province du catalogue.",
  ],
  provinceName: ["Name of the selected province.", "Nom de la province sélectionnée."],
  invoicePayments: ["Confirmed allocations by invoice.", "Affectations confirmées par facture."],
  agency: ["Agency serving the account.", "Agence du titulaire du compte."],
  customerName: [
    "Customer name as recorded by the biller.",
    "Nom du client enregistré chez le fournisseur.",
  ],
  customerReference: ["Biller’s customer reference.", "Référence client du fournisseur."],
  paidAt: ["Payment timestamp.", "Date du règlement."],
  paidInvoices: ["Invoices covered by the payment.", "Factures couvertes par le règlement."],
  phoneNumber: ["Phone number on the receipt.", "Téléphone figurant sur le reçu."],
  providerReference: ["Biller’s receipt reference.", "Référence de reçu du fournisseur."],
  remainingDebt: ["Outstanding debt after payment.", "Dette restante après paiement."],
  remainingDebtCurrency: ["Currency of the remaining debt.", "Devise du solde restant."],
  simulated: ["Whether the receipt is simulated.", "Indique si le reçu est simulé."],
  unpaidInvoiceCount: ["Number of invoices still unpaid.", "Nombre de factures impayées."],
  balanceBeforePayment: ["Balance before this payment.", "Solde avant le règlement."],
  invoiceAmount: ["Original invoice amount.", "Montant initial de la facture."],
  invoiceCurrency: ["Currency of the invoice.", "Devise de la facture."],
  invoiceDate: ["Date of the invoice.", "Date de la facture."],
  previouslyPaidAmount: [
    "Prior payments for this invoice.",
    "Paiements antérieurs de cette facture.",
  ],
};

const fieldDefinitions: Record<string, Record<string, readonly [string, string]>> = {
  InvoicePaymentReceipt: invoiceFields,
  InvoicePaymentAllocation: invoiceFields,
  ProvinceResource: { id: invoiceFields.provinceId, name: invoiceFields.provinceName },
  EstimatedProcessingTimeResource: {
    calculatedAt: ["Time of the estimate.", "Date du calcul de l’estimation."],
    display: ["Localized delivery estimate.", "Délai de livraison traduit."],
    expectedBy: ["Latest estimated delivery time.", "Fin de la plage de livraison estimée."],
    expectedFrom: ["Earliest estimated delivery time.", "Début de la plage de livraison estimée."],
    maxSeconds: ["Maximum estimated wait in seconds.", "Délai maximal estimé en secondes."],
    minSeconds: ["Minimum estimated wait in seconds.", "Délai minimal estimé en secondes."],
    nextOpeningAt: ["Next opening time.", "Prochaine heure d’ouverture."],
    notes: ["Additional delivery information.", "Précisions sur la livraison."],
    timeZone: ["Time zone used for the calculation.", "Fuseau horaire utilisé pour le calcul."],
    timeZoneLabel: ["Local time zone label.", "Nom du fuseau horaire local."],
    withinWorkingHours: [
      "Whether the service is currently open.",
      "Indique si le service est ouvert.",
    ],
  },
  RechargeLookup: recharge,
  RechargeRequest: recharge,
  RechargeCatalog: {
    ...recharge,
    offers: [
      "Available offers with prices for this recipient.",
      "Offres et tarifs disponibles pour ce numéro.",
    ],
    status: [
      "For REQUIRES_OPERATOR_SELECTION confirm the operator. Stop on NOT_AVAILABLE.",
      "Si le statut est REQUIRES_OPERATOR_SELECTION, confirmez l’opérateur. Arrêtez en cas de NOT_AVAILABLE.",
    ],
  },
  RechargeOffer: {
    ...rechargePrice,
    offerCode: recharge.offerCode,
    operator: ["Recipient’s mobile operator.", "Opérateur mobile du bénéficiaire."],
    name: ["Display name of the offer.", "Nom commercial de l’offre."],
    terms: [
      "Operator conditions and usage restrictions.",
      "Conditions et restrictions d’utilisation de l’opérateur.",
    ],
    dataAmount: [
      "Data allowance, expressed in dataUnit.",
      "Volume de données exprimé en dataUnit.",
    ],
    dataUnit: ["Unit of the data allowance.", "Unité du volume de données."],
    unlimitedData: [
      "Whether the offer includes unlimited data.",
      "Indique si les données sont illimitées.",
    ],
    validityDays: [
      "Number of days the offer remains valid.",
      "Durée de validité de l’offre en jours.",
    ],
    voiceMinutes: ["Included calling minutes.", "Minutes d’appel incluses."],
    smsCount: ["Included text messages.", "Nombre de SMS inclus."],
    destinationAmount: [
      "Expected value for the recipient in destinationCurrency.",
      "Valeur prévue pour le bénéficiaire en destinationCurrency.",
    ],
    destinationCurrency: [
      "Currency of the expected recipient value.",
      "Devise de la valeur prévue pour le bénéficiaire.",
    ],
    faceAmount: ["Full price before discounts and fees.", "Tarif avant remise et frais."],
    discount: [
      "Reduction in wallet currency that leaves the service unchanged.",
      "Remise dans la devise du portefeuille sans réduction du service fourni.",
    ],
  },
  RechargePayment: {
    ...recharge,
    ...rechargePrice,
    fondekaReference: [
      "Preserve this reference to check GET /recharges/{reference}.",
      "Conservez cette référence pour consulter GET /recharges/{reference}.",
    ],
    service: ["Service identifier BUSINESS_API.", "Identifiant du service BUSINESS_API."],
    action: ["Recharge action BUSINESS_API_RECHARGE.", "Action de recharge BUSINESS_API_RECHARGE."],
    offer: [
      "Offer and price recorded at acceptance.",
      "Offre et prix enregistrés à l’acceptation.",
    ],
    status: [
      "Only COMPLETED confirms delivery. Keep tracking ACCEPTED and PROCESSING.",
      "Seul COMPLETED confirme la livraison. Continuez le suivi pour ACCEPTED et PROCESSING.",
    ],
    refunded: [
      "True once the wallet debit has been refunded.",
      "Vrai lorsque le portefeuille a été remboursé.",
    ],
    failureCode: ["Stable code for a failed purchase.", "Code stable en cas d’échec de l’achat."],
    failureMessage: ["Explanation of the purchase failure.", "Explication de l’échec de l’achat."],
  },
  PagedModelRechargePayment: {
    content: [
      "Purchases in this page, newest first.",
      "Achats de cette page, du plus récent au plus ancien.",
    ],
    page: ["Page position, size and totals.", "Position de la page, taille et totaux."],
  },
  RechargeWebhookEvent: {
    id: [
      "Stable event ID for deduplication.",
      "Identifiant stable pour dédupliquer les événements.",
    ],
    environment: recharge.environment,
    createdAt: ["Event creation time in UTC.", "Date de création de l’événement en UTC."],
    type: [
      "Signed recharge completion or failure event.",
      "Événement signé de réussite ou d’échec de la recharge.",
    ],
    data: [
      "Final purchase with offer, status and refund information.",
      "Achat final avec offre, statut et informations de remboursement.",
    ],
  },
  ...billFieldDefinitions,
  BusinessApiTransactionRequest: {
    ...priceCapFields,
    orderReference: orderReferenceDefinition,
  },
  BusinessApiTransactionResource: {
    orderReference: orderReferenceDefinition,
    fondekaReference: [
      "Fondeka’s reference for this transaction. Use it to check the transaction’s status with Fondeka at /transactions/{reference}. Preserve it exactly and use the same Business and environment.",
      "La référence attribuée par Fondeka à cette transaction. Utilisez-la pour consulter son statut auprès de Fondeka via /transactions/{reference}. Conservez sa valeur exacte et utilisez le même Business et le même environnement.",
    ],
  },
  BusinessApiErrorCatalogResource: {
    environment: [
      "The Business API environment described by this catalog.",
      "L’environnement API Business décrit par ce catalogue.",
    ],
    simulationHeader: [
      "The exact header name used to select an advertised sandbox error.",
      "Le nom exact de l’en-tête permettant de sélectionner une erreur sandbox annoncée.",
    ],
    simulationEnabled: [
      "Whether sandbox error simulation is enabled. LIVE never enables simulation.",
      "Indique si la simulation d’erreurs sandbox est activée. LIVE ne l’active jamais.",
    ],
    endpoints: [
      "Endpoint-specific availability, immediate request errors and deferred processing failures.",
      "Disponibilité, erreurs de requête immédiates et échecs de traitement différés par endpoint.",
    ],
  },
  Endpoint: {
    operationId: [
      "Stable operation identifier used to select this endpoint’s error definitions.",
      "Identifiant stable de l’opération permettant de sélectionner ses définitions d’erreur.",
    ],
    method: [
      "HTTP method of the documented merchant endpoint.",
      "Méthode HTTP de l’endpoint marchand documenté.",
    ],
    path: [
      "Merchant endpoint path template, including its Business and resource placeholders.",
      "Modèle de chemin marchand, avec ses paramètres Business et ressource.",
    ],
    available: [
      "Whether this endpoint is available in the catalog’s environment.",
      "Indique si cet endpoint est disponible dans l’environnement du catalogue.",
    ],
    additionalRequestErrorsPossible: [
      "LIVE policies or provider routing may produce additional request errors. Retain generic handling.",
      "Les règles LIVE ou le routage fournisseur peuvent produire d’autres erreurs. Conservez une gestion générique.",
    ],
    requestErrors: [
      "Immediate HTTP rejections identified by errorCode, with HTTP status and testing instructions.",
      "Refus HTTP immédiats identifiés par errorCode, avec statut HTTP et indications de test.",
    ],
    processingErrors: [
      "Failures after accepting a collection or payout. Polling and webhooks use the code as failureCode.",
      "Échecs après acceptation d’un encaissement ou décaissement. La consultation et les webhooks utilisent le code comme failureCode.",
    ],
  },
  RequestError: {
    httpStatus: [
      "Numeric HTTP status returned when this request is rejected; not a payment status.",
      "Statut HTTP numérique renvoyé lors du refus de la requête ; ce n’est pas un état de paiement.",
    ],
    errorCode: [
      "Stable business code in the immediate HTTP error envelope.",
      "Code métier stable de l’enveloppe d’erreur HTTP immédiate.",
    ],
    description: [
      "Backend explanation of this request rejection.",
      "Explication du backend concernant ce refus de requête.",
    ],
    howToTest: [
      "Backend instructions for exercising this error without assuming it can be simulated.",
      "Indications du backend pour tester cette erreur, sans présumer qu’elle peut être simulée.",
    ],
    simulatable: [
      "Whether this entry can be selected for simulation when the catalog also enables it.",
      "Indique si cette entrée peut être simulée lorsque le catalogue l’autorise également.",
    ],
    simulationValue: [
      "Exact value to send in simulationHeader for this error; omit the header for normal success.",
      "Valeur exacte à envoyer dans simulationHeader pour cette erreur ; omettez l’en-tête pour un succès normal.",
    ],
  },
  ProcessingError: {
    errorCode: [
      "Code exposed as failureCode in a failed payment and its terminal webhook.",
      "Code exposé comme failureCode dans le paiement échoué et son webhook final.",
    ],
    description: [
      "Backend explanation of the simulated failure after acceptance.",
      "Explication du backend concernant l’échec simulé après acceptation.",
    ],
    resultingStatus: [
      "Terminal payment status produced by this processing fixture, separate from HTTP status.",
      "État final du paiement produit par ce test de traitement, distinct du statut HTTP.",
    ],
    paymentMethodTypes: [
      "Payment-method types supported by this processing failure; do not offer it for other types.",
      "Types de moyens de paiement compatibles avec cet échec ; ne le proposez pas pour d’autres types.",
    ],
    simulatable: [
      "Whether this processing error may be simulated when simulationEnabled is true.",
      "Indique si cette erreur de traitement peut être simulée lorsque simulationEnabled vaut true.",
    ],
    simulationValue: [
      "Exact processing code to send in simulationHeader and retain with the original accepted intent.",
      "Code de traitement exact à envoyer dans simulationHeader et à conserver avec l’intention acceptée d’origine.",
    ],
  },
};

export function guideFieldDescription(
  field: GuideSchemaField,
  language: string,
  example?: GuideExample,
): { text: string; language: "en" | "fr" } {
  if (field.location === "response") {
    const group = billLookupResponseGroups.find((group) =>
      field.component === "Subscription"
        ? group.path === "additionalInfo.subscriptions[]"
        : group.fields.some((item) => `${group.path}.${item.name}` === field.path),
    );
    const definition = group?.fields.find((item) =>
      field.component === "Subscription"
        ? item.name === field.name
        : `${group.path}.${item.name}` === field.path,
    );
    if (definition)
      return {
        text: definition.description[language === "fr" ? 1 : 0],
        language: language === "fr" ? "fr" : "en",
      };
  }
  if (field.extension) {
    const definition = billAdditionalInfoFields[field.name];
    return {
      text: definition
        ? definition[language === "fr" ? 1 : 0]
        : language === "fr"
          ? "Champ fournisseur dans additionalInfo de cet exemple. Le fournisseur choisi doit le prendre en charge. Les valeurs scalaires sont préservées ; objets et tableaux sont encodés en JSON stable."
          : "Biller input in this example's additionalInfo. The selected provider must support it. Scalar values are preserved; objects and arrays are encoded as stable JSON.",
      language: language === "fr" ? "fr" : "en",
    };
  }
  const inlineResponse: Record<string, readonly [string, string]> = {
    fundsChanged: [
      "Always false for TV reactivation: no new purchase or wallet debit. The command acknowledgement does not change the original bill status.",
      "Toujours false pour la réactivation TV : aucun nouvel achat ni débit. L’acquittement de commande ne change pas l’état de la facture d’origine.",
    ],
    details: [
      "Available delivery fields for this receipt, with current payment status. tokens, valueReceived or newSubscription depend on the product and can arrive later. Nested TV data excludes internal costs and configuration.",
      "Champs de livraison disponibles avec l’état actuel. tokens, valueReceived ou newSubscription dépendent du produit et peuvent arriver plus tard. Les données TV imbriquées excluent coûts et configuration internes.",
    ],
  };
  if (
    !field.component &&
    field.location === "response" &&
    example?.path.includes("/bill-payments/")
  ) {
    const definition = inlineResponse[field.name] || billFieldDefinitions.BillPayment[field.name];
    if (definition)
      return {
        text: definition[language === "fr" ? 1 : 0],
        language: language === "fr" ? "fr" : "en",
      };
  }
  if (example?.paymentKind === "BALANCE" && example.exampleName === "standard") {
    const electricityFields: Record<string, readonly [string, string]> = {
      accountNumber: [
        "Electricity meter number, sent as a string. For SNEL city products, use 11–13 digits and preserve leading zeros. Lookup checks format only; confirm the city and meter with the customer before paying.",
        "Numéro du compteur électrique, envoyé sous forme de texte. Pour les produits SNEL par ville, utilisez 11 à 13 chiffres et conservez les zéros initiaux. La recherche vérifie uniquement le format ; confirmez la ville et le compteur avec le client avant de payer.",
      ],
      additionalInfo: [
        "Optional fields required by the selected electricity provider. Omit this object when no extra information is needed. SNEL city products need no additionalInfo or network field: billProductCode fixes the city. Extra fields cannot override the payment amount, currency, meter number or price limits.",
        "Champs facultatifs demandés par le fournisseur d’électricité choisi. Omettez cet objet si aucune information supplémentaire n’est nécessaire. Les produits SNEL par ville ne demandent ni additionalInfo ni champ réseau : billProductCode fixe la ville. Les champs supplémentaires ne peuvent pas remplacer le montant, la devise, le numéro de compteur ou les limites de prix.",
      ],
    };
    const definition = electricityFields[field.name];
    if (definition)
      return {
        text: definition[language === "fr" ? 1 : 0],
        language: language === "fr" ? "fr" : "en",
      };
  }
  if (example && catalogueTvExample(example)) {
    const televisionFields: Record<string, readonly [string, string]> = {
      accountNumber: [
        "The customer's original number, preserved as a string with leading zeros. Canal+ Rwanda accepts a short subscriber number or a 14-digit equipment number; DRC requires a 14-digit equipment number. Do not replace it with an identifier resolved by lookup.",
        "Numéro d’origine du client, conservé sous forme de texte avec ses zéros initiaux. Canal+ Rwanda accepte un numéro d’abonné court ou un numéro d’équipement à 14 chiffres ; la RDC exige un numéro d’équipement à 14 chiffres. Ne le remplacez pas par un identifiant résolu lors de la recherche.",
      ],
      billProductCode: [
        "Use CANAL_PLUS_RWANDA or CANAL_PLUS_DRC from the available product catalog for the customer's market.",
        "Utilisez CANAL_PLUS_RWANDA ou CANAL_PLUS_DRC retourné par le catalogue disponible pour le marché du client.",
      ],
      amount: [
        "Selected package price plus option price in the wallet currency, excluding fees. Acceptance validates current pricing and optional price caps before debit; no separate quote is required.",
        "Prix du forfait choisi plus celui de l’option dans la devise du portefeuille, hors frais. L’acceptation vérifie le prix actuel et les limites facultatives avant débit ; aucun devis séparé n’est requis.",
      ],
      additionalInfo: [
        "Send the selected catalogue offerCode and optionCode. Use the zero-priced no-extra-option entry if no add-on is wanted. No operation, subscriptionNumber, provider IDs or credentials are required.",
        "Envoyez les offerCode et optionCode choisis dans le catalogue. Utilisez l’entrée sans option supplémentaire à prix nul si aucun supplément n’est souhaité. Aucun operation, subscriptionNumber, identifiant ou secret fournisseur n’est requis.",
      ],
    };
    const definition = televisionFields[field.name];
    if (definition)
      return {
        text: definition[language === "fr" ? 1 : 0],
        language: language === "fr" ? "fr" : "en",
      };
  }
  const definition = field.component
    ? fieldDefinitions[field.component]?.[field.name]
    : /(^|\.)(additionalInfo\.|receipt\.invoicePayments$)/.test(field.path)
      ? invoiceFields[field.name]
      : undefined;
  if (definition)
    return {
      text: definition[language === "fr" ? 1 : 0],
      language: language === "fr" ? "fr" : "en",
    };
  if (example?.incoming && field.path === "data.status")
    return {
      text:
        language === "fr"
          ? "État final du paiement : COMPLETED pour un succès ou FAILED pour un échec. Il correspond au type de l’événement. ACCEPTED et PROCESSING n’émettent pas d’événement final."
          : "The payment’s terminal status: COMPLETED for success or FAILED for failure, matching the event type. ACCEPTED and PROCESSING do not emit terminal events.",
      language: language === "fr" ? "fr" : "en",
    };
  if (field.location === "header" && field.name === "X-Simulate-Error-Code")
    return {
      text:
        language === "fr"
          ? parameterDescriptionsFr["X-Simulate-Error-Code"]
          : "Use this optional header to simulate a request rejection or an outcome after acceptance in SANDBOX. Choose a code advertised for the operation and payment type; resultingStatus identifies FAILED or PROCESSING. LIVE ignores this header.",
      language: language === "fr" ? "fr" : "en",
    };
  if (example?.paymentKind === "MOBILE_MONEY" && field.name === "cryptoDetails")
    return {
      text:
        language === "fr"
          ? "Ce champ est omis pour les paiements mobile money."
          : "This field is omitted for mobile-money payments.",
      language: language === "fr" ? "fr" : "en",
    };
  if (
    field.location === "body" &&
    field.name === "paymentMethodName" &&
    (example?.paymentKind === "MOBILE_MONEY" || example?.exampleName === "mobileMoney")
  )
    return {
      text: example?.path.endsWith("/quote")
        ? language === "fr"
          ? "Code stable du moyen de paiement. En LIVE et SANDBOX, un devis peut échouer avec CROSS_BORDER_TRANSACTION_DISABLED ou TRANSACTION_COUNTRY_REQUIRED. La liste des pays activés est contrôlée à la création et un devis réussi n’autorise pas le paiement."
          : "Stable payment-method code. In LIVE and SANDBOX, quotes may fail with CROSS_BORDER_TRANSACTION_DISABLED or TRANSACTION_COUNTRY_REQUIRED. The enabled-country list applies at creation and a successful quote does not grant payment access."
        : language === "fr"
          ? "Code stable du moyen de paiement. Son pays doit être activé pour votre compte, en LIVE comme en SANDBOX : RD Congo (CD) par défaut. Sinon, la création renvoie 403 MOBILE_MONEY_COUNTRY_NOT_ENABLED avec les pays disponibles ; contactez l’assistance Fondeka pour demander un autre marché. Si les transactions transfrontalières sont désactivées, le pays doit aussi correspondre au pays enregistré du compte, sinon 403 CROSS_BORDER_TRANSACTION_DISABLED est renvoyé, ou TRANSACTION_COUNTRY_REQUIRED si les informations de pays manquent. La politique transfrontalière s’applique aussi aux devis."
          : "Stable payment-method code. Its country must be enabled for your account in LIVE and SANDBOX: DR Congo (CD) by default. Otherwise creation returns 403 MOBILE_MONEY_COUNTRY_NOT_ENABLED with available countries; contact Fondeka support to request another market. If cross-border transactions are disabled, the country must also match your account’s registered country, otherwise creation returns 403 CROSS_BORDER_TRANSACTION_DISABLED, or TRANSACTION_COUNTRY_REQUIRED if country information is missing. Cross-border restrictions also apply to quotes.",
      language: language === "fr" ? "fr" : "en",
    };
  if (example && field.location === "body" && field.name === "accountRef") {
    const hint = example.fields.find((item) => item.key === "accountRef" && !item.in);
    if (hint)
      return {
        text: hint.note[language === "fr" ? 1 : 0],
        language: language === "fr" ? "fr" : "en",
      };
    if (example.exampleName === "crypto" && example.path.endsWith("/collections"))
      return {
        text:
          language === "fr"
            ? "Ce champ n’est pas requis pour un encaissement crypto. Fondeka renvoie l’adresse de paiement dans cryptoDetails.address lorsque les instructions de facture sont prêtes."
            : "Not required for a crypto collection. Fondeka returns the payment address in cryptoDetails.address when the invoice instructions are ready.",
        language: language === "fr" ? "fr" : "en",
      };
  }
  const translated = field.component
    ? descriptionsFr[field.component]?.[field.name]
    : parameterDescriptionsFr[field.name];
  if (language === "fr" && translated) return { text: translated, language: "fr" };
  return {
    text:
      field.schema.description ||
      (field.component && missingContractDescriptions[field.component]?.[field.name]) ||
      (!field.component && parameterDescriptionsEn[field.name]) ||
      "",
    language: "en",
  };
}

/** Paths for pretty-printed JSON lines, so nested selections highlight the right property. */
export function guideCodePaths(code: string): string[] {
  try {
    const value = JSON.parse(code);
    if (JSON.stringify(value, null, 2) !== code) return [];
    const paths: string[] = [];
    function visit(current: unknown, path: string, line: number) {
      if (!current || typeof current !== "object") return;
      let cursor = line + 1;
      const entries = Array.isArray(current)
        ? current.map((item) => ["[]", item] as const)
        : Object.entries(current);
      for (const [key, child] of entries) {
        const childPath = key === "[]" ? `${path}[]` : path ? `${path}.${key}` : key;
        paths[cursor] = childPath;
        visit(child, childPath, cursor);
        cursor += JSON.stringify(child, null, 2).split("\n").length;
      }
    }
    visit(value, "", 0);
    return paths;
  } catch {
    return [];
  }
}
