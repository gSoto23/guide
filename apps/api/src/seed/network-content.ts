import type { BusinessCategory, BusinessHours } from "@guidesk/domain";
import { simulatorAddress } from "./addresses.js";

/**
 * The seed's network (spec 031b FR-006, spec 039 FR-015, review finding 24): two real towns of
 * the drawings, Santa Teresa and La Fortuna, and seven fictional businesses in them. Names are
 * made up, addresses are generic lines from the town's plaza or church in the town's distrito, and
 * no business has a WhatsApp number, a social account or a website.
 */
export interface SeedZone {
  slug: string;
  name: string;
  codePrefix: string;
  center: { latitude: number; longitude: number };
  radiusKm: number;
}

/**
 * Spec 028: a zone is a circle around a center, with a code prefix of 2 or 3 capitals that is not
 * a country's ISO code (`ST` is São Tomé, so Santa Teresa is `STE`). La Fortuna's circle is the one
 * migration 0049 set (10 km around its central park); the seed finds it, or makes it after a
 * reset emptied the zones. Loft Escazú is in neither circle, so its codes carry the country's
 * prefix (`CR-`), which every business also validates.
 */
export const SEED_ZONES = {
  santaTeresa: {
    slug: "santa-teresa",
    name: "Santa Teresa",
    codePrefix: "STE",
    center: { latitude: 9.6466, longitude: -85.165 },
    radiusKm: 10,
  },
  laFortuna: {
    slug: "la-fortuna",
    name: "La Fortuna",
    codePrefix: "LF",
    center: { latitude: 10.47089, longitude: -84.64535 },
    radiusKm: 10,
  },
} as const satisfies Record<string, SeedZone>;

/**
 * The distritos the towns are in (spec 026 R11), as staff pick them in a business's address: Santa
 * Teresa is in Cóbano (Puntarenas), La Fortuna in La Fortuna (San Carlos, Alajuela). Their postal
 * code is the same five digits.
 */
export const SEED_DISTRICTS = { santaTeresa: "60111", laFortuna: "21007" } as const;

/**
 * The business the business email owns (spec 039 research R6): open every day and taking bookings
 * with a time and a party size, so every booking state its owner answers can be seeded any day.
 */
export const SEED_OWNED_BUSINESS = "Soda La Ceiba";
/**
 * The one business whose Dueño never accepted the invitation (spec 039 research R6): staff haven't
 * finished it either (no offer), so it has no purchases, statements or reminders.
 */
export const SEED_UNCLAIMED_BUSINESS = "Volcán Aventura";
/** Where today's guest of Casa Prueba Completa eats (spec 037 FR-004). */
export const SEED_RESTAURANT = "Marisquería Brisa";
/** The souvenir shop the current guest and last month's guests redeem at (spec 037 FR-004). */
export const SEED_SHOP = "Artesanía El Guayabo";
/** The souvenir staff paused (admin drawing 04). */
export const SEED_PAUSED_SOUVENIR = "Juego de cuencos de madera";

/** The standard rates: 10 % for the guest, 7 % for Guidesk and 5 % for the host. */
export const SEED_RATES = {
  guestDiscountBp: 1_000,
  guideskCommissionBp: 700,
  hostCommissionBp: 500,
} as const;

interface SeedSouvenir {
  name: string;
  points: number;
  costCrc: number;
  /** Its photo in `assets/` (spec 031b US5). */
  photo: string;
}

/**
 * How a month's statement ends (admin drawing 06): `paid` by the business, `unpaid` (overdue once
 * its due day passed, as the collections tick moves it), or `credit`, a month with redemptions and
 * no purchase, where Guidesk pays the shop.
 */
type SeedStatementPlan = "paid" | "unpaid" | "credit";

