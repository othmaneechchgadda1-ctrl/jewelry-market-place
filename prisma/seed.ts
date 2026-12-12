/**
 * DEVELOPMENT SEED DATA — ENTIRELY FICTIONAL.
 * All boutiques, people, products, prices, reviews and orders created here are
 * invented for demonstration. They are NOT real businesses or transactions.
 *
 * Run: npm run db:seed
 */
import "dotenv/config";
import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID, randomBytes } from "node:crypto";
import { PrismaClient, type Locale } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "../src/server/auth/password";
import { calculatePrice } from "../src/server/pricing/engine";
import { normalizeSearch, slugify } from "../src/lib/slug";
import { renderLogo, renderProductImage } from "./seed-images";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const STORAGE = path.resolve(process.env.STORAGE_LOCAL_DIR ?? "./storage");
const PASSWORD = "DemoPass2026";

/** Writes to local disk in development, or to the S3-compatible buckets when STORAGE_DRIVER="s3". */
async function put(zone: "public" | "private", key: string, data: Buffer) {
  if (process.env.STORAGE_DRIVER === "s3") {
    const { S3Client, PutObjectCommand } = await import("@aws-sdk/client-s3");
    const e = process.env;
    const client = new S3Client({
      region: e.S3_REGION || "auto", endpoint: e.S3_ENDPOINT || undefined, forcePathStyle: !!e.S3_ENDPOINT,
      credentials: e.S3_ACCESS_KEY_ID ? { accessKeyId: e.S3_ACCESS_KEY_ID, secretAccessKey: e.S3_SECRET_ACCESS_KEY ?? "" } : undefined,
    });
    const bucket = zone === "public" ? e.S3_BUCKET : e.S3_PRIVATE_BUCKET;
    if (!bucket) throw new Error(`S3 bucket for ${zone} files is not configured`);
    const type = key.endsWith(".pdf") ? "application/pdf" : key.endsWith(".png") ? "image/png" : "image/webp";
    await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: data, ContentType: type }));
    return key;
  }
  const f = path.join(STORAGE, zone, key);
  await fs.mkdir(path.dirname(f), { recursive: true });
  await fs.writeFile(f, data);
  return key;
}

type Tr = { fr: string; en: string; ar: string };
type CatDef = { slug: string; name: Tr; slugs: { fr: string; ar?: string }; kind: string; children?: CatDef[] };

const C = (slug: string, fr: string, en: string, ar: string, frSlug: string, kind: string, children?: CatDef[]): CatDef => ({ slug, name: { fr, en, ar }, slugs: { fr: frSlug }, kind, children });

// NOTE: no men's jewelry category, by platform rule.
const CATEGORIES: CatDef[] = [
  C("rings", "Bagues", "Rings", "خواتم", "bagues", "ring", [
    C("simple-rings", "Bagues simples", "Simple rings", "خواتم بسيطة", "bagues-simples", "ring"),
    C("engagement-rings", "Bagues de fiançailles", "Engagement rings", "خواتم الخطوبة", "bagues-de-fiancailles", "ring"),
    C("wedding-rings", "Alliances", "Wedding rings", "دبل الزواج", "alliances", "ring"),
    C("diamond-rings", "Bagues en diamant", "Diamond rings", "خواتم الألماس", "bagues-diamant", "ring"),
    C("gemstone-rings", "Bagues à pierres précieuses", "Gemstone rings", "خواتم بالأحجار الكريمة", "bagues-pierres-precieuses", "ring"),
  ]),
  C("bracelets", "Bracelets", "Bracelets", "أساور", "bracelets", "bracelet", [
    C("chain-bracelets", "Bracelets chaîne", "Chain bracelets", "أساور سلسلة", "bracelets-chaine", "bracelet"),
    C("solid-bracelets", "Joncs et bracelets rigides", "Solid bracelets", "أساور صلبة", "joncs", "bracelet"),
    C("gemstone-bracelets", "Bracelets à pierres", "Gemstone bracelets", "أساور بالأحجار", "bracelets-pierres", "bracelet"),
    C("traditional-bracelets", "Bracelets traditionnels", "Traditional bracelets", "أساور تقليدية", "bracelets-traditionnels", "bracelet"),
  ]),
  C("necklaces", "Colliers", "Necklaces", "قلادات", "colliers", "necklace", [
    C("gold-necklaces", "Colliers en or", "Gold necklaces", "قلادات ذهبية", "colliers-or", "necklace"),
    C("silver-necklaces", "Colliers en argent", "Silver necklaces", "قلادات فضية", "colliers-argent", "necklace"),
    C("name-necklaces", "Colliers prénom", "Name necklaces", "قلادات بالأسماء", "colliers-prenom", "necklace"),
    C("gemstone-necklaces", "Colliers à pierres", "Gemstone necklaces", "قلادات بالأحجار", "colliers-pierres", "necklace"),
    C("traditional-necklaces", "Colliers traditionnels", "Traditional necklaces", "قلادات تقليدية", "colliers-traditionnels", "necklace"),
  ]),
  C("earrings", "Boucles d'oreilles", "Earrings", "أقراط", "boucles-d-oreilles", "earrings", [
    C("stud-earrings", "Puces d'oreilles", "Stud earrings", "أقراط صغيرة", "puces", "earrings"),
    C("hoop-earrings", "Créoles", "Hoop earrings", "أقراط حلقية", "creoles", "earrings"),
    C("drop-earrings", "Pendants d'oreilles", "Drop earrings", "أقراط متدلية", "pendants-d-oreilles", "earrings"),
    C("traditional-earrings", "Boucles traditionnelles", "Traditional earrings", "أقراط تقليدية", "boucles-traditionnelles", "earrings"),
  ]),
  C("pendants", "Pendentifs", "Pendants", "دلايات", "pendentifs", "pendant"),
  C("chains", "Chaînes", "Chains", "سلاسل", "chaines", "chain"),
  C("jewelry-sets", "Parures", "Jewelry sets", "أطقم مجوهرات", "parures", "set", [
    C("necklace-earring-sets", "Parures collier et boucles", "Necklace and earring sets", "أطقم قلادة وأقراط", "parures-collier-boucles", "set"),
    C("wedding-sets", "Parures de mariage", "Wedding sets", "أطقم الأعراس", "parures-mariage", "set"),
    C("traditional-sets", "Parures traditionnelles", "Traditional sets", "أطقم تقليدية", "parures-traditionnelles", "set"),
  ]),
  C("wedding-jewelry", "Bijoux de mariage", "Wedding jewelry", "مجوهرات الأعراس", "bijoux-de-mariage", "set"),
  C("childrens-jewelry", "Bijoux pour enfants", "Children's jewelry", "مجوهرات الأطفال", "bijoux-enfants", "pendant"),
  C("amazigh-jewelry", "Bijoux amazighs", "Amazigh jewelry", "مجوهرات أمازيغية", "bijoux-amazighs", "amazigh"),
  C("custom-jewelry", "Bijoux sur mesure", "Custom jewelry", "مجوهرات حسب الطلب", "bijoux-sur-mesure", "ring"),
];

