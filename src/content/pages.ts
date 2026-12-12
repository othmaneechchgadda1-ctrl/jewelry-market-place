import type { Locale } from "@/i18n/config";

/**
 * Static information and legal pages.
 *
 * IMPORTANT: every text below is a development template. It must be reviewed and
 * completed by a qualified Moroccan lawyer before launch (law 31-08 on consumer
 * protection, law 09-08 on personal data / CNDP, law 53-05 on electronic exchange,
 * tax and invoicing rules). The UI shows a review notice on every legal page.
 */

export type PageSection = { heading: string; body: string[] };
export type InfoPage = { title: string; description: string; sections: PageSection[] };
export const PAGE_SLUGS = ["about", "contact", "faq", "terms", "privacy", "returns", "seller-agreement"] as const;
export type PageSlug = (typeof PAGE_SLUGS)[number];
export const LEGAL_SLUGS: PageSlug[] = ["terms", "privacy", "returns", "seller-agreement"];

export function isPageSlug(s: string): s is PageSlug {
  return (PAGE_SLUGS as readonly string[]).includes(s);
}

const fr: Record<PageSlug, InfoPage> = {
  about: {
    title: "À propos de Dahab",
    description: "Dahab réunit des bijoutiers marocains vérifiés sur une seule place de marché.",
    sections: [
      { heading: "Notre mission", body: ["Dahab permet d'acheter des bijoux auprès de boutiques marocaines dont la licence commerciale a été vérifiée par notre équipe. Chaque boutique fixe ses propres prix et reste responsable de ses produits."] },
      { heading: "Des boutiques vérifiées", body: ["Avant de pouvoir publier un produit ou recevoir une commande, chaque boutique doit fournir sa licence commerciale et les documents demandés. Un administrateur les examine manuellement. Le badge « Boutique vérifiée » n'apparaît qu'après cette approbation."] },
      { heading: "Des prix transparents", body: ["Le prix affiché est le prix final que vous payez, en dirhams marocains. Il est recalculé par la boutique lorsque le cours de l'or change. Le prix de votre commande est figé au moment où vous la passez."] },
      { heading: "Des avis honnêtes", body: ["La note d'une boutique combine les avis d'acheteurs ayant reçu leur commande sur Dahab et, lorsqu'elle est connectée, la note publique Google de la boutique. Les deux sources sont toujours affichées séparément."] },
    ],
  },
  contact: {
    title: "Nous contacter",
    description: "Comment joindre l'équipe Dahab ou une boutique.",
    sections: [
      { heading: "Une question sur une commande ?", body: ["Le plus rapide est d'écrire directement à la boutique depuis la page de votre commande (Compte → Commandes). Toutes les conversations restent dans votre espace Messages."] },
      { heading: "Un litige", body: ["Si un problème n'est pas résolu avec la boutique, ouvrez un litige depuis la page de la commande. L'équipe Dahab l'examinera et vous répondra dans l'espace du litige."] },
      { heading: "Signaler un produit", body: ["Chaque fiche produit comporte un lien « Signaler ce produit ». Les signalements sont examinés par un administrateur."] },
    ],
  },
  faq: {
    title: "Questions fréquentes",
    description: "Réponses aux questions courantes sur les achats, la livraison et les boutiques.",
    sections: [
      { heading: "Comment payer ?", body: ["Le paiement s'effectue à la livraison (en espèces). Le paiement en ligne sera ajouté ultérieurement ; aucun moyen de paiement fictif n'est proposé."] },
      { heading: "Pourquoi le prix d'un bijou en or change-t-il ?", body: ["Chaque boutique fixe son propre prix de l'or au gramme. Quand elle le met à jour, les prix de ses bijoux en or sont recalculés. Une commande déjà passée n'est jamais modifiée."] },
      { heading: "Quel or est vendu ?", body: ["Uniquement de l'or 18 carats. Les bijoux en argent, platine ou plaqué or sont indiqués comme tels."] },
      { heading: "Puis-je commander dans plusieurs boutiques ?", body: ["Oui. Votre panier est divisé par boutique : chaque boutique accepte, prépare et expédie sa partie séparément, avec son propre suivi."] },
      { heading: "Que signifie « Boutique vérifiée » ?", body: ["La licence commerciale et les documents de la boutique ont été examinés et approuvés par un administrateur Dahab."] },
      { heading: "Comment annuler ?", body: ["Vous pouvez demander l'annulation depuis la page de la commande tant que la boutique ne l'a pas expédiée. Les retours sont décrits dans la politique de retours."] },
    ],
  },
  terms: {
    title: "Conditions générales d'utilisation et de vente",
    description: "Règles d'utilisation de la place de marché Dahab.",
    sections: [
      { heading: "1. Rôle de Dahab", body: ["Dahab est une place de marché qui met en relation des acheteurs et des boutiques indépendantes. Le contrat de vente est conclu entre l'acheteur et la boutique. Dahab n'est pas le vendeur des produits."] },
      { heading: "2. Comptes", body: ["Vous êtes responsable de la confidentialité de votre mot de passe et des informations que vous fournissez. Dahab peut suspendre un compte en cas d'utilisation frauduleuse ou contraire aux présentes conditions."] },
      { heading: "3. Prix et commandes", body: ["Les prix sont affichés en dirhams marocains, toutes taxes comprises lorsque la boutique y est assujettie. Le prix est vérifié au moment de la commande ; s'il a changé, il vous est présenté à nouveau avant validation. Une commande devient ferme lorsque la boutique l'accepte. Sans réponse de la boutique dans le délai indiqué, la commande est annulée automatiquement."] },
      { heading: "4. Paiement et livraison", body: ["Le paiement s'effectue à la livraison. Les délais et frais de livraison sont fixés par chaque boutique et affichés avant la validation."] },
      { heading: "5. Avis", body: ["Seuls les acheteurs ayant reçu une commande peuvent laisser un avis sur le produit et la boutique concernés. Les avis injurieux ou hors sujet peuvent être masqués par la modération."] },
      { heading: "6. Responsabilité", body: ["Chaque boutique est responsable de la conformité, de la description et de la livraison de ses produits. Dahab intervient comme médiateur en cas de litige ouvert sur la plateforme."] },
      { heading: "7. Droit applicable", body: ["Les présentes conditions sont soumises au droit marocain, notamment à la loi 31-08 édictant des mesures de protection du consommateur. [À compléter : juridiction compétente, identité légale de l'exploitant, RC, ICE, adresse.]"] },
    ],
  },
  privacy: {
    title: "Politique de confidentialité",
    description: "Comment Dahab collecte et protège vos données personnelles.",
    sections: [
      { heading: "Responsable du traitement", body: ["[À compléter : identité légale de l'exploitant et numéro de déclaration ou d'autorisation auprès de la CNDP, conformément à la loi 09-08.]"] },
      { heading: "Données collectées", body: ["Compte : nom, e-mail, téléphone, mot de passe (stocké uniquement sous forme chiffrée). Commandes : adresses de livraison, contenu et historique des commandes. Navigation : recherches, produits consultés et favoris, utilisés pour les statistiques et les recommandations. Boutiques : documents de vérification, consultables uniquement par la boutique et les administrateurs."] },
      { heading: "Utilisation", body: ["Vos données servent à exécuter vos commandes, à transmettre aux boutiques les informations nécessaires à la livraison, à vous envoyer des notifications liées à votre compte et à assurer la sécurité de la plateforme. Elles ne sont pas vendues."] },
      { heading: "Partage", body: ["Une boutique ne reçoit que les informations nécessaires aux commandes qu'elle traite (nom, téléphone, adresse). Les prestataires techniques (hébergement, envoi d'e-mails) agissent sur nos instructions."] },
      { heading: "Vos droits", body: ["Vous pouvez télécharger vos données, demander leur suppression ou effacer votre historique de recherche depuis Compte → Confidentialité. Vous pouvez également saisir la CNDP."] },
      { heading: "Conservation", body: ["Les données de commande et de facturation sont conservées pendant la durée imposée par la réglementation fiscale. [À compléter : durées précises.]"] },
    ],
  },
  returns: {
    title: "Retours et annulations",
    description: "Conditions d'annulation, de retour et de remboursement.",
    sections: [
      { heading: "Annulation", body: ["Vous pouvez demander l'annulation d'une commande tant qu'elle n'a pas été expédiée. La boutique accepte ou refuse la demande depuis son espace ; vous êtes notifié de sa décision."] },
      { heading: "Retours", body: ["Après la livraison, vous pouvez demander un retour depuis la page de la commande en indiquant le motif. Les bijoux doivent être rendus dans leur état d'origine. [À compléter : délai de rétractation applicable selon la loi 31-08 et exceptions pour les bijoux personnalisés ou gravés.]"] },
      { heading: "Remboursement", body: ["Pour un paiement à la livraison, le remboursement est effectué par la boutique selon le moyen convenu avec l'acheteur après réception du retour. [À compléter : délai maximum.]"] },
      { heading: "Litiges", body: ["Si la boutique refuse une demande que vous estimez fondée, ouvrez un litige : l'équipe Dahab examinera la situation."] },
    ],
  },
  "seller-agreement": {
    title: "Contrat vendeur",
    description: "Conditions applicables aux boutiques vendant sur Dahab.",
    sections: [
      { heading: "1. Vérification obligatoire", body: ["Une boutique doit fournir une licence commerciale valide et les documents demandés. Elle ne peut ni publier de produits ni recevoir de commandes avant l'approbation d'un administrateur. Dahab peut suspendre une boutique dont les documents expirent ou s'avèrent inexacts."] },
      { heading: "2. Produits autorisés", body: ["Seul l'or 18 carats est autorisé pour les bijoux en or. Les descriptions (poids, métal, pierres) doivent être exactes. Les bijoux pour hommes ne font pas partie du catalogue de la plateforme."] },
      { heading: "3. Prix", body: ["La boutique fixe librement son prix de l'or au gramme, ses suppléments et ses marges. Ces éléments restent privés : les acheteurs ne voient que le prix final. Le prix d'une commande est figé au moment de l'achat."] },
      { heading: "4. Commandes", body: ["La boutique doit accepter ou refuser chaque commande dans le délai fixé par la plateforme, puis la préparer et l'expédier avec les informations de suivi. Les commandes non acceptées dans le délai sont annulées automatiquement et le stock est libéré."] },
      { heading: "5. Commission", body: ["Dahab perçoit une commission sur les ventes livrées, selon le taux affiché dans l'espace vendeur. [À compléter : modalités de facturation et de règlement.]"] },
      { heading: "6. Avis et notation", body: ["Les boutiques ne peuvent ni modifier ni supprimer les avis ; elles peuvent y répondre publiquement. Toute tentative de manipulation des notes entraîne la suspension."] },
    ],
  },
};

