import type { GuideExample, GuideLesson, GuideTrack } from "./api-guide-content";

const base = "/business-api/v1/businesses/{businessId}";
const product = `${base}/bill-products/{billProductCode}`;
const flow = [
  ["Your server", "Votre serveur"],
  ["Fondeka", "Fondeka"],
  ["Response", "Réponse"],
] as const;
const example = (method: "GET" | "POST", path: string, exampleName?: string): GuideExample => ({
  method,
  path,
  exampleName,
  completeRequestFields: method === "POST",
  fields: [],
});
const purchase = (
  name:
    | "standard"
    | "invoice"
    | "tvRwandaNoOption"
    | "tvRwandaWithOption"
    | "tvDRCNoOption"
    | "tvDRCWithOption"
    | "tvRenewal"
    | "tvChange" = "standard",
): GuideExample => ({
  ...example("POST", `${base}/bill-payments`, name),
  paymentAction: "BUSINESS_API_BILL_PAYMENT",
  paymentKind: "BALANCE",
  completeRequestFields: true,
  fields: [
    {
      key: name === "standard" ? "billProductCode" : "additionalInfo",
      note: [
        "Use the same payment envelope for every supported bill. Extra biller inputs belong inside additionalInfo; no category-specific endpoint is needed.",
        "Utilisez la même enveloppe pour chaque facture prise en charge. Les champs fournisseur supplémentaires vont dans additionalInfo ; aucun endpoint propre à la catégorie n’est nécessaire.",
      ],
    },
    {
      key: "Idempotency-Key",
      in: "header",
      note: [
        "One distinct key per logical payment. Retain the original normalized intent, price caps and sandbox scenario after a timeout. Keys share the Business/environment namespace with collections and payouts.",
        "Une clé distincte par paiement logique. Conservez l’intention normalisée, les limites de prix et le scénario sandbox après un délai dépassé. Les clés partagent le périmètre Business/environnement des encaissements et décaissements.",
      ],
    },
  ],
});
function lesson(
  id: string,
  title: GuideLesson["title"],
  summary: GuideLesson["summary"],
  endpoint: GuideExample,
  tips?: GuideLesson["tips"],
  billCategory?: string,
): GuideLesson {
  return { id, title, summary, flow, example: endpoint, tips, billCategory };
}