const COLLECTIONS: { slug: string; name: Tr; desc: Tr }[] = [
  { slug: "wedding", name: { fr: "Collection mariage", en: "Wedding collection", ar: "مجموعة الأعراس" }, desc: { fr: "Fiançailles, alliances et parures.", en: "Engagement, wedding bands and sets.", ar: "الخطوبة والدبل والأطقم." } },
  { slug: "handmade", name: { fr: "Fait main", en: "Handmade", ar: "صناعة يدوية" }, desc: { fr: "Pièces façonnées à la main.", en: "Pieces crafted by hand.", ar: "قطع مصنوعة يدوياً." } },
  { slug: "traditional-moroccan", name: { fr: "Tradition marocaine", en: "Traditional Moroccan", ar: "التراث المغربي" }, desc: { fr: "L'héritage des artisans du Royaume.", en: "The heritage of the Kingdom's artisans.", ar: "إرث صناع المملكة." } },
  { slug: "luxury", name: { fr: "Haute joaillerie", en: "Luxury jewelry", ar: "مجوهرات فاخرة" }, desc: { fr: "Pièces d'exception.", en: "Exceptional pieces.", ar: "قطع استثنائية." } },
];

const METALS = [
  { code: "GOLD_18K", isGold: true, purity: "18K", name: { fr: "Or 18 carats", en: "18K gold", ar: "ذهب عيار 18" } },
  { code: "SILVER_925", isGold: false, purity: "925", name: { fr: "Argent 925", en: "Sterling silver 925", ar: "فضة 925" } },
  { code: "PLATINUM_950", isGold: false, purity: "950", name: { fr: "Platine 950", en: "Platinum 950", ar: "بلاتين 950" } },
  { code: "GOLD_PLATED", isGold: false, purity: null, name: { fr: "Plaqué or", en: "Gold-plated", ar: "مطلي بالذهب" } },
];

const STONES: { code: string; name: Tr }[] = [
  { code: "DIAMOND", name: { fr: "Diamant", en: "Diamond", ar: "ألماس" } },
  { code: "ZIRCON", name: { fr: "Zircon", en: "Zircon", ar: "زركون" } },
  { code: "EMERALD", name: { fr: "Émeraude", en: "Emerald", ar: "زمرد" } },
  { code: "RUBY", name: { fr: "Rubis", en: "Ruby", ar: "ياقوت أحمر" } },
  { code: "SAPPHIRE", name: { fr: "Saphir", en: "Sapphire", ar: "ياقوت أزرق" } },
  { code: "PEARL", name: { fr: "Perle", en: "Pearl", ar: "لؤلؤ" } },
  { code: "AMBER", name: { fr: "Ambre", en: "Amber", ar: "كهرمان" } },
  { code: "CORAL", name: { fr: "Corail", en: "Coral", ar: "مرجان" } },
  { code: "TURQUOISE", name: { fr: "Turquoise", en: "Turquoise", ar: "فيروز" } },
];

type BoutiqueDef = {
  key: string; owner: string; email: string; name: string; city: string; address: string; status: "APPROVED" | "PENDING_VERIFICATION" | "DRAFT";
  prices: Record<string, string>; rule: { name: string; config: object }; rounding: "CENTIME" | "DIRHAM" | "TEN_DIRHAMS"; delivery: string; freeFrom?: string;
  description: Tr;
};

const BOUTIQUES: BoutiqueDef[] = [
  {
    key: "atlas", owner: "Yasmine Démo", email: "seller1@dahab.test", name: "Maison Atlas (démo)", city: "Casablanca", address: "12 rue fictive, Maârif (adresse de démonstration)", status: "APPROVED",
    prices: { GOLD_18K: "650", SILVER_925: "12" }, rule: { name: "40 MAD / g", config: { method: "FIXED_PER_GRAM", amountPerGram: "40" } }, rounding: "DIRHAM", delivery: "40", freeFrom: "3000",
    description: { fr: "Boutique fictive de démonstration. Or 18 carats et créations contemporaines.", en: "Fictional demo boutique. 18K gold and contemporary designs.", ar: "محل وهمي للعرض. ذهب عيار 18 وتصاميم معاصرة." },
  },
  {
    key: "medina", owner: "Karim Démo", email: "seller2@dahab.test", name: "Bijouterie Médina (démo)", city: "Fès", address: "Derb fictif 7, Médina (adresse de démonstration)", status: "APPROVED",
    prices: { GOLD_18K: "680", SILVER_925: "13", PLATINUM_950: "420" },
    rule: { name: "Tranches", config: { method: "WEIGHT_TRANCHES", tranches: [{ minGrams: "0", maxGrams: "5", amountPerGram: "60" }, { minGrams: "5", maxGrams: "10", amountPerGram: "45" }, { minGrams: "10", maxGrams: null, amountPerGram: "30" }] } },
    rounding: "TEN_DIRHAMS", delivery: "35",
    description: { fr: "Boutique fictive de démonstration. Savoir-faire traditionnel fassi.", en: "Fictional demo boutique. Traditional Fez craftsmanship.", ar: "محل وهمي للعرض. حرفية فاسية تقليدية." },
  },
  {
    key: "palmeraie", owner: "Salma Démo", email: "seller3@dahab.test", name: "Atelier Palmeraie (démo)", city: "Marrakech", address: "Avenue fictive 3, Guéliz (adresse de démonstration)", status: "APPROVED",
    prices: { GOLD_18K: "640", SILVER_925: "12.5", GOLD_PLATED: "4" }, rule: { name: "8 % métal + intermédiaire", config: { method: "PERCENTAGE", percent: "8", base: "METAL_PLUS_MIDDLEMAN" } }, rounding: "DIRHAM", delivery: "45", freeFrom: "2500",
    description: { fr: "Boutique fictive de démonstration. Bijoux de mariage et parures.", en: "Fictional demo boutique. Wedding jewelry and sets.", ar: "محل وهمي للعرض. مجوهرات الأعراس والأطقم." },
  },
  {
    key: "souss", owner: "Idir Démo", email: "seller4@dahab.test", name: "Argent du Souss (démo)", city: "Tiznit", address: "Place fictive, centre (adresse de démonstration)", status: "APPROVED",
    prices: { GOLD_18K: "660", SILVER_925: "11" }, rule: { name: "250 MAD / pièce", config: { method: "FIXED_PER_PRODUCT", amount: "250" } }, rounding: "DIRHAM", delivery: "30",
    description: { fr: "Boutique fictive de démonstration. Bijoux amazighs en argent.", en: "Fictional demo boutique. Amazigh silver jewelry.", ar: "محل وهمي للعرض. مجوهرات أمازيغية من الفضة." },
  },
  {
    key: "rabat", owner: "Nadia Démo", email: "seller5@dahab.test", name: "Joaillerie Océan (démo)", city: "Rabat", address: "Rue fictive 9, Agdal (adresse de démonstration)", status: "PENDING_VERIFICATION",
    prices: { GOLD_18K: "670" }, rule: { name: "35 MAD / g", config: { method: "FIXED_PER_GRAM", amountPerGram: "35" } }, rounding: "DIRHAM", delivery: "40",
    description: { fr: "Boutique fictive en attente de vérification.", en: "Fictional boutique awaiting verification.", ar: "محل وهمي في انتظار التوثيق." },
  },
];