const en: Record<PageSlug, InfoPage> = {
  about: {
    title: "About Dahab",
    description: "Dahab brings verified Moroccan jewelers together in one marketplace.",
    sections: [
      { heading: "Our mission", body: ["Dahab lets you buy jewelry from Moroccan boutiques whose business licence has been checked by our team. Each boutique sets its own prices and remains responsible for its products."] },
      { heading: "Verified boutiques", body: ["Before it can publish a product or receive an order, every boutique must provide its business licence and the requested documents. An administrator reviews them by hand. The “Verified boutique” badge only appears after that approval."] },
      { heading: "Transparent prices", body: ["The price you see is the final price you pay, in Moroccan dirhams. The boutique recalculates it when the gold price changes. Your order price is locked when you place the order."] },
      { heading: "Honest ratings", body: ["A boutique's rating combines reviews from buyers who received an order on Dahab and, when connected, the boutique's public Google rating. Both sources are always shown separately."] },
    ],
  },
  contact: {
    title: "Contact us",
    description: "How to reach the Dahab team or a boutique.",
    sections: [
      { heading: "A question about an order?", body: ["The fastest way is to message the boutique from your order page (Account → Orders). Every conversation stays in your Messages."] },
      { heading: "A dispute", body: ["If a problem isn't solved with the boutique, open a dispute from the order page. The Dahab team will review it and reply in the dispute thread."] },
      { heading: "Report a product", body: ["Every product page has a “Report this product” link. Reports are reviewed by an administrator."] },
    ],
  },
  faq: {
    title: "Frequently asked questions",
    description: "Answers to common questions about buying, delivery and boutiques.",
    sections: [
      { heading: "How do I pay?", body: ["Payment is cash on delivery. Online payment will be added later; no simulated payment method is offered."] },
      { heading: "Why does a gold piece's price change?", body: ["Each boutique sets its own gold price per gram. When it updates it, its gold pieces are repriced. An order you already placed never changes."] },
      { heading: "What gold is sold?", body: ["Only 18K gold. Silver, platinum and gold-plated pieces are labeled as such."] },
      { heading: "Can I order from several boutiques?", body: ["Yes. Your cart is split by boutique: each boutique accepts, prepares and ships its part separately, with its own tracking."] },
      { heading: "What does “Verified boutique” mean?", body: ["The boutique's business licence and documents were reviewed and approved by a Dahab administrator."] },
      { heading: "How do I cancel?", body: ["You can request cancellation from the order page until the boutique ships it. Returns are described in the returns policy."] },
    ],
  },
  terms: {
    title: "Terms of use and sale",
    description: "Rules for using the Dahab marketplace.",
    sections: [
      { heading: "1. Dahab's role", body: ["Dahab is a marketplace connecting buyers with independent boutiques. The sales contract is between the buyer and the boutique. Dahab is not the seller of the products."] },
      { heading: "2. Accounts", body: ["You are responsible for keeping your password confidential and for the information you provide. Dahab may suspend an account used fraudulently or against these terms."] },
      { heading: "3. Prices and orders", body: ["Prices are shown in Moroccan dirhams, including taxes where the boutique is subject to them. The price is checked when you order; if it changed, it is shown again before you confirm. An order is binding once the boutique accepts it. If the boutique doesn't respond in time, the order is cancelled automatically."] },
      { heading: "4. Payment and delivery", body: ["Payment is cash on delivery. Delivery times and fees are set by each boutique and shown before you confirm."] },
      { heading: "5. Reviews", body: ["Only buyers who received an order can review the product and boutique concerned. Abusive or off-topic reviews may be hidden by moderation."] },
      { heading: "6. Liability", body: ["Each boutique is responsible for the conformity, description and delivery of its products. Dahab mediates disputes opened on the platform."] },
      { heading: "7. Governing law", body: ["These terms are governed by Moroccan law, including law 31-08 on consumer protection. [To complete: competent court, operator's legal identity, trade register, ICE, address.]"] },
    ],
  },
  privacy: {
    title: "Privacy policy",
    description: "How Dahab collects and protects your personal data.",
    sections: [
      { heading: "Data controller", body: ["[To complete: operator's legal identity and CNDP declaration or authorisation number, under law 09-08.]"] },
      { heading: "Data we collect", body: ["Account: name, email, phone, password (stored only as a secure hash). Orders: delivery addresses, order contents and history. Browsing: searches, viewed products and favorites, used for statistics and recommendations. Boutiques: verification documents, visible only to the boutique and administrators."] },
      { heading: "How we use it", body: ["Your data is used to fulfil your orders, give boutiques what they need to deliver, send notifications about your account and keep the platform secure. It is not sold."] },
      { heading: "Sharing", body: ["A boutique only receives what it needs for the orders it handles (name, phone, address). Technical providers (hosting, email delivery) act on our instructions."] },
      { heading: "Your rights", body: ["You can download your data, request deletion or clear your search history from Account → Privacy. You may also contact the CNDP."] },
      { heading: "Retention", body: ["Order and invoice data is kept for the period required by tax rules. [To complete: exact periods.]"] },
    ],
  },
  returns: {
    title: "Returns and cancellations",
    description: "Cancellation, return and refund conditions.",
    sections: [
      { heading: "Cancellation", body: ["You can request cancellation until the order has shipped. The boutique accepts or declines from its dashboard, and you are notified of the decision."] },
      { heading: "Returns", body: ["After delivery, you can request a return from the order page with a reason. Jewelry must be returned in its original condition. [To complete: withdrawal period under law 31-08 and exceptions for custom or engraved pieces.]"] },
      { heading: "Refunds", body: ["For cash on delivery, the boutique refunds by the method agreed with the buyer after receiving the return. [To complete: maximum delay.]"] },
      { heading: "Disputes", body: ["If the boutique declines a request you believe is justified, open a dispute and the Dahab team will review it."] },
    ],
  },
  "seller-agreement": {
    title: "Seller agreement",
    description: "Terms for boutiques selling on Dahab.",
    sections: [
      { heading: "1. Mandatory verification", body: ["A boutique must provide a valid business licence and the requested documents. It can neither publish products nor receive orders until an administrator approves it. Dahab may suspend a boutique whose documents expire or prove inaccurate."] },
      { heading: "2. Allowed products", body: ["Only 18K gold is allowed for gold jewelry. Descriptions (weight, metal, stones) must be accurate. Men's jewelry is not part of the platform catalogue."] },
      { heading: "3. Pricing", body: ["The boutique freely sets its gold price per gram, surcharges and margins. These stay private: buyers only see the final price. An order's price is locked at purchase."] },
      { heading: "4. Orders", body: ["The boutique must accept or decline each order within the platform's deadline, then prepare and ship it with tracking details. Orders not accepted in time are cancelled automatically and stock is released."] },
      { heading: "5. Commission", body: ["Dahab charges a commission on delivered sales at the rate shown in the seller dashboard. [To complete: invoicing and settlement terms.]"] },
      { heading: "6. Reviews and ratings", body: ["Boutiques cannot edit or delete reviews; they may reply publicly. Any attempt to manipulate ratings leads to suspension."] },
    ],
  },
};