const canalCatalogueTips: NonNullable<GuideLesson["tips"]> = [
  [
    "Choose the catalogue’s zero-priced no-extra-option entry when no add-on is wanted. offerCode and optionCode are required selections; keep their returned values exactly. Sandbox examples use SANDBOX_NO_OPTION, which must be replaced with a real catalogue code for LIVE.",
    "Choisissez l’entrée du catalogue sans option supplémentaire à prix nul si aucun supplément n’est souhaité. offerCode et optionCode sont des choix obligatoires ; conservez exactement les valeurs retournées. Les exemples sandbox utilisent SANDBOX_NO_OPTION, à remplacer par un véritable code du catalogue en LIVE.",
  ],
  [
    "Send the selected package plus option price in the wallet currency, excluding fees. Payment acceptance recalculates pricing and checks your optional caps before debit. Missing or inactive selections, an option from another offer, stale prices and conflicting account details are rejected before debit. No separate quote or manual confirmation step is required.",
    "Envoyez le prix du forfait plus celui de l’option dans la devise du portefeuille, hors frais. L’acceptation recalcule le prix et vérifie vos limites facultatives avant débit. Les choix manquants ou inactifs, une option d’une autre offre, un prix périmé ou des données de compte contradictoires sont refusés avant débit. Aucun devis séparé ni confirmation manuelle n’est requis.",
  ],
  [
    "This purchase renews an existing account or selects its next renewal package. It does not create an account or immediately replace an active period. No operation, subscriptionNumber, provider IDs or credentials belong in this selection request. REACTIVATE is unavailable for this flow.",
    "Cet achat renouvelle un compte existant ou choisit son forfait pour le prochain renouvellement. Il ne crée pas de compte et ne remplace pas immédiatement une période active. Aucun operation, subscriptionNumber, identifiant ou secret fournisseur n’est requis dans cette sélection. REACTIVATE est indisponible pour ce parcours.",
  ],
  [
    "HTTP 202 is pending. Keep the same payload and idempotency key on retries; purchases awaiting review remain PROCESSING without a completed webhook. Never submit a replacement while the original is pending. On completion, receipt.providerReference contains the confirmation reference and receipt.newSubscription includes the selected codes, available names and expiresAt. Inspect refunded on final failure.",
    "HTTP 202 signifie en attente. Conservez le même contenu et la même clé d’idempotence lors des relances ; un achat en cours de vérification reste PROCESSING sans webhook de succès. Ne créez jamais de remplacement pendant l’attente. À la fin, receipt.providerReference contient la référence de confirmation et receipt.newSubscription les codes choisis, les noms disponibles et expiresAt. Vérifiez refunded en cas d’échec final.",
  ],
  [
    "SANDBOX provides SANDBOX_OFFER, paid SANDBOX_OPTION and zero-priced SANDBOX_NO_OPTION. Lookup invents no subscription number. Completed TV receipts contain the chosen codes and a synthetic expiry 30 days after acceptance, with no electricity token or real provider reference. These fixtures do not establish LIVE eligibility, dates or prices.",
    "SANDBOX propose SANDBOX_OFFER, SANDBOX_OPTION payante et SANDBOX_NO_OPTION à prix nul. La recherche n’invente aucun numéro d’abonnement. Les reçus TV terminés contiennent les codes choisis et une expiration fictive 30 jours après l’acceptation, sans jeton d’électricité ni référence fournisseur réelle. Ces valeurs ne confirment ni l’éligibilité, ni les dates, ni les prix LIVE.",
  ],
];

const payTvExamples: NonNullable<GuideLesson["exampleVariants"]> = [
  ...(
    [
      ["tvRwandaNoOption", ["Canal+ Rwanda · no add-on", "Canal+ Rwanda · sans supplément"]],
      ["tvRwandaWithOption", ["Canal+ Rwanda · with add-on", "Canal+ Rwanda · avec supplément"]],
      ["tvDRCNoOption", ["Canal+ DRC · no add-on", "Canal+ RDC · sans supplément"]],
      ["tvDRCWithOption", ["Canal+ DRC · with add-on", "Canal+ RDC · avec supplément"]],
    ] as const
  ).map(([name, title]) => ({
    title,
    summary: [
      "Look up the account, read offers, read the selected offer’s options, then submit offerCode and optionCode. Use the original account number and the selected package plus option price, excluding fees. No operation, subscriptionNumber or separate quote is needed.",
      "Recherchez le compte, consultez les offres, puis les options de l’offre choisie, et envoyez offerCode et optionCode. Conservez le numéro de compte d’origine et utilisez le prix du forfait plus celui de l’option, hors frais. Aucun operation, subscriptionNumber ou devis séparé n’est nécessaire.",
    ] as const,
    example: purchase(name),
    tips: canalCatalogueTips,
  })),
  {
    title: ["Legacy subscription renewal", "Ancien parcours : renouvellement"],
    summary: [
      "Only for products still using the legacy subscription-number flow: choose the returned subscription and send TV_RENEW with subscriptionNumber inside additionalInfo. Use its amount and currency; fees are applied automatically.",
      "Uniquement pour les produits utilisant encore l’ancien parcours par numéro d’abonnement : choisissez l’abonnement retourné et envoyez TV_RENEW avec subscriptionNumber dans additionalInfo. Utilisez son montant et sa devise ; les frais sont appliqués automatiquement.",
    ],
    example: purchase("tvRenewal"),
  },
  {
    title: ["Legacy subscription change", "Ancien parcours : changement"],
    summary: [
      "Only for the legacy subscription-number flow: send TV_CHANGE with subscriptionNumber, offerCode and optionCode inside additionalInfo. The option must belong to the offer. Use the selected package’s amount and currency; fees are applied automatically.",
      "Uniquement pour l’ancien parcours par numéro d’abonnement : envoyez TV_CHANGE avec subscriptionNumber, offerCode et optionCode dans additionalInfo. L’option doit appartenir à l’offre. Utilisez le montant et la devise du forfait choisi ; les frais sont appliqués automatiquement.",
    ],
    example: purchase("tvChange"),
  },
];