type ProductDef = {
  b: string; cat: string; metal: string; title: Tr; desc: Tr; total: string; pricing?: string; middleman: string; stones?: [string, number, string, string?][];
  qty: number; collections?: string[]; override?: string; custom?: object; days: number; variant?: number;
};
const T = (fr: string, en: string, ar: string): Tr => ({ fr, en, ar });

const PRODUCTS: ProductDef[] = [
  { b: "atlas", cat: "engagement-rings", metal: "GOLD_18K", title: T("Solitaire Lumière", "Lumière solitaire ring", "خاتم سوليتير لوميير"), desc: T("Solitaire en or 18 carats serti d'un diamant central, monture épurée à quatre griffes.", "18K gold solitaire set with a central diamond in a refined four-prong setting.", "خاتم سوليتير من ذهب عيار 18 مرصع بألماسة مركزية بتركيبة أنيقة بأربعة مخالب."), total: "3.4", pricing: "3.2", middleman: "25", stones: [["DIAMOND", 1, "1800", "0.30"]], qty: 3, collections: ["wedding", "luxury"], days: 2 },
  { b: "atlas", cat: "wedding-rings", metal: "GOLD_18K", title: T("Alliance Éternité", "Eternity wedding band", "دبلة الخلود"), desc: T("Alliance classique en or 18 carats, finition polie miroir, confort intérieur arrondi.", "Classic 18K gold wedding band with a mirror polish and comfort-fit interior.", "دبلة كلاسيكية من ذهب عيار 18 بلمسة لامعة وتصميم داخلي مريح."), total: "4.5", middleman: "20", qty: 10, collections: ["wedding"], days: 5 },
  { b: "atlas", cat: "diamond-rings", metal: "GOLD_18K", title: T("Bague Constellation", "Constellation ring", "خاتم كونستيلاسيون"), desc: T("Un diamant central entouré de huit zircons, comme une constellation en or 18 carats.", "A central diamond surrounded by eight zircons, like a constellation in 18K gold.", "ألماسة مركزية تحيط بها ثماني أحجار زركون كأنها كوكبة من ذهب عيار 18."), total: "5.2", pricing: "4.8", middleman: "30", stones: [["DIAMOND", 1, "1500", "0.20"], ["ZIRCON", 8, "12.5"]], qty: 2, collections: ["luxury"], days: 1 },
  { b: "atlas", cat: "gold-necklaces", metal: "GOLD_18K", title: T("Collier Riviera", "Riviera necklace", "قلادة ريفييرا"), desc: T("Collier fin en or 18 carats avec pendentif goutte, idéal au quotidien.", "Fine 18K gold necklace with a teardrop pendant, perfect for every day.", "قلادة رفيعة من ذهب عيار 18 مع دلاية على شكل قطرة، مثالية للاستعمال اليومي."), total: "6", middleman: "25", qty: 4, days: 8 },
  { b: "atlas", cat: "hoop-earrings", metal: "GOLD_18K", title: T("Créoles Soleil", "Soleil hoop earrings", "أقراط سوليي الحلقية"), desc: T("Créoles en or 18 carats, légères et lumineuses.", "Light, luminous 18K gold hoop earrings.", "أقراط حلقية من ذهب عيار 18 خفيفة ولامعة."), total: "3.1", middleman: "22", qty: 6, days: 12, variant: 1 },
  { b: "atlas", cat: "name-necklaces", metal: "SILVER_925", title: T("Collier prénom personnalisé", "Personalised name necklace", "قلادة بالاسم حسب الطلب"), desc: T("Collier prénom en argent 925, lettres latines ou arabes.", "Sterling silver name necklace in Latin or Arabic letters.", "قلادة بالاسم من فضة 925 بحروف لاتينية أو عربية."), total: "5", middleman: "3", qty: 20, custom: { method: "FIXED_PER_PRODUCT", amount: "150" }, days: 20 },
  { b: "atlas", cat: "chains", metal: "GOLD_18K", title: T("Chaîne maille forçat", "Cable chain", "سلسلة فورسا"), desc: T("Chaîne maille forçat en or 18 carats, 45 cm.", "18K gold cable chain, 45 cm.", "سلسلة من ذهب عيار 18 بطول 45 سم."), total: "7.5", middleman: "20", qty: 5, days: 30 },
  { b: "atlas", cat: "stud-earrings", metal: "GOLD_18K", title: T("Puces Perle d'or", "Golden pearl studs", "أقراط اللؤلؤ الذهبية"), desc: T("Puces en or 18 carats ornées de perles de culture.", "18K gold studs with cultured pearls.", "أقراط صغيرة من ذهب عيار 18 مزينة باللؤلؤ المستزرع."), total: "2.2", pricing: "1.8", middleman: "25", stones: [["PEARL", 2, "90"]], qty: 8, override: "1990", days: 3 },

  { b: "medina", cat: "traditional-bracelets", metal: "GOLD_18K", title: T("Bracelet fassi ciselé", "Engraved Fassi bracelet", "سوار فاسي منقوش"), desc: T("Bracelet traditionnel en or 18 carats, ciselé à la main selon les motifs de Fès.", "Traditional 18K gold bracelet hand-engraved with Fez motifs.", "سوار تقليدي من ذهب عيار 18 منقوش يدوياً بزخارف فاسية."), total: "14.5", middleman: "28", qty: 2, collections: ["traditional-moroccan", "handmade"], days: 4 },
  { b: "medina", cat: "solid-bracelets", metal: "GOLD_18K", title: T("Jonc Médina", "Médina bangle", "دملج المدينة"), desc: T("Jonc rigide en or 18 carats au poli satiné.", "Solid 18K gold bangle with a satin finish.", "دملج صلب من ذهب عيار 18 بلمسة ساتان."), total: "9.2", middleman: "25", qty: 3, days: 6 },
  { b: "medina", cat: "traditional-necklaces", metal: "GOLD_18K", title: T("Lebba de mariée", "Bridal lebba necklace", "لبة العروس"), desc: T("Collier lebba en or 18 carats serti d'émeraudes, pièce maîtresse du trousseau.", "18K gold lebba necklace set with emeralds, the centrepiece of a bridal trousseau.", "لبة من ذهب عيار 18 مرصعة بالزمرد، قطعة أساسية في جهاز العروس."), total: "38", pricing: "34", middleman: "30", stones: [["EMERALD", 7, "450", "2.1"]], qty: 1, collections: ["wedding", "traditional-moroccan", "luxury"], days: 9 },
  { b: "medina", cat: "wedding-sets", metal: "GOLD_18K", title: T("Parure Lalla", "Lalla wedding set", "طقم لالة"), desc: T("Parure collier et boucles en or 18 carats sertie de rubis.", "18K gold necklace and earring set with rubies.", "طقم قلادة وأقراط من ذهب عيار 18 مرصع بالياقوت."), total: "26", pricing: "24", middleman: "28", stones: [["RUBY", 5, "380"]], qty: 1, collections: ["wedding", "luxury"], days: 15 },
  { b: "medina", cat: "simple-rings", metal: "PLATINUM_950", title: T("Bague platine Sobre", "Sobre platinum ring", "خاتم سوبر من البلاتين"), desc: T("Anneau en platine 950, ligne pure et intemporelle.", "Platinum 950 band with a pure, timeless line.", "خاتم من البلاتين 950 بخط بسيط وخالد."), total: "6.8", middleman: "15", qty: 4, days: 18 },
  { b: "medina", cat: "silver-necklaces", metal: "SILVER_925", title: T("Collier Zellige", "Zellige necklace", "قلادة الزليج"), desc: T("Pendentif motif zellige en argent 925.", "Sterling silver pendant with a zellige pattern.", "دلاية بزخرفة الزليج من فضة 925."), total: "12", middleman: "4", qty: 9, collections: ["traditional-moroccan"], days: 22 },
  { b: "medina", cat: "pendants", metal: "GOLD_18K", title: T("Pendentif Khamsa", "Khamsa pendant", "دلاية الخميسة"), desc: T("Pendentif main de Fatma en or 18 carats, serti d'un saphir.", "18K gold hand-of-Fatima pendant set with a sapphire.", "دلاية خميسة من ذهب عيار 18 مرصعة بياقوت أزرق."), total: "4.1", pricing: "3.9", middleman: "25", stones: [["SAPPHIRE", 1, "520"]], qty: 5, days: 1 },
  { b: "medina", cat: "custom-jewelry", metal: "GOLD_18K", title: T("Chevalière sur mesure", "Custom signet ring", "خاتم بالختم حسب الطلب"), desc: T("Chevalière en or 18 carats gravée à vos initiales (délai 3 semaines).", "18K gold signet ring engraved with your initials (3-week lead time).", "خاتم بالختم من ذهب عيار 18 منقوش بالأحرف الأولى (مدة الإنجاز 3 أسابيع)."), total: "11", middleman: "30", qty: 3, collections: ["handmade"], days: 40 },

  { b: "palmeraie", cat: "engagement-rings", metal: "GOLD_18K", title: T("Bague Oasis", "Oasis ring", "خاتم الواحة"), desc: T("Bague de fiançailles en or 18 carats sertie d'une émeraude et de zircons.", "18K gold engagement ring set with an emerald and zircons.", "خاتم خطوبة من ذهب عيار 18 مرصع بزمردة وأحجار زركون."), total: "3.9", pricing: "3.6", middleman: "25", stones: [["EMERALD", 1, "900"], ["ZIRCON", 6, "15"]], qty: 3, collections: ["wedding"], days: 3 },
  { b: "palmeraie", cat: "necklace-earring-sets", metal: "GOLD_18K", title: T("Parure Palmeraie", "Palmeraie set", "طقم النخيل"), desc: T("Collier et boucles en or 18 carats inspirés des palmiers de Marrakech.", "18K gold necklace and earrings inspired by Marrakech's palm groves.", "قلادة وأقراط من ذهب عيار 18 مستوحاة من نخيل مراكش."), total: "16", middleman: "26", qty: 2, collections: ["wedding"], days: 7 },
  { b: "palmeraie", cat: "drop-earrings", metal: "GOLD_18K", title: T("Pendants Rosée", "Rosée drop earrings", "أقراط الندى المتدلية"), desc: T("Pendants d'oreilles en or 18 carats ornés de rubis.", "18K gold drop earrings with rubies.", "أقراط متدلية من ذهب عيار 18 مزينة بالياقوت."), total: "4.6", pricing: "4.2", middleman: "24", stones: [["RUBY", 2, "300"]], qty: 4, days: 11 },
  { b: "palmeraie", cat: "chain-bracelets", metal: "GOLD_PLATED", title: T("Bracelet chaîne plaqué or", "Gold-plated chain bracelet", "سوار سلسلة مطلي بالذهب"), desc: T("Bracelet chaîne en laiton plaqué or, réglable.", "Adjustable gold-plated brass chain bracelet.", "سوار سلسلة من النحاس المطلي بالذهب، قابل للتعديل."), total: "6", middleman: "1", qty: 25, days: 14, variant: 1, custom: { method: "FIXED_PER_PRODUCT", amount: "120" } },
  { b: "palmeraie", cat: "childrens-jewelry", metal: "GOLD_18K", title: T("Médaille de naissance", "Birth medal", "ميدالية الولادة"), desc: T("Médaille en or 18 carats gravable, pour les tout-petits.", "Engravable 18K gold medal for little ones.", "ميدالية من ذهب عيار 18 قابلة للنقش للصغار."), total: "1.8", middleman: "25", qty: 10, days: 25 },
  { b: "palmeraie", cat: "wedding-jewelry", metal: "GOLD_18K", title: T("Diadème de mariée", "Bridal tiara", "تاج العروس"), desc: T("Diadème en or 18 carats serti de perles et zircons.", "18K gold tiara set with pearls and zircons.", "تاج من ذهب عيار 18 مرصع باللؤلؤ والزركون."), total: "22", pricing: "19", middleman: "28", stones: [["PEARL", 12, "60"], ["ZIRCON", 30, "10"]], qty: 1, collections: ["wedding", "luxury"], days: 6 },
  { b: "palmeraie", cat: "gemstone-rings", metal: "SILVER_925", title: T("Bague Saphir argent", "Silver sapphire ring", "خاتم فضي بالياقوت الأزرق"), desc: T("Bague en argent 925 sertie d'un saphir.", "Sterling silver ring set with a sapphire.", "خاتم من فضة 925 مرصع بياقوت أزرق."), total: "4.2", pricing: "3.8", middleman: "3", stones: [["SAPPHIRE", 1, "350"]], qty: 6, days: 35 },

  { b: "souss", cat: "amazigh-jewelry", metal: "SILVER_925", title: T("Tizerzai amazighe", "Amazigh tizerzai fibula", "تيزرزاي أمازيغية"), desc: T("Fibule traditionnelle amazighe en argent, émail et corail.", "Traditional Amazigh silver fibula with enamel and coral.", "خلالة أمازيغية تقليدية من الفضة بالمينا والمرجان."), total: "48", pricing: "45", middleman: "3", stones: [["CORAL", 6, "40"]], qty: 2, collections: ["traditional-moroccan", "handmade"], days: 2 },
  { b: "souss", cat: "traditional-bracelets", metal: "SILVER_925", title: T("Bracelet Tiznit", "Tiznit bracelet", "سوار تيزنيت"), desc: T("Bracelet en argent ciselé à Tiznit, motifs géométriques.", "Silver bracelet engraved in Tiznit with geometric motifs.", "سوار فضي منقوش في تيزنيت بزخارف هندسية."), total: "32", middleman: "2.5", qty: 4, collections: ["traditional-moroccan", "handmade"], days: 5 },
  { b: "souss", cat: "traditional-earrings", metal: "SILVER_925", title: T("Boucles Anti-Atlas", "Anti-Atlas earrings", "أقراط الأطلس الصغير"), desc: T("Boucles d'oreilles en argent ornées d'ambre.", "Silver earrings adorned with amber.", "أقراط فضية مزينة بالكهرمان."), total: "14", pricing: "12", middleman: "2.5", stones: [["AMBER", 2, "65"]], qty: 5, collections: ["traditional-moroccan"], days: 10 },
  { b: "souss", cat: "traditional-sets", metal: "SILVER_925", title: T("Parure berbère turquoise", "Berber turquoise set", "طقم أمازيغي بالفيروز"), desc: T("Parure collier et boucles en argent sertie de turquoises.", "Silver necklace and earring set with turquoise.", "طقم قلادة وأقراط فضي مرصع بالفيروز."), total: "58", pricing: "52", middleman: "3", stones: [["TURQUOISE", 9, "45"]], qty: 1, collections: ["traditional-moroccan", "handmade"], days: 13 },
  { b: "souss", cat: "gemstone-necklaces", metal: "GOLD_18K", title: T("Collier ambre et or", "Amber and gold necklace", "قلادة الكهرمان والذهب"), desc: T("Collier en or 18 carats avec perles d'ambre.", "18K gold necklace with amber beads.", "قلادة من ذهب عيار 18 بحبات الكهرمان."), total: "9", pricing: "6.5", middleman: "26", stones: [["AMBER", 5, "70"]], qty: 2, days: 17 },
  { b: "souss", cat: "gemstone-bracelets", metal: "SILVER_925", title: T("Bracelet corail", "Coral bracelet", "سوار المرجان"), desc: T("Bracelet en argent et corail, fait main.", "Handmade silver and coral bracelet.", "سوار من الفضة والمرجان، صناعة يدوية."), total: "18", pricing: "15", middleman: "2.5", stones: [["CORAL", 10, "25"]], qty: 0, days: 45, variant: 1 },
  { b: "rabat", cat: "rings", metal: "GOLD_18K", title: T("Bague brouillon", "Draft ring", "خاتم مسودة"), desc: T("Brouillon non publié d'une boutique en attente de vérification.", "Unpublished draft from a boutique awaiting verification.", "مسودة غير منشورة لمحل في انتظار التوثيق."), total: "3", middleman: "20", qty: 1, days: 1 },
];

