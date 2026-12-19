export const EASE_OUT = [0.22, 1, 0.36, 1] as const;
export const EASE_IN_OUT = [0.65, 0, 0.35, 1] as const;
export const SPRING_POP = { type: "spring", stiffness: 420, damping: 18, mass: 0.7 } as const;

export const COLORS = {
  paper: "#FFF5EA",
  ink: "#141217",
  tang: "#FF6A13",
  tangDeep: "#E2520A",
  lilac: "#C6B0FF",
  lilacSoft: "#ECE3FF",
  mint: "#93EDC3",
  mintSoft: "#DDFAEB",
  butter: "#FFE15A",
  pink: "#FF9CC5",
};

export function withBase(path: string) {
  const base = import.meta.env.BASE_URL || "/";
  const cleanBase = base.endsWith("/") ? base.slice(0, -1) : base;
  if (!path.startsWith("/")) return `${cleanBase}/${path}`;
  return `${cleanBase}${path}`;
}

export const NAV_LINKS = [
  { href: withBase("/marketplace"), label: "Marketplace" },
  { href: withBase("/escrow"), label: "Escrow" },
  { href: withBase("/verification"), label: "Verification" },
  { href: withBase("/#kt-pricing"), label: "Tiers" },
];

export interface Currency {
  code: string;
  name: string;
  rate: number;
  decimals: number;
  color: string;
}

// Sample escrow balance in USD converted across launch settlement currencies (USD, EUR, GBP, INR).
export const BASE_BALANCE = 18240.5;
export const CURRENCIES: Currency[] = [
  { code: "USD", name: "US dollar", rate: 1, decimals: 2, color: COLORS.mint },
  { code: "EUR", name: "Euro", rate: 0.92, decimals: 2, color: COLORS.lilac },
  { code: "GBP", name: "British pound", rate: 0.79, decimals: 2, color: COLORS.pink },
  { code: "INR", name: "Indian rupee", rate: 84.5, decimals: 0, color: COLORS.butter },
];

export function formatMoney(value: number, code: string, decimals = 2) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: code,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export const PHONE_STEPS = [
  {
    id: "home",
    kicker: "01 / Managed Escrow",
    title: "Held in Stripe Connect.",
    body: "Client funds the milestone upfront. Escrow Pigeon holds the payout in a regulated Stripe Connect account until both parties confirm delivery and acceptance.",
  },
  {
    id: "invoice",
    kicker: "02 / Identity",
    title: "Basic to Business tiers.",
    body: "Progressive identity verification powered by Stripe Identity — no crypto wallet, no seed phrases, just trusted real-world individuals and agencies.",
  },
  {
    id: "tax",
    kicker: "03 / Disputes",
    title: "Fair, structured resolution.",
    body: "Submit deliverables, milestones, and timestamps in one place. Platform review and chargeback representation protect both buyers and sellers.",
  },
  {
    id: "card",
    kicker: "04 / Marketplace",
    title: "List services. Get booked.",
    body: "Browse verified freelancers and agencies by category with reviews and seller analytics, settled in USD, EUR, GBP, or INR.",
  },
] as const;

export type PhoneScreenId = (typeof PHONE_STEPS)[number]["id"];

export const STICKERS = [
  {
    quote: "Client funded the milestone via card in 30 seconds. No crypto wallet, no awkward wire instructions.",
    name: "Inès Moreau",
    role: "Motion designer",
    color: "#FFFFFF",
    shape: "rect",
    rotate: -6,
    pos: { left: "3%", top: "6%" },
  },
  {
    quote: "Stripe Identity verification took two minutes and doubled our agency close rate.",
    name: "Dev Raman",
    role: "Product studio founder",
    color: COLORS.lilac,
    shape: "circle",
    rotate: 8,
    pos: { left: "34%", top: "0%" },
  },
  {
    quote: "We work in London and bill US clients — settling directly in GBP saves us every month.",
    name: "Hana Kowalczyk",
    role: "Brand illustrator",
    color: COLORS.mint,
    shape: "rect",
    rotate: 4,
    pos: { left: "67%", top: "8%" },
  },
  {
    quote: "When a scope dispute came up, structured evidence review settled it in 48 hours.",
    name: "Tomás Aguilar",
    role: "Full-stack contractor",
    color: COLORS.pink,
    shape: "rect",
    rotate: -3,
    pos: { left: "10%", top: "52%" },
  },
  {
    quote: "Knowing funds are actually held in Stripe Connect before we start coding changes everything.",
    name: "Priya Shah",
    role: "Engineering agency",
    color: COLORS.paper,
    shape: "rect",
    rotate: 7,
    pos: { left: "44%", top: "50%" },
  },
  {
    quote: "PCI SAQ A and GDPR compliance out of the box meant our procurement team said yes.",
    name: "Jonah Becker",
    role: "Head of Design Ops",
    color: COLORS.tang,
    shape: "circle",
    rotate: -9,
    pos: { left: "74%", top: "50%" },
  },
] as const;

export const PLANS = [
  {
    name: "Basic",
    monthly: 0,
    yearly: 0,
    pitch: "For your first peer-to-peer escrows.",
    features: ["Stripe Connect fund hold", "USD, EUR, GBP & INR support", "Basic email & ID check", "Mutual release workflow"],
    cta: "Start Basic",
    tone: "paper",
  },
  {
    name: "Verified",
    monthly: 19,
    yearly: 15,
    pitch: "For active freelancers & solo consultants.",
    features: [
      "Stripe Identity verified badge",
      "Seller chooses settlement currency",
      "Structured dispute resolution",
      "Marketplace listing & reviews",
      "Seller payout analytics",
    ],
    cta: "Get Verified",
    tone: "tang",
  },
  {
    name: "Business",
    monthly: 49,
    yearly: 39,
    pitch: "For agencies & high-volume teams.",
    features: [
      "Everything in Verified",
      "KYB business verification",
      "Chargeback representation",
      "PCI SAQ A, GDPR & CCPA ready",
    ],
    cta: "Go Business",
    tone: "lilac",
  },
] as const;

export const FAQS = [
  {
    q: "How does Escrow Pigeon work without crypto?",
    a: "Escrow Pigeon is a centralized, traditional escrow platform powered by Stripe Connect (Express + Standard). Clients pay with standard cards or bank methods — no crypto wallet, tokens, or gas fees required.",
  },
  {
    q: "When are escrowed funds released to the seller?",
    a: "Funds are held safely by the platform in Stripe Connect until both buyer and seller confirm delivery and acceptance, or until a formal dispute is resolved.",
  },
  {
    q: "How do the identity verification tiers work?",
    a: "We use progressive verification (Basic → Verified → Business) powered by Stripe Identity. You can start small quickly and unlock higher limits, marketplace badges, and agency KYB as you grow.",
  },
  {
    q: "What happens if there is a dispute or chargeback?",
    a: "Both parties can submit structured evidence — deliverables, milestone approvals, and communication logs. Our platform review team adjudicates fairly and handles Stripe chargeback representation.",
  },
  {
    q: "Which currencies and compliance standards are supported?",
    a: "We launch with USD, EUR, GBP, and INR, and the seller chooses their settlement currency. Escrow Pigeon is built for PCI SAQ A, GDPR, and CCPA compliance under an agent-of-payee MTL model via Stripe.",
  },
];

// Small deterministic RNG so SSR and client render the same decorative layout.
export function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}