export const billPaymentsTrack: GuideTrack = {
  id: "bill-payments",
  title: ["Bill payments", "Paiements de factures"],
  summary: [
    "Pay electricity, water and TV bills using product codes and your fiat balance.",
    "Payez les factures d’électricité, d’eau et de TV avec les codes produits et votre solde fiat.",
  ],
  icon: "bills",
  tone: "amber",
  lessons: [
    lesson(
      "discover",
      ["Get bill products", "Obtenir les produits"],
      ["", ""],
      example("GET", `${base}/bill-products`),
      [
        [
          "The current catalog includes non-gift-card electricity, water and TV only, in both environments. Gift cards and other categories are excluded. Product code, name and category are strings so future values need no new client enum or URL. New billers still require backend/provider support and eligibility configuration.",
          "Le catalogue actuel inclut uniquement l’électricité, l’eau et la TV hors cartes cadeaux, dans les deux environnements. Les autres catégories et cartes cadeaux sont exclues. code, name et category sont des chaînes : les futures valeurs ne nécessitent ni nouvelle énumération ni URL. Tout nouveau fournisseur exige encore une prise en charge backend/fournisseur et une configuration d’éligibilité.",
        ],
      ],
    ),
    lesson(
      "product",
      ["Get a bill product", "Obtenir un produit"],
      [
        "Returns code, name, displayName and category. Use the product code for your selected market, such as SOCODEE, VIRUNGA or SNEL.",
        "Retourne code, name, displayName et category. Utilisez le code produit du marché choisi, comme SOCODEE, VIRUNGA ou SNEL.",
      ],
      example("GET", product),
      [
        [
          "Use the returned code in product paths and billProductCode in payments. Product names and codes may differ. Numeric product IDs are not accepted.",
          "Utilisez le code retourné dans les chemins produit et billProductCode dans les paiements. Les noms et codes produits peuvent différer. Les identifiants produits numériques ne sont pas acceptés.",
        ],
        [
          "SNEL city products share name SNEL. Select the catalog code for the customer's city: SNEL_GOMA (Goma), SNEL_BUKAVU (Bukavu) or SNEL_KINSHASA (Kinshasa). The original SNEL code keeps its existing behavior. City products have no packages or options.",
          "Les produits SNEL par ville partagent le nom SNEL. Choisissez le code du catalogue correspondant à la ville du client : SNEL_GOMA (Goma), SNEL_BUKAVU (Bukavu) ou SNEL_KINSHASA (Kinshasa). Le code SNEL d’origine conserve son fonctionnement. Les produits par ville n’ont ni forfaits ni options.",
        ],
      ],
    ),
    lesson(
      "offers",
      ["Get product offers", "Obtenir les offres du produit"],
      [
        "Returns code, name, price and currency, with a note or additionalInfo when needed. For Canal+, match the current subscription’s offerCode to an available offer for a default selection; never parse the displayed name. displayCurrency is optional.",
        "Retourne code, name, price et currency, avec une note ou additionalInfo si nécessaire. Pour Canal+, utilisez le offerCode de l’abonnement actuel pour proposer une offre disponible par défaut ; n’analysez jamais le nom affiché. displayCurrency est facultatif.",
      ],
      example("GET", `${product}/offers`),
      [
        [
          "Put required offer inputs, such as amountId or useLocalAmount, inside the payment’s additionalInfo. amountId is a biller selector, not a Fondeka database ID.",
          "Placez les champs d’offre requis, comme amountId ou useLocalAmount, dans additionalInfo du paiement. amountId est un sélecteur fournisseur, pas un identifiant de base de données Fondeka.",
        ],
      ],
      "TELEVISION",
    ),
    lesson(
      "options",
      ["Get offer's options", "Obtenir les options de l’offre"],
      [
        "Read options for the selected offer and use the exact returned optionCode. For Canal+ Rwanda/DRC, choose the zero-priced no-extra-option entry when no add-on is wanted. Do not omit optionCode, invent NONE or infer an option from the current subscription.",
        "Consultez les options de l’offre choisie et utilisez le optionCode exact retourné. Pour Canal+ Rwanda/RDC, choisissez l’entrée sans option supplémentaire à prix nul si aucun supplément n’est souhaité. N’omettez pas optionCode, n’inventez pas NONE et ne déduisez pas une option de l’abonnement actuel.",
      ],
      example("GET", `${product}/offers/{offerCode}/options`),
      undefined,
      "TELEVISION",
    ),
    lesson(
      "account-lookup",
      ["Get Account details", "Obtenir les détails du compte"],
      [
        "Send accountNumber with optional displayCurrency and additionalInfo. Lookup starts no payment. The response contains accountNumber, name when available and relevant additionalInfo, such as address, subscriptions or payment requirements.",
        "Envoyez accountNumber avec displayCurrency et additionalInfo facultatifs. La recherche ne démarre aucun paiement. La réponse contient accountNumber, name si disponible et additionalInfo pertinent : adresse, abonnements ou exigences de paiement.",
      ],
      example("POST", `${product}/account-lookup`, "account"),
      [
        [
          "SOCODEE, VIRUNGA, legacy SNEL and other eligible utilities can return only accountNumber, with an optional name, address or paymentRequirements. No product guarantees customer enrichment. A name can echo the identifier and does not prove ownership. Lookup starts no payment and returns no recharge token or purchased kWh; those belong to a completed receipt.",
          "SOCODEE, VIRUNGA, l’ancien SNEL et les autres services éligibles peuvent retourner uniquement accountNumber, avec name, address ou paymentRequirements facultatifs. Aucun produit ne garantit ces détails client. Un nom peut reprendre l’identifiant et ne prouve pas la propriété. La recherche ne démarre aucun paiement et ne retourne ni jeton de recharge ni kWh achetés ; ceux-ci appartiennent au reçu terminé.",
        ],
        [
          "Canal+ Rwanda accepts a short subscriber number or a 14-digit equipment number; DRC accepts a 14-digit equipment number. Keep leading zeros and submit the same original number when paying. Match the current subscription’s offerCode to the catalogue, and use its returned expiry. A false legacy quick-renewal flag does not block offer selection.",
          "Canal+ Rwanda accepte un numéro d’abonné court ou un numéro d’équipement à 14 chiffres ; la RDC accepte un numéro d’équipement à 14 chiffres. Conservez les zéros initiaux et le même numéro d’origine pour le paiement. Rapprochez le offerCode de l’abonnement actuel avec le catalogue et utilisez l’expiration retournée. Un ancien indicateur de renouvellement rapide à false ne bloque pas la sélection d’offre.",
        ],
        [
          "SNEL city lookup checks meter format only and returns meterVerified: false. It cannot confirm that a meter exists or return its owner's name. Confirm the city and ask the customer to enter the 11–13 digit meter twice; preserve leading zeros. A token bought for the wrong meter is lost.",
          "La recherche SNEL par ville vérifie uniquement le format du compteur et retourne meterVerified: false. Elle ne confirme ni son existence ni le nom du propriétaire. Confirmez la ville et demandez au client de saisir deux fois les 11 à 13 chiffres du compteur, en conservant les zéros initiaux. Un jeton acheté pour le mauvais compteur est perdu.",
        ],
        [
          "For SNEL city products, read the current paymentRequirements and customer notice from lookup. LIVE minAmount and maxAmount are in USD, even with another wallet or display currency, and apply to the bill amount excluding fees. Do not hardcode limits or treat a format check as purchase authorization. SANDBOX returns synthetic requirements without live daily limits.",
          "Pour les produits SNEL par ville, consultez les paymentRequirements et la notice client actuels retournés par la recherche. Les minAmount et maxAmount LIVE sont en USD, même avec une autre devise de portefeuille ou d’affichage, et portent sur le montant hors frais. Ne fixez pas ces limites dans votre code ; une vérification de format n’autorise pas l’achat. SANDBOX retourne des exigences fictives sans les limites quotidiennes LIVE.",
        ],
      ],
    ),
    lesson(
      "electricity-estimate",
      ["Estimate electricity (kWh)", "Estimer l’électricité (kWh)"],
      [
        "Check the estimated kWh for an electricity product before paying. Send the bill amount, excluding fees, and its fiat currency. No account number, Idempotency-Key or funded wallet is required.",
        "Consultez les kWh estimés d’un produit d’électricité avant de payer. Envoyez le montant de la facture, hors frais, et sa devise fiat. Aucun numéro de compte, Idempotency-Key ou portefeuille alimenté n’est requis.",
      ],
      example("POST", `${product}/electricity-estimate`, "electricity"),
      [
        [
          "estimatedKwh uses the current bill route’s configured rate, currency conversion and provider rounding. If it is null, show “Estimate unavailable”, never zero. Only electricity products are supported; use a product code from the catalog.",
          "estimatedKwh utilise le taux configuré de la route de facturation, la conversion de devise et l’arrondi fournisseur actuels. Si sa valeur est null, affichez « Estimation indisponible », jamais zéro. Seuls les produits d’électricité sont pris en charge ; utilisez un code du catalogue.",
        ],
        [
          "binding is false. This read creates no payment, token or wallet movement and reserves no price or energy. Actual delivered kWh can differ; use the completed payment receipt for confirmation.",
          "binding vaut false. Cette consultation ne crée aucun paiement, jeton ou mouvement de portefeuille et ne réserve ni prix ni énergie. Les kWh réellement livrés peuvent différer ; confirmez-les avec le reçu du paiement terminé.",
        ],
        [
          "SANDBOX uses a synthetic fixture of 5 kWh per requested fiat unit, regardless of currency: 10 USD returns 50 kWh. It does not use live tariffs, FX or providers. Debounce estimates and honor Retry-After when rate limited.",
          "SANDBOX utilise une valeur fictive de 5 kWh par unité fiat demandée, quelle que soit la devise : 10 USD retourne 50 kWh. Aucun tarif, taux de change ou fournisseur réel n’est utilisé. Espacez les estimations et respectez Retry-After en cas de limitation.",
        ],
      ],
      "ELECTRICITY",
    ),
    lesson(
      "additional-info",
      ["Supply biller-specific information", "Fournir les informations du fournisseur"],
      [
        "Only billProductCode, accountNumber, amount and currency are required for the common request. Omit additionalInfo when no extra input is needed. An invoice requirement, for example, uses additionalInfo.invoiceId on the same payment URL.",
        "Seuls billProductCode, accountNumber, amount et currency sont requis par la requête commune. Omettez additionalInfo si aucun champ supplémentaire n’est nécessaire. Une exigence de facture utilise par exemple additionalInfo.invoiceId sur la même URL de paiement.",
      ],
      purchase("invoice"),
      [
        [
          "Supported selectors include invoiceId, amountId, useLocalAmount, inputCurrencyCode, serviceId, customerId, subscriptionNumber, offerCode, optionCode and operation. Original-input requestedAmount/requestedCurrency stay paired. Existing opaque metaData strings and providerFields remain available; providerFields accepts a key/value list or keyed object.",
          "Les sélecteurs pris en charge incluent invoiceId, amountId, useLocalAmount, inputCurrencyCode, serviceId, customerId, subscriptionNumber, offerCode, optionCode et operation. requestedAmount/requestedCurrency restent appariés. Les chaînes metaData opaques et providerFields restent disponibles ; providerFields accepte une liste clé/valeur ou un objet indexé.",
        ],
        [
          "Other biller inputs use the existing provider-fields channel. Scalars remain field values; objects and arrays become stable JSON values. The chosen backend/provider must support the input. additionalInfo cannot override core amount, currency, identity, wallet, provider routes or price caps; conflicting flat/nested selectors reject.",
          "Les autres champs fournisseur utilisent le canal provider-fields existant. Les scalaires restent des valeurs ; objets et tableaux deviennent du JSON stable. Le backend/fournisseur choisi doit prendre le champ en charge. additionalInfo ne peut remplacer montant, devise, identité, portefeuille, routes ou limites de prix ; les sélecteurs plats/imbriqués contradictoires sont refusés.",
        ],
      ],
    ),
    lesson(
      "request",
      ["Pay Electricity bill", "Payer une facture d’électricité"],
      [
        "Submit the bill directly with a unique Idempotency-Key. The backend validates it, calculates fees and debits the total automatically. No review or confirmation step is needed. HTTP 202 means accepted, not completed.",
        "Envoyez directement la facture avec une Idempotency-Key unique. Le backend la valide, calcule les frais et débite le total automatiquement. Aucune étape de vérification ou confirmation n’est nécessaire. HTTP 202 signifie accepté, pas terminé.",
      ],
      purchase(),
      [
        [
          "For SNEL, use the available city code from the catalog: SNEL_GOMA, SNEL_BUKAVU or SNEL_KINSHASA. Send the meter as an 11–13 digit string with leading zeros preserved. Confirm the city and meter with the customer; lookup cannot verify the meter's existence. No additionalInfo or network field is required, and extra input cannot change the city.",
          "Pour SNEL, utilisez le code de ville disponible dans le catalogue : SNEL_GOMA, SNEL_BUKAVU ou SNEL_KINSHASA. Envoyez le compteur sous forme de texte de 11 à 13 chiffres en conservant les zéros initiaux. Confirmez la ville et le compteur avec le client ; la recherche ne vérifie pas son existence. Aucun additionalInfo ni champ réseau n’est requis, et un champ supplémentaire ne peut pas changer la ville.",
        ],
        [
          "maxFee and maxGrossAmount are optional automated spend limits. Exceeding a limit rejects the payment before any debit. Responses include amount, fee, grossAmount and currency for reconciliation.",
          "maxFee et maxGrossAmount sont des limites de dépense automatisées facultatives. Tout dépassement refuse le paiement avant débit. La réponse contient amount, fee, grossAmount et currency pour le rapprochement.",
        ],
        [
          "After a timeout, repeat the same key and equivalent normalized input, including caps and the sandbox scenario. Equivalent old flat fields and new additionalInfo selectors map to the same intent; regrouping them does not cause another debit. Preserve opaque strings exactly. Changed intent returns 409 IDEMPOTENCY_CONFLICT. orderReference is for correlation, not idempotency.",
          "Après un délai dépassé, répétez la même clé et les mêmes données normalisées, limites et scénario sandbox compris. Les anciens champs plats et les sélecteurs additionalInfo équivalents correspondent à la même intention ; leur regroupement ne provoque aucun second débit. Conservez exactement les chaînes opaques. Une intention différente retourne 409 IDEMPOTENCY_CONFLICT. orderReference sert au rapprochement, pas à l’idempotence.",
        ],
        [
          "Keep ACCEPTED and PROCESSING under the original reference. An equivalent generic bill already processing may return 409 INVALID_REQUEST; investigate it before any replacement. Historical reads and matching retries remain available after product removal or new-LIVE-payment disabling, with a valid non-revoked key.",
          "Conservez la référence d’origine pour ACCEPTED et PROCESSING. Une facture générique équivalente en cours peut retourner 409 INVALID_REQUEST ; examinez-la avant tout remplacement. L’historique et les relances identiques restent disponibles après retrait du produit ou désactivation des nouveaux paiements LIVE, avec une clé valide non révoquée.",
        ],
      ],
      "ELECTRICITY",
    ),
    {
      ...lesson(
        "television",
        ["Pay TV", "Payer la TV"],
        [
          "For Canal+ Rwanda and DRC, look up the account, read offers and options, then pay using the exact catalogue codes. Use CANAL_PLUS_RWANDA or CANAL_PLUS_DRC from discovery.",
          "Pour Canal+ Rwanda et RDC, recherchez le compte, consultez les offres et options, puis payez avec les codes exacts du catalogue. Utilisez CANAL_PLUS_RWANDA ou CANAL_PLUS_DRC retourné par la découverte.",
        ],
        payTvExamples[0].example,
      ),
      exampleVariants: payTvExamples,
      billCategory: "TELEVISION",
    },
    lesson(
      "confirmation",
      ["Follow status and webhooks", "Suivre les états et webhooks"],
      [
        "Poll fondekaReference or receive the signed terminal webhook. Bill HTTP responses use BillPayment without service/action. Webhooks retain their signing and event names, with billProductCode identifying the product and BUSINESS_API_BILL_PAYMENT in data.action.",
        "Consultez fondekaReference ou recevez le webhook final signé. Les réponses HTTP utilisent BillPayment sans service/action. Les webhooks conservent leurs signatures et noms, avec billProductCode pour le produit et BUSINESS_API_BILL_PAYMENT dans data.action.",
      ],
      example("GET", `${base}/bill-payments/{reference}`),
      [
        [
          "Verify raw-byte HMAC, timestamp, event ID, environments, reference, amounts and saved order mapping. ACCEPTED and PROCESSING are unresolved; never submit a replacement. Existing TV review/refund policy can retain rejected or uncertain purchases without a terminal webhook. FAILED does not imply refund: inspect refunded. A refund is never successful delivery.",
          "Vérifiez le HMAC sur les octets bruts, l’horodatage, l’identifiant, les environnements, la référence, les montants et la commande enregistrée. ACCEPTED et PROCESSING sont indéterminés ; ne créez aucun remplacement. La politique TV peut conserver les achats refusés ou incertains sans webhook final. FAILED n’implique pas un remboursement : vérifiez refunded. Un remboursement n’est jamais une livraison réussie.",
        ],
        [
          "SNEL city delivery usually takes under 30 minutes during the day, can take four hours, or arrive the next morning after an evening purchase. Keep the payment pending. Use the signed terminal webhook or poll at most once every 15 minutes. Never create another purchase while the original is ACCEPTED or PROCESSING; after a timeout, retry only the same request and idempotency key.",
          "La livraison SNEL par ville prend généralement moins de 30 minutes en journée, peut prendre quatre heures ou arriver le lendemain matin après un achat en soirée. Gardez le paiement en attente. Utilisez le webhook final signé ou consultez le statut au maximum une fois toutes les 15 minutes. Ne créez jamais un autre achat tant que l’original est ACCEPTED ou PROCESSING ; après un délai dépassé, renvoyez uniquement la même requête et la même clé d’idempotence.",
        ],
      ],
    ),
    lesson(
      "receipt",
      ["Read the receipt or electricity token", "Lire le reçu ou jeton d’électricité"],
      [
        "The receipt endpoint returns current status, refunded and available details. Delivery data depends on the product and may arrive later. Tokens appear only when supplied; nested TV data excludes internal costs and provider configuration.",
        "L’endpoint de reçu retourne l’état actuel, refunded et les details disponibles. La livraison dépend du produit et peut arriver plus tard. Les jetons figurent uniquement s’ils sont fournis ; les données TV imbriquées excluent les coûts internes et la configuration fournisseur.",
      ],
      example("GET", `${base}/bill-payments/{reference}/receipt`),
      [
        [
          'For completed SNEL city payments, deliver receipt.tokens and receipt.kwh when present. The receipt endpoint returns these fields under details. SANDBOX returns a nonpayable test token and synthetic kWh at 5 kWh per requested fiat unit: 10 USD returns kwh: "50.00". These fixtures do not predict LIVE energy or prices. For a failed payment, inspect refunded separately.',
          'Pour un paiement SNEL par ville terminé, transmettez receipt.tokens et receipt.kwh lorsqu’ils sont présents. L’endpoint de reçu retourne ces champs sous details. SANDBOX fournit un jeton de test non utilisable et des kWh fictifs à raison de 5 kWh par unité fiat demandée : 10 USD retourne kwh: "50.00". Ces valeurs ne prédisent ni l’énergie ni les tarifs LIVE. Pour un paiement échoué, vérifiez refunded séparément.',
        ],
        [
          "An original provider PDF may be available in receipt.providerDocuments. Documents are optional and can arrive later. A confirmed payment remains completed when no document is available; do not repeat the purchase or delay delivery while waiting for a file.",
          "Un PDF original du fournisseur peut être disponible dans receipt.providerDocuments. Les documents sont facultatifs et peuvent arriver plus tard. Un paiement confirmé reste terminé même sans document ; ne répétez pas l’achat et ne retardez pas la livraison en attendant un fichier.",
        ],
      ],
    ),
  ],
};