const catKind = new Map<string, string>();

async function main() {
  // Safe to run on every deploy: never seeds a database that already has users.
  if ((await db.user.count()) > 0) {
    console.log("Database already has data; seed skipped.");
    return;
  }
  console.log("Seeding FICTIONAL development data…");
  await db.platformSetting.createMany({
    data: [
      { key: "ratingWeights", value: { marketplace: 70, google: 30 } },
      { key: "defaultCommissionPercent", value: "5" },
      { key: "orderExpiryHours", value: 72 },
      { key: "vatPercent", value: "20" },
      { key: "requireProductReview", value: false },
    ],
    skipDuplicates: true,
  });

  // Metals
  const metalIds: Record<string, string> = {};
  for (const [i, m] of METALS.entries()) {
    const row = await db.metal.upsert({ where: { code: m.code }, create: { code: m.code, isGold: m.isGold, purity: m.purity, position: i }, update: {} });
    for (const l of ["fr", "en", "ar"] as const) await db.metalTranslation.upsert({ where: { metalId_locale: { metalId: row.id, locale: l } }, create: { metalId: row.id, locale: l, name: m.name[l] }, update: { name: m.name[l] } });
    metalIds[m.code] = row.id;
  }
  const stoneIds: Record<string, string> = {};
  for (const s of STONES) {
    const row = await db.stoneType.upsert({ where: { code: s.code }, create: { code: s.code }, update: {} });
    for (const l of ["fr", "en", "ar"] as const) await db.stoneTypeTranslation.upsert({ where: { stoneTypeId_locale: { stoneTypeId: row.id, locale: l } }, create: { stoneTypeId: row.id, locale: l, name: s.name[l] }, update: { name: s.name[l] } });
    stoneIds[s.code] = row.id;
  }

  // Categories (with generated images)
  const catIds: Record<string, string> = {};
  async function upsertCat(c: CatDef, parentId: string | null, position: number) {
    catKind.set(c.slug, c.kind);
    const img = await put("public", `categories/${c.slug}.webp`, await renderProductImage(c.kind, c.slug.includes("silver") || c.slug.includes("amazigh") ? "SILVER_925" : "GOLD_18K", c.slug.includes("gem") || c.slug.includes("diamond") ? "EMERALD" : c.kind === "amazigh" ? "CORAL" : "NONE", position));
    const row = await db.category.upsert({ where: { slug: c.slug }, create: { slug: c.slug, parentId, position, imageKey: img }, update: { parentId, position, imageKey: img } });
    const slugs: Record<Locale, string> = { fr: c.slugs.fr, en: c.slug, ar: c.slugs.ar ?? c.slug };
    for (const l of ["fr", "en", "ar"] as const) {
      await db.categoryTranslation.upsert({ where: { categoryId_locale: { categoryId: row.id, locale: l } }, create: { categoryId: row.id, locale: l, name: c.name[l], slug: slugs[l] }, update: { name: c.name[l], slug: slugs[l] } });
    }
    catIds[c.slug] = row.id;
    for (const [i, ch] of (c.children ?? []).entries()) await upsertCat(ch, row.id, i);
  }
  for (const [i, c] of CATEGORIES.entries()) await upsertCat(c, null, i);

  const colIds: Record<string, string> = {};
  for (const [i, c] of COLLECTIONS.entries()) {
    const row = await db.collection.upsert({ where: { slug: c.slug }, create: { slug: c.slug, position: i }, update: {} });
    for (const l of ["fr", "en", "ar"] as const) await db.collectionTranslation.upsert({ where: { collectionId_locale: { collectionId: row.id, locale: l } }, create: { collectionId: row.id, locale: l, name: c.name[l], description: c.desc[l] }, update: {} });
    colIds[c.slug] = row.id;
  }

  for (const [code, price] of [["BASIC", "0"], ["PROFESSIONAL", "299"], ["PREMIUM", "799"]] as const) {
    await db.subscriptionPlan.upsert({ where: { code }, create: { code, monthlyPrice: price, features: { note: "Prepared plan — not sold until billing is implemented" }, isActive: false }, update: {} });
  }

  // Users
  const pw = await hashPassword(PASSWORD);
  const admin = await db.user.upsert({ where: { email: "admin@dahab.test" }, create: { name: "Admin Démo", email: "admin@dahab.test", phone: "+212600000000", passwordHash: pw, role: "ADMIN", emailVerifiedAt: new Date() }, update: {} });
  const buyers = [];
  for (const [i, n] of ["Amina Démo", "Omar Démo", "Leila Démo"].entries()) {
    buyers.push(await db.user.upsert({ where: { email: `buyer${i + 1}@dahab.test` }, create: { name: n, email: `buyer${i + 1}@dahab.test`, phone: `+21266100000${i}`, passwordHash: pw, role: "BUYER", emailVerifiedAt: new Date(), preferredLocale: (["fr", "en", "ar"] as const)[i] }, update: {} }));
  }
  for (const b of buyers) {
    if (!(await db.address.count({ where: { userId: b.id } }))) {
      await db.address.create({ data: { userId: b.id, label: "Maison", fullName: b.name, phone: b.phone!, line1: "Adresse fictive de démonstration", city: "Casablanca", isDefault: true } });
    }
  }

  // Boutiques
  const boutiqueIds: Record<string, string> = {};
  const fakePdf = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n% FICTIONAL DEMO DOCUMENT — NOT A REAL LICENCE\n");
  for (const [i, def] of BOUTIQUES.entries()) {
    const owner = await db.user.upsert({ where: { email: def.email }, create: { name: def.owner, email: def.email, phone: `+21266200000${i}`, passwordHash: pw, role: "SELLER", emailVerifiedAt: new Date() }, update: {} });
    const existing = await db.boutique.findUnique({ where: { ownerId: owner.id } });
    if (existing) { boutiqueIds[def.key] = existing.id; continue; }
    const logo = await put("public", `logos/${def.key}.webp`, await renderLogo(def.name.split(" ").filter((w) => /^[A-ZÀ-Ü]/.test(w)).slice(0, 2).map((w) => w[0]).join(""), i));
    const b = await db.boutique.create({
      data: {
        ownerId: owner.id, name: def.name, slug: slugify(def.name), description: def.description.fr, city: def.city, address: def.address, phone: `+2125220000${i}0`,
        legalName: `${def.name} SARL (fictive)`, businessRegistration: `RC-DEMO-${1000 + i}`, status: def.status, logoKey: logo, priceRounding: def.rounding, deliveryFee: def.delivery,
        freeDeliveryThreshold: def.freeFrom ?? null, submittedAt: def.status !== "DRAFT" ? new Date(Date.now() - 20 * 86400_000) : null,
        verifiedAt: def.status === "APPROVED" ? new Date(Date.now() - 15 * 86400_000) : null, isFeatured: i < 3,
        translations: { create: (["fr", "en", "ar"] as const).map((l) => ({ locale: l, description: def.description[l] })) },
      },
    });
    boutiqueIds[def.key] = b.id;
    for (const [type, name] of [["STORE_LICENCE", "patente-demo.pdf"], ["IDENTITY_DOCUMENT", "cin-demo.pdf"]] as const) {
      const key = await put("private", `verification/${b.id}/${randomUUID()}.pdf`, fakePdf);
      await db.verificationDocument.create({
        data: { boutiqueId: b.id, type, storageKey: key, originalName: name, mimeType: "application/pdf", sizeBytes: fakePdf.length, sha256: "demo", status: def.status === "APPROVED" ? "ACCEPTED" : "PENDING", reviewedById: def.status === "APPROVED" ? admin.id : null, reviewedAt: def.status === "APPROVED" ? new Date() : null },
      });
    }
    await db.verificationReview.create({ data: { boutiqueId: b.id, actorId: owner.id, decision: "SUBMITTED", fromStatus: "DRAFT", toStatus: "PENDING_VERIFICATION" } });
    if (def.status === "APPROVED") await db.verificationReview.create({ data: { boutiqueId: b.id, actorId: admin.id, decision: "APPROVED", reason: "Documents de démonstration acceptés", fromStatus: "PENDING_VERIFICATION", toStatus: "APPROVED" } });
    for (const [code, price] of Object.entries(def.prices)) {
      await db.boutiqueMetalPrice.create({ data: { boutiqueId: b.id, metalId: metalIds[code], pricePerGram: price } });
      await db.metalPriceUpdate.create({ data: { boutiqueId: b.id, metalId: metalIds[code], previousPrice: null, newPrice: price, affectedCount: 0, actorId: owner.id } });
    }
    await db.pricingRule.create({ data: { boutiqueId: b.id, name: def.rule.name, method: (def.rule.config as { method: never }).method, config: def.rule.config, isDefault: true } });
  }

  // Products
  if ((await db.product.count()) === 0) {
    for (const [i, p] of PRODUCTS.entries()) {
      const bDef = BOUTIQUES.find((b) => b.key === p.b)!;
      const boutiqueId = boutiqueIds[p.b];
      const rule = await db.pricingRule.findFirstOrThrow({ where: { boutiqueId, isDefault: true } });
      const pricingWeight = p.pricing ?? p.total;
      const stones = (p.stones ?? []).map(([code, quantity, unitValue, carat]) => ({ code, quantity, unitValue, carat }));
      const breakdown = calculatePrice({
        metalCode: p.metal, metalPricePerGram: bDef.prices[p.metal] ?? null, pricingWeight, middlemanPerGram: p.middleman,
        stones: stones.map((s) => ({ quantity: s.quantity, unitValue: s.unitValue })), categoryId: catIds[p.cat],
        margin: (p.custom ?? rule.config) as never, priceOverride: p.override ?? null, rounding: bDef.rounding,
      });
      const kind = catKind.get(p.cat) ?? "ring";
      const firstStone = stones[0]?.code ?? "NONE";
      const imageKeys: string[] = [];
      for (let v = 0; v < 3; v++) imageKeys.push(await put("public", `products/${boutiqueId}/${randomUUID()}.webp`, await renderProductImage(kind, p.metal, firstStone, (p.variant ?? 0) + v * 2)));
      const published = bDef.status === "APPROVED";
      const publishedAt = new Date(Date.now() - p.days * 86400_000);
      const prod = await db.product.create({
        data: {
          boutiqueId, categoryId: catIds[p.cat], metalId: metalIds[p.metal], slug: `${slugify(p.title.fr)}-${randomBytes(3).toString("hex")}`, sourceLocale: "fr",
          sku: `DEMO-${p.b.toUpperCase().slice(0, 3)}-${String(i + 1).padStart(3, "0")}`,
          totalWeight: p.total, pricingWeight, middlemanPerGram: p.middleman, marginSource: p.custom ? "CUSTOM" : "RULE", pricingRuleId: p.custom ? null : rule.id,
          marginMethod: p.custom ? (p.custom as { method: never }).method : null, marginConfig: p.custom ?? undefined, priceOverride: p.override ?? null,
          finalPrice: breakdown.finalPrice, pricingBreakdown: breakdown as never, quantityAvailable: p.qty, stockStatus: p.qty > 0 ? "IN_STOCK" : "OUT_OF_STOCK",
          status: published ? "PUBLISHED" : "DRAFT", publishedAt: published ? publishedAt : null, createdAt: publishedAt,
          isFeatured: i % 4 === 0, specs: [{ key: "Finition", value: "Polie" }],
          translations: { create: (["fr", "en", "ar"] as const).map((l) => ({ locale: l, title: p.title[l], description: p.desc[l] })) },
          images: { create: imageKeys.map((k, pos) => ({ storageKey: k, position: pos, isMain: pos === 0, width: 800, height: 800 })) },
          stones: { create: stones.map((s) => ({ stoneTypeId: stoneIds[s.code], quantity: s.quantity, unitValue: s.unitValue, caratWeight: s.carat ?? null, certification: s.code === "DIAMOND" ? "Certificat démo (fictif)" : null })) },
          collections: { create: (p.collections ?? []).map((c) => ({ collectionId: colIds[c] })) },
        },
        include: { translations: true },
      });
      await db.inventoryAdjustment.create({ data: { productId: prod.id, type: "INITIAL", delta: p.qty, reason: "seed" } });
      await db.priceHistory.create({ data: { boutiqueId, productId: prod.id, newPrice: breakdown.finalPrice, reason: "PRODUCT_CREATED" } });
      // search document
      const cat = await db.category.findUniqueOrThrow({ where: { id: catIds[p.cat] }, include: { translations: true, parent: { include: { translations: true } } } });
      const parts = [
        ...Object.values(p.title), ...Object.values(p.desc), bDef.name, bDef.city, ...cat.translations.map((t) => t.name), ...(cat.parent?.translations.map((t) => t.name) ?? []),
        ...Object.values(METALS.find((m) => m.code === p.metal)!.name), ...stones.flatMap((s) => Object.values(STONES.find((x) => x.code === s.code)!.name)),
        ...(p.collections ?? []).flatMap((c) => Object.values(COLLECTIONS.find((x) => x.slug === c)!.name)),
      ];
      await db.product.update({ where: { id: prod.id }, data: { searchText: normalizeSearch(parts.join(" | ")) } });
    }
    for (const [key, id] of Object.entries(boutiqueIds)) {
      const n = await db.product.count({ where: { boutiqueId: id, status: "PUBLISHED" } });
      await db.boutique.update({ where: { id }, data: { publishedProductCount: n } });
      void key;
    }
  }


  // ───────── Fictional order history, reviews and analytics (for dashboards) ─────────
  if ((await db.order.count()) === 0) {
    let seed = 42;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
    const DAY = 86400_000;
    const products = await db.product.findMany({
      where: { status: "PUBLISHED" },
      include: { translations: true, images: { where: { isMain: true } }, metal: { include: { translations: true } }, boutique: true },
    });
    const COMMENTS = [
      "Très beau bijou, conforme aux photos. (avis fictif de démonstration)",
      "Finition soignée et livraison rapide. (avis fictif)",
      "Bon accueil de la boutique, je recommande. (avis fictif)",
      "Joli travail, un peu plus petit que prévu. (avis fictif)",
      "Excellent rapport qualité-prix. (avis fictif)",
      null,
    ];
    const CITIES = ["Casablanca", "Rabat", "Marrakech", "Fès", "Tanger", "Agadir"];
    let invoiceN = 0;
    const touched = new Set<string>();
    for (let n = 0; n < 60; n++) {
      const buyer = pick(buyers);
      const daysAgo = Math.floor(rnd() * 180) + 1;
      const createdAt = new Date(Date.now() - daysAgo * DAY - Math.floor(rnd() * 12) * 3600_000);
      const roll = rnd();
      const status = daysAgo < 3 ? (roll < 0.5 ? "PENDING" : "ACCEPTED") : daysAgo < 6 ? "SHIPPED" : roll < 0.82 ? "DELIVERED" : roll < 0.93 ? "CANCELLED" : "RETURNED";
      const p = pick(products);
      const qty = rnd() < 0.85 ? 1 : 2;
      const unit = p.finalPrice;
      const line = unit.mul(qty);
      const fee = p.boutique.freeDeliveryThreshold && line.gte(p.boutique.freeDeliveryThreshold) ? 0 : Number(p.boutique.deliveryFee);
      const total = line.add(fee);
      const t = p.translations.find((x) => x.locale === "fr") ?? p.translations[0];
      const city = pick(CITIES);
      const ymd = createdAt.toISOString().slice(2, 10).replace(/-/g, "");
      const delivered = status === "DELIVERED" || status === "RETURNED";
      const deliveredAt = delivered ? new Date(createdAt.getTime() + (2 + Math.floor(rnd() * 4)) * DAY) : null;
      const order = await db.order.create({
        data: {
          number: `DH-${ymd}-D${String(n).padStart(4, "0")}`, buyerId: buyer.id, status, paymentStatus: status === "DELIVERED" ? "PAID" : status === "CANCELLED" ? "CANCELLED" : status === "RETURNED" ? "REFUNDED" : "PENDING",
          subtotal: line, deliveryTotal: fee, totalAmount: total, locale: buyer.preferredLocale,
          contactName: buyer.name, contactPhone: buyer.phone ?? "+212600000000", contactEmail: buyer.email, addressLine1: "Adresse fictive de démonstration", city, createdAt,
        },
      });
      const rate = 5;
      const so = await db.sellerOrder.create({
        data: {
          orderId: order.id, boutiqueId: p.boutiqueId, status, subtotal: line, deliveryFee: fee, total, commissionRate: rate, createdAt,
          expiresAt: new Date(createdAt.getTime() + 72 * 3600_000),
          acceptedAt: status !== "PENDING" && status !== "CANCELLED" ? new Date(createdAt.getTime() + 3 * 3600_000) : null,
          shippedAt: ["SHIPPED", "DELIVERED", "RETURNED"].includes(status) ? new Date(createdAt.getTime() + DAY) : null,
          deliveredAt, cancelledAt: status === "CANCELLED" ? new Date(createdAt.getTime() + 5 * 3600_000) : null,
          rejectionReason: status === "CANCELLED" ? "Rupture de stock (fictif)" : null,
        },
      });
      const item = await db.orderItem.create({
        data: {
          orderId: order.id, sellerOrderId: so.id, productId: p.id, boutiqueId: p.boutiqueId, quantity: qty, unitPrice: unit, lineTotal: line,
          titleSnapshot: t.title, metalSnapshot: p.metal.translations.find((x) => x.locale === "fr")?.name ?? p.metal.code, weightSnapshot: p.totalWeight,
          imageSnapshot: p.images[0]?.storageKey ?? null, pricingSnapshot: p.pricingBreakdown ?? undefined,
        },
      });
      await db.payment.create({ data: { orderId: order.id, sellerOrderId: so.id, method: "CASH_ON_DELIVERY", amount: total, status: status === "DELIVERED" ? "PAID" : status === "CANCELLED" ? "CANCELLED" : status === "RETURNED" ? "REFUNDED" : "PENDING", paidAt: status === "DELIVERED" ? deliveredAt : null } });
      const steps: string[] = status === "CANCELLED" ? ["PENDING", "CANCELLED"] : ["PENDING", "ACCEPTED", "PREPARING", "SHIPPED", "DELIVERED", "RETURNED"].slice(0, ["PENDING", "ACCEPTED", "PREPARING", "SHIPPED", "DELIVERED", "RETURNED"].indexOf(status) + 1);
      for (const [i, st] of steps.entries()) {
        await db.orderStatusHistory.create({ data: { sellerOrderId: so.id, fromStatus: i ? (steps[i - 1] as never) : null, toStatus: st as never, createdAt: new Date(createdAt.getTime() + i * 10 * 3600_000) } });
      }
      if (["SHIPPED", "DELIVERED", "RETURNED"].includes(status)) {
        await db.shipment.create({ data: { sellerOrderId: so.id, carrier: pick(["Amana", "CTM Messagerie", "Coursier boutique"]), trackingNumber: `DEMO${n}${Math.floor(rnd() * 1e6)}`, shippedAt: so.shippedAt, deliveredAt } });
      }
      if (status !== "PENDING" && status !== "CANCELLED") {
        await db.inventoryReservation.create({ data: { productId: p.id, orderItemId: item.id, quantity: qty, status: status === "RETURNED" ? "RELEASED" : "CONSUMED", expiresAt: so.expiresAt, createdAt } });
      }
      if (status === "DELIVERED") {
        await db.product.update({ where: { id: p.id }, data: { quantitySold: { increment: qty }, salesCount: { increment: qty } } });
        await db.boutique.update({ where: { id: p.boutiqueId }, data: { salesCount: { increment: qty } } });
        await db.platformCommission.create({ data: { sellerOrderId: so.id, ratePercent: rate, baseAmount: line, amount: line.mul(rate).div(100).toDecimalPlaces(2), createdAt: deliveredAt! } });
        const tax = total.sub(total.div(1.2)).toDecimalPlaces(2);
        await db.invoice.create({ data: { sellerOrderId: so.id, number: `F-DEMO-${String(++invoiceN).padStart(5, "0")}`, subtotal: total.sub(tax), taxRate: 20, taxAmount: tax, total, issuedAt: deliveredAt! } });
        if (rnd() < 0.75) {
          const rating = rnd() < 0.6 ? 5 : rnd() < 0.7 ? 4 : rnd() < 0.7 ? 3 : 2;
          await db.review.create({
            data: {
              buyerId: buyer.id, boutiqueId: p.boutiqueId, productId: p.id, orderItemId: item.id, rating, comment: pick(COMMENTS), createdAt: new Date(deliveredAt!.getTime() + 2 * DAY),
              sellerResponse: rnd() < 0.3 ? "Merci pour votre confiance ! (réponse fictive)" : null,
            },
          });
        }
      }
      if (status === "RETURNED") {
        await db.orderRequest.create({ data: { sellerOrderId: so.id, buyerId: buyer.id, type: "RETURN", reason: "Taille non adaptée (fictif)", status: "COMPLETED", response: "Retour accepté", resolvedAt: deliveredAt, createdAt: deliveredAt! } });
      }
      touched.add(p.boutiqueId);
      await db.analyticsEvent.create({ data: { type: "PURCHASE", productId: p.id, boutiqueId: p.boutiqueId, userId: buyer.id, createdAt } });
    }
    // Views / clicks / add-to-cart / searches spread over 180 days
    const events: { type: "PRODUCT_VIEW" | "PRODUCT_CLICK" | "ADD_TO_CART"; productId: string; boutiqueId: string; createdAt: Date }[] = [];
    for (const p of products) {
      const views = 40 + Math.floor(rnd() * 260);
      for (let v = 0; v < views; v++) {
        const createdAt = new Date(Date.now() - Math.floor(rnd() * 180) * DAY);
        events.push({ type: "PRODUCT_VIEW", productId: p.id, boutiqueId: p.boutiqueId, createdAt });
        if (rnd() < 0.35) events.push({ type: "PRODUCT_CLICK", productId: p.id, boutiqueId: p.boutiqueId, createdAt });
        if (rnd() < 0.06) events.push({ type: "ADD_TO_CART", productId: p.id, boutiqueId: p.boutiqueId, createdAt });
      }
      await db.product.update({ where: { id: p.id }, data: { viewCount: views } });
    }
    for (let i = 0; i < events.length; i += 1000) await db.analyticsEvent.createMany({ data: events.slice(i, i + 1000) });
    const QUERIES = ["bague or", "alliance", "collier", "diamant", "boucles d'oreilles", "bracelet argent", "خاتم ذهب", "gold ring", "parure mariage", "émeraude"];
    await db.analyticsEvent.createMany({ data: Array.from({ length: 400 }, () => ({ type: "SEARCH" as const, query: pick(QUERIES), createdAt: new Date(Date.now() - Math.floor(rnd() * 90) * DAY) })) });
    // Rating caches (marketplace only; no Google score is ever invented)
    for (const boutiqueId of touched) {
      const agg = await db.review.aggregate({ where: { boutiqueId, status: "PUBLISHED" }, _avg: { rating: true }, _count: true });
      const avg = agg._avg.rating !== null ? Number(agg._avg.rating.toFixed(2)) : null;
      await db.boutique.update({ where: { id: boutiqueId }, data: { marketplaceRating: avg, marketplaceReviewCount: agg._count, combinedRating: avg } });
    }
  }

  // Homepage featured placements (non-sponsored editorial picks)
  if ((await db.featuredPlacement.count()) === 0) {
    const feats = await db.product.findMany({ where: { isFeatured: true, status: "PUBLISHED" }, take: 8 });
    for (const [i, f] of feats.entries()) await db.featuredPlacement.create({ data: { type: "PRODUCT", productId: f.id, position: i } });
    for (const [i, key] of ["atlas", "medina", "palmeraie"].entries()) await db.featuredPlacement.create({ data: { type: "BOUTIQUE", boutiqueId: boutiqueIds[key], position: i } });
  }

  console.log(`Done. Fictional accounts (password "${PASSWORD}"): admin@dahab.test, seller1..5@dahab.test, buyer1..3@dahab.test`);
}

main()
  .then(() => db.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await db.$disconnect();
    process.exit(1);
  });