export interface SeedBusiness {
  name: string;
  category: BusinessCategory;
  /**
   * The seed house whose guests buy there: Casa Brisa's in Santa Teresa, Loft Escazú's on their
   * trips to La Fortuna.
   */
  near: "brisa" | "loft";
  pin: { latitude: number; longitude: number };
  /** Its address as staff type it: the distrito (`SEED_DISTRICTS`), and the line of signs. */
  districtCode: string;
  addressLine1: string;
  hours: BusinessHours;
  /** Its offer; none for the business staff haven't finished (drawing 02, «Falta la oferta»). */
  offer: { conditionEs: string; conditionEn: string } | null;
  /** How it would take bookings; every seeded business starts with them off (spec 039 FR-019). */
  bookings: { asksTime: boolean; asksParty: boolean } | null;
  /** Its photos in `assets/`, in order (spec 031b US5); none for the one out of the network. */
  photos: readonly string[];
  souvenirs: SeedSouvenir[];
  /** Its status after the history: with a warning, or out of the network, and staff's reason. */
  status: { to: "warned" | "out"; reason: string } | null;
  /** Its statements of last month and the month before; older months are paid. */
  statements: { lastMonth: SeedStatementPlan; monthBefore: "paid" | "unpaid" } | null;
  /** How it paid its statements: Marisquería Brisa by SINPE Móvil (drawing 06). */
  paidBy: "transfer" | "sinpe_movil";
  /**
   * Its accesses besides the history's former cashier: a Dueño, and a Caja where the drawings show
   * one. The business email's own business has its active owner instead.
   */
  accesses: SeedAccess[];
}

/**
 * An access staff added, at a mailbox simulator address (`simulatorAddress`, one label per
 * person). An accepted one is as the product leaves an invitation once the person signed in with
 * the emailed code, which made their account, and opened the panel, which activated the access:
 * an active owner gets the business's money emails, at the simulator. A pending one is an email
 * nobody has signed in with yet.
 */
export interface SeedAccess {
  label: string;
  role: "owner" | "cashier";
  /** The name on the person's account once they accepted; null while the access is pending. */
  person: string | null;
}

const range = (open: string, close: string) => [{ open, close }];

function week(open: string, close: string, closedOn: readonly string[] = []): BusinessHours {
  const day = (name: string) => (closedOn.includes(name) ? [] : range(open, close));
  return {
    mon: day("mon"),
    tue: day("tue"),
    wed: day("wed"),
    thu: day("thu"),
    fri: day("fri"),
    sat: day("sat"),
    sun: day("sun"),
  };
}

/** A Dueño who accepted the invitation: an account and an active owner access. */
const dueno = (label: string, name: string): SeedAccess => ({
  label,
  role: "owner",
  person: `Dueño de prueba · ${name}`,
});
/** An access nobody has signed in with yet. */
const pending = (label: string, role: SeedAccess["role"]): SeedAccess => ({
  label,
  role,
  person: null,
});

/** An access's address: the mailbox simulator's, with the access's label. */
export const accessEmail = (access: SeedAccess): string => simulatorAddress(access.label);