export const billPaymentMainLinks = [
  { id: "request", category: "ELECTRICITY", title: ["Pay Electricity", "Payer l’électricité"] },
  { id: "television", category: "TELEVISION", title: ["Pay TV", "Payer la TV"] },
] as const;

export const billPaymentReferenceLessons = billPaymentsTrack.lessons.filter(
  (lesson) =>
    lesson.id !== "additional-info" && !billPaymentMainLinks.some((item) => item.id === lesson.id),
);

export const paymentQuotesTrack: GuideTrack = {
  id: "payment-quotes",
  title: ["Quotes and price limits", "Devis et limites de prix"],
  summary: [
    "Preview collection and payout pricing for the exact destination. Review the fee and wallet total before accepting.",
    "Prévisualisez le prix des encaissements et décaissements pour la destination exacte. Vérifiez les frais et le total avant l’acceptation.",
  ],
  icon: "states",
  tone: "teal",
  lessons: [false, true].map((payout) =>
    lesson(
      payout ? "payout-quote" : "collection-quote",
      payout
        ? ["Quote a payout", "Devis de décaissement"]
        : ["Quote a collection", "Devis d’encaissement"],
      [
        "Quotes need no Idempotency-Key or funded wallet. They calculate current route, destination and fee rules without reserving funds, price, FX or provider availability. binding is false.",
        "Les devis n’exigent ni Idempotency-Key ni portefeuille alimenté. Ils calculent les règles actuelles de route, destination et frais sans réserver de fonds, prix, taux ou disponibilité fournisseur. binding vaut false.",
      ],
      {
        ...example("POST", `${base}/${payout ? "payouts" : "collections"}/quote`, "mobileMoney"),
        paymentKind: "MOBILE_MONEY",
      },
      [
        [
          "Mobile money discovery and quotes remain available across countries in LIVE and SANDBOX. Country enablement and domestic-only rules are checked when creating a new collection or payout. A successful quote does not grant payment access.",
          "Le catalogue et les devis mobile money restent accessibles pour tous les pays, en LIVE et SANDBOX. L’activation des pays et les restrictions aux transactions nationales sont vérifiées à la création d’un encaissement ou décaissement. Un devis réussi n’autorise pas le paiement.",
        ],
        [
          "Copy fee and grossAmount into optional maxFee and maxGrossAmount on creation. A higher acceptance price returns 409 PAYMENT_PRICE_LIMIT_EXCEEDED without accepting or debiting. For INCLUSIVE, maxFee also protects the recipient’s net. Review a new quote before increasing caps; keep the original caps on accepted retries.",
          "Copiez fee et grossAmount dans maxFee et maxGrossAmount à la création. Un prix supérieur retourne 409 PAYMENT_PRICE_LIMIT_EXCEEDED sans acceptation ni débit. En INCLUSIVE, maxFee protège aussi le net reçu. Vérifiez un nouveau devis avant d’augmenter les limites et conservez les limites d’origine sur les relances acceptées.",
        ],
      ],
    ),
  ),
};