const ar: Record<PageSlug, InfoPage> = {
  about: {
    title: "عن ذهب",
    description: "تجمع منصة ذهب محلات المجوهرات المغربية الموثَّقة في سوق واحد.",
    sections: [
      { heading: "مهمتنا", body: ["تتيح لك منصة ذهب شراء المجوهرات من محلات مغربية تحقق فريقنا من رخصتها التجارية. يحدد كل محل أسعاره بنفسه ويبقى مسؤولًا عن منتجاته."] },
      { heading: "محلات موثَّقة", body: ["قبل نشر أي منتج أو استقبال أي طلب، يجب على كل محل تقديم رخصته التجارية والوثائق المطلوبة، ويراجعها مسؤول يدويًا. لا تظهر شارة «محل موثَّق» إلا بعد الموافقة."] },
      { heading: "أسعار واضحة", body: ["السعر المعروض هو السعر النهائي الذي تدفعه بالدرهم المغربي. يعيد المحل حسابه عند تغيّر سعر الذهب، ويُثبَّت سعر طلبك لحظة تقديمه."] },
      { heading: "تقييمات صادقة", body: ["يجمع تقييم المحل بين آراء المشترين الذين استلموا طلباتهم عبر ذهب، وتقييم Google العام للمحل عند ربطه. يُعرض المصدران دائمًا بشكل منفصل."] },
    ],
  },
  contact: {
    title: "اتصل بنا",
    description: "كيف تتواصل مع فريق ذهب أو مع محل.",
    sections: [
      { heading: "سؤال حول طلب؟", body: ["أسرع طريقة هي مراسلة المحل مباشرة من صفحة طلبك (الحساب ← الطلبات). تبقى جميع المحادثات في صندوق رسائلك."] },
      { heading: "نزاع", body: ["إذا لم تُحل المشكلة مع المحل، افتح نزاعًا من صفحة الطلب وسيراجعه فريق ذهب ويرد عليك داخل النزاع."] },
      { heading: "الإبلاغ عن منتج", body: ["تحتوي كل صفحة منتج على رابط «الإبلاغ عن هذا المنتج»، ويراجع مسؤول جميع البلاغات."] },
    ],
  },
  faq: {
    title: "الأسئلة الشائعة",
    description: "إجابات عن الأسئلة الشائعة حول الشراء والتوصيل والمحلات.",
    sections: [
      { heading: "كيف أدفع؟", body: ["الدفع نقدًا عند الاستلام. سيُضاف الدفع الإلكتروني لاحقًا، ولا توجد أي وسيلة دفع وهمية."] },
      { heading: "لماذا يتغير سعر قطعة ذهبية؟", body: ["يحدد كل محل سعر غرام الذهب الخاص به، وعند تحديثه يُعاد تسعير قطعه الذهبية. أما الطلبات المقدَّمة فلا تتغير أبدًا."] },
      { heading: "ما نوع الذهب المعروض؟", body: ["ذهب عيار 18 فقط. القطع الفضية والبلاتينية والمطلية بالذهب موضَّحة على هذا الأساس."] },
      { heading: "هل يمكنني الطلب من عدة محلات؟", body: ["نعم. تُقسَّم سلتك حسب المحل، ويقبل كل محل جزءه ويجهّزه ويشحنه بشكل منفصل مع تتبّع خاص به."] },
      { heading: "ماذا تعني «محل موثَّق»؟", body: ["أن رخصة المحل التجارية ووثائقه رُوجعت ووافق عليها مسؤول في ذهب."] },
      { heading: "كيف ألغي طلبًا؟", body: ["يمكنك طلب الإلغاء من صفحة الطلب ما دام المحل لم يشحنه بعد. تُوضّح سياسة الإرجاع شروط الإرجاع."] },
    ],
  },
  terms: {
    title: "شروط الاستخدام والبيع",
    description: "قواعد استخدام منصة ذهب.",
    sections: [
      { heading: "1. دور ذهب", body: ["ذهب منصة تربط المشترين بمحلات مستقلة. يُبرم عقد البيع بين المشتري والمحل، وليست ذهب بائعة للمنتجات."] },
      { heading: "2. الحسابات", body: ["أنت مسؤول عن سرية كلمة مرورك وعن المعلومات التي تقدمها. يجوز لذهب تعليق أي حساب يُستخدم بشكل احتيالي أو مخالف لهذه الشروط."] },
      { heading: "3. الأسعار والطلبات", body: ["تُعرض الأسعار بالدرهم المغربي شاملة الضرائب متى كان المحل خاضعًا لها. يُتحقق من السعر عند الطلب، وإذا تغيّر يُعرض عليك مجددًا قبل التأكيد. يصبح الطلب ملزمًا عند قبول المحل له، وإذا لم يرد المحل في الأجل المحدد يُلغى الطلب تلقائيًا."] },
      { heading: "4. الدفع والتوصيل", body: ["الدفع عند الاستلام. يحدد كل محل آجال التوصيل ورسومه وتُعرض قبل التأكيد."] },
      { heading: "5. التقييمات", body: ["لا يمكن تقييم المنتج والمحل إلا للمشترين الذين استلموا طلبهم. قد تُخفى التقييمات المسيئة أو الخارجة عن الموضوع."] },
      { heading: "6. المسؤولية", body: ["كل محل مسؤول عن مطابقة منتجاته ووصفها وتوصيلها. تتدخل ذهب كوسيط في النزاعات المفتوحة على المنصة."] },
      { heading: "7. القانون الواجب التطبيق", body: ["تخضع هذه الشروط للقانون المغربي، ولا سيما القانون 31-08 المتعلق بحماية المستهلك. [يُستكمل: المحكمة المختصة، الهوية القانونية للمشغّل، السجل التجاري، ICE، العنوان.]"] },
    ],
  },
  privacy: {
    title: "سياسة الخصوصية",
    description: "كيف تجمع ذهب بياناتك الشخصية وتحميها.",
    sections: [
      { heading: "المسؤول عن المعالجة", body: ["[يُستكمل: الهوية القانونية للمشغّل ورقم التصريح أو الإذن لدى اللجنة الوطنية لمراقبة حماية المعطيات ذات الطابع الشخصي، طبقًا للقانون 09-08.]"] },
      { heading: "البيانات التي نجمعها", body: ["الحساب: الاسم والبريد الإلكتروني والهاتف وكلمة المرور (تُخزَّن مشفّرة فقط). الطلبات: عناوين التوصيل ومحتوى الطلبات وسجلها. التصفح: عمليات البحث والمنتجات المشاهدة والمفضلة، وتُستخدم للإحصاءات والتوصيات. المحلات: وثائق التحقق، ولا يطّلع عليها سوى المحل والمسؤولين."] },
      { heading: "الاستخدام", body: ["تُستخدم بياناتك لتنفيذ طلباتك وتزويد المحلات بما يلزم للتوصيل وإرسال إشعارات حسابك وتأمين المنصة. لا تُباع بياناتك."] },
      { heading: "المشاركة", body: ["لا يتلقى المحل إلا ما يلزمه للطلبات التي يعالجها (الاسم والهاتف والعنوان). يعمل مزوّدو الخدمات التقنية (الاستضافة وإرسال البريد) وفق تعليماتنا."] },
      { heading: "حقوقك", body: ["يمكنك تنزيل بياناتك أو طلب حذفها أو مسح سجل البحث من الحساب ← الخصوصية، كما يمكنك اللجوء إلى اللجنة الوطنية."] },
      { heading: "مدة الاحتفاظ", body: ["تُحفظ بيانات الطلبات والفواتير طوال المدة التي تفرضها القوانين الضريبية. [يُستكمل: المدد الدقيقة.]"] },
    ],
  },
  returns: {
    title: "الإرجاع والإلغاء",
    description: "شروط الإلغاء والإرجاع واسترداد المبلغ.",
    sections: [
      { heading: "الإلغاء", body: ["يمكنك طلب إلغاء الطلب ما لم يُشحن بعد. يقبل المحل الطلب أو يرفضه من لوحة التحكم، وتتلقى إشعارًا بقراره."] },
      { heading: "الإرجاع", body: ["بعد التسليم، يمكنك طلب الإرجاع من صفحة الطلب مع ذكر السبب. يجب إرجاع المجوهرات بحالتها الأصلية. [يُستكمل: أجل التراجع حسب القانون 31-08 والاستثناءات الخاصة بالقطع المخصّصة أو المنقوشة.]"] },
      { heading: "استرداد المبلغ", body: ["في حالة الدفع عند الاستلام، يرد المحل المبلغ بالوسيلة المتفق عليها مع المشتري بعد استلام القطعة المرتجعة. [يُستكمل: الأجل الأقصى.]"] },
      { heading: "النزاعات", body: ["إذا رفض المحل طلبًا تراه مبرَّرًا، افتح نزاعًا وسيراجعه فريق ذهب."] },
    ],
  },
  "seller-agreement": {
    title: "اتفاقية البائع",
    description: "الشروط المطبقة على المحلات التي تبيع عبر ذهب.",
    sections: [
      { heading: "1. التحقق الإلزامي", body: ["يجب على المحل تقديم رخصة تجارية سارية والوثائق المطلوبة، ولا يمكنه نشر المنتجات أو استقبال الطلبات قبل موافقة المسؤول. يجوز لذهب تعليق المحل إذا انتهت صلاحية وثائقه أو تبيّن عدم صحتها."] },
      { heading: "2. المنتجات المسموح بها", body: ["لا يُسمح إلا بالذهب عيار 18 للمجوهرات الذهبية. يجب أن تكون الأوصاف (الوزن والمعدن والأحجار) دقيقة. لا تتضمن المنصة فئة مجوهرات الرجال."] },
      { heading: "3. التسعير", body: ["يحدد المحل بحرية سعر غرام الذهب والرسوم الإضافية والهوامش، وتبقى هذه العناصر خاصة: لا يرى المشترون إلا السعر النهائي. يُثبَّت سعر الطلب لحظة الشراء."] },
      { heading: "4. الطلبات", body: ["يجب على المحل قبول كل طلب أو رفضه في الأجل الذي تحدده المنصة، ثم تجهيزه وشحنه مع معلومات التتبّع. تُلغى الطلبات غير المقبولة في الأجل تلقائيًا ويُحرَّر المخزون."] },
      { heading: "5. العمولة", body: ["تقتطع ذهب عمولة على المبيعات المسلَّمة وفق النسبة المعروضة في لوحة البائع. [يُستكمل: شروط الفوترة والتسوية.]"] },
      { heading: "6. التقييمات", body: ["لا يمكن للمحلات تعديل التقييمات أو حذفها، لكن يمكنها الرد عليها علنًا. أي محاولة للتلاعب بالتقييمات تؤدي إلى التعليق."] },
    ],
  },
};

const ALL: Record<Locale, Record<PageSlug, InfoPage>> = { fr, en, ar };
export function getInfoPage(slug: PageSlug, locale: Locale): InfoPage {
  return ALL[locale][slug];
}