/** Santa Teresa's five, near Casa Brisa, and La Fortuna's two (admin drawing 02). */
export const SEED_BUSINESSES: readonly SeedBusiness[] = [
  {
    name: "Marisquería Brisa",
    near: "brisa",
    category: "food",
    pin: { latitude: 9.6481, longitude: -85.1652 },
    districtCode: SEED_DISTRICTS.santaTeresa,
    addressLine1: "Frente a la plaza de Santa Teresa, local 4",
    // Every day from 11:00 to 21:30; Sunday until 18:00 (admin drawing 03).
    hours: { ...week("11:00", "21:30"), sun: range("11:00", "18:00") },
    offer: { conditionEs: "En consumo en el local", conditionEn: "Dine-in only" },
    bookings: { asksTime: true, asksParty: true },
    photos: ["food-mar-1.webp", "food-mar-2.webp", "food-mar-3.webp"],
    souvenirs: [],
    status: null,
    statements: { lastMonth: "paid", monthBefore: "paid" },
    paidBy: "sinpe_movil",
    accesses: [dueno("marisqueria", "Marisquería"), pending("marisqueria-caja", "cashier")],
  },
  {
    name: "Artesanía El Guayabo",
    near: "brisa",
    category: "souvenirs",
    pin: { latitude: 9.6398, longitude: -85.1712 },
    districtCode: SEED_DISTRICTS.santaTeresa,
    addressLine1: "200 m norte de la plaza, Santa Teresa",
    hours: week("09:00", "18:00", ["sun"]),
    offer: { conditionEs: "En toda la tienda", conditionEn: "Across the shop" },
    bookings: null,
    photos: ["shop-artesania-1.webp", "shop-artesania-2.webp", "shop-artesania-3.webp"],
    souvenirs: [
      { name: "Taza pintada a mano", points: 40, costCrc: 3_500, photo: "souv-mug.webp" },
      { name: "Juego de cuencos de madera", points: 80, costCrc: 6_000, photo: "souv-bowl.webp" },
      {
        name: "Rueda de carreta decorativa",
        points: 25,
        costCrc: 2_000,
        photo: "souv-oxcart.webp",
      },
      { name: "Hamaca de cuerda", points: 150, costCrc: 12_000, photo: "souv-hammock.webp" },
    ],
    status: null,
    statements: { lastMonth: "credit", monthBefore: "paid" },
    paidBy: "transfer",
    accesses: [dueno("guayabo", "El Guayabo")],
  },
  {
    name: "Café y Cacao La Loma",
    near: "brisa",
    category: "souvenirs",
    pin: { latitude: 9.6542, longitude: -85.1598 },
    districtCode: SEED_DISTRICTS.santaTeresa,
    addressLine1: "300 m este de la plaza, Santa Teresa",
    hours: week("08:00", "17:00", ["mon"]),
    offer: {
      conditionEs: "En café en grano y chocolate",
      conditionEn: "On coffee beans and chocolate",
    },
    bookings: null,
    photos: ["shop-cafe-1.webp", "shop-cafe-2.webp", "shop-cafe-3.webp"],
    souvenirs: [
      { name: "Café tostado, 250 g", points: 60, costCrc: 4_500, photo: "souv-coffee.webp" },
      {
        name: "Barra de chocolate al 70 %",
        points: 30,
        costCrc: 2_500,
        photo: "souv-chocolate.webp",
      },
    ],
    status: null,
    statements: { lastMonth: "paid", monthBefore: "paid" },
    paidBy: "transfer",
    accesses: [dueno("loma", "La Loma")],
  },
  {
    name: "Soda La Ceiba",
    near: "brisa",
    category: "food",
    pin: { latitude: 9.6455, longitude: -85.1679 },
    districtCode: SEED_DISTRICTS.santaTeresa,
    addressLine1: "100 m sur de la escuela, Santa Teresa",
    hours: week("07:00", "20:00"),
    offer: { conditionEs: "En consumo en el local", conditionEn: "Dine-in only" },
    bookings: { asksTime: true, asksParty: true },
    photos: ["food-soda-1.webp", "food-soda-2.webp", "food-soda-3.webp"],
    souvenirs: [],
    status: null,
    statements: { lastMonth: "unpaid", monthBefore: "paid" },
    paidBy: "transfer",
    accesses: [],
  },
  {
    name: "Heladería Las Garzas",
    near: "brisa",
    category: "food",
    pin: { latitude: 9.642, longitude: -85.169 },
    districtCode: SEED_DISTRICTS.santaTeresa,
    addressLine1: "50 m oeste de la plaza, Santa Teresa",
    hours: week("12:00", "20:00", ["tue"]),
    offer: { conditionEs: "En helados y batidos", conditionEn: "On ice cream and shakes" },
    bookings: null,
    photos: [],
    souvenirs: [],
    status: { to: "out", reason: "Cerró el local; no sigue en la red." },
    statements: null,
    paidBy: "transfer",
    accesses: [dueno("garzas", "Las Garzas")],
  },
  {
    name: "Bosque Nuboso Tours",
    near: "loft",
    category: "tours",
    pin: { latitude: 10.4718, longitude: -84.6441 },
    districtCode: SEED_DISTRICTS.laFortuna,
    addressLine1: "Frente al parque central, La Fortuna, oficina 5",
    hours: week("06:30", "16:00"),
    offer: { conditionEs: "En tours de día completo", conditionEn: "On full-day tours" },
    bookings: { asksTime: false, asksParty: true },
    photos: ["tour-bosque-1.webp", "tour-bosque-2.webp", "tour-bosque-3.webp"],
    souvenirs: [],
    status: { to: "warned", reason: "No registró 3 compras" },
    statements: { lastMonth: "unpaid", monthBefore: "unpaid" },
    paidBy: "transfer",
    accesses: [dueno("nuboso", "Bosque Nuboso")],
  },
  {
    name: "Volcán Aventura",
    near: "loft",
    category: "tours",
    pin: { latitude: 10.4689, longitude: -84.6475 },
    districtCode: SEED_DISTRICTS.laFortuna,
    addressLine1: "300 m oeste de la iglesia, La Fortuna",
    hours: week("07:00", "17:00"),
    offer: null,
    bookings: { asksTime: false, asksParty: true },
    photos: ["tour-volcan-1.webp", "tour-volcan-2.webp", "tour-volcan-3.webp"],
    souvenirs: [],
    status: null,
    statements: null,
    paidBy: "transfer",
    accesses: [pending("volcan", "owner")],
  },
];
