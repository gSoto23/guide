import type { BusinessCategory, BusinessHours } from "@guidesk/domain";

/**
 * The seed's network (spec 031b FR-006, spec 039 FR-015): one zone and six fictional businesses.
 * Names, addresses and pins are made up; no business has a WhatsApp number, a social account or a
 * website.
 */
export const SEED_ZONE = {
  slug: "prueba",
  name: "Zona de prueba",
  codePrefix: "PRU",
  // Between the seed houses (Santa Teresa and Escazú), wide enough to hold all of them.
  center: { latitude: 9.78, longitude: -84.65 },
  radiusKm: 75,
} as const;

/**
 * The business the business email owns (spec 039 research R6): open every day and taking bookings
 * with a time and a party size, so every booking state its owner answers can be seeded any day.
 */
export const SEED_OWNED_BUSINESS = "Soda La Ceiba";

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

export interface SeedBusiness {
  name: string;
  category: BusinessCategory;
  /** The seed house it is near: its guests' purchases are made there. */
  near: "brisa" | "loft";
  pin: { latitude: number; longitude: number };
  addressLine1: string;
  hours: BusinessHours;
  conditionEs: string;
  conditionEn: string;
  /** How it would take bookings; every seeded business starts with them off (spec 039 FR-019). */
  bookings: { asksTime: boolean; asksParty: boolean } | null;
  /** Its three photos in `assets/`, in order (spec 031b US5). */
  photos: readonly [string, string, string];
  souvenirs: SeedSouvenir[];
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

/** Near Casa Brisa (Santa Teresa) and Loft Escazú, one of each category by each house. */
export const SEED_BUSINESSES: readonly SeedBusiness[] = [
  {
    name: "Marisquería Brisa",
    near: "brisa",
    category: "food",
    pin: { latitude: 9.6481, longitude: -85.1652 },
    addressLine1: "Calle principal, 300 m al norte del cruce",
    hours: week("11:00", "21:30", ["mon"]),
    conditionEs: "En consumo en el local",
    conditionEn: "Dine-in only",
    bookings: { asksTime: true, asksParty: true },
    photos: ["food-mar-1.webp", "food-mar-2.webp", "food-mar-3.webp"],
    souvenirs: [],
  },
  {
    name: "Volcán y Río Aventura",
    near: "brisa",
    category: "tours",
    pin: { latitude: 9.6552, longitude: -85.1579 },
    addressLine1: "Oficina junto a la plaza, 100 m al este",
    hours: week("07:00", "17:00"),
    conditionEs: "En tours de medio día",
    conditionEn: "On half-day tours",
    bookings: { asksTime: false, asksParty: true },
    photos: ["tour-volcan-1.webp", "tour-volcan-2.webp", "tour-volcan-3.webp"],
    souvenirs: [],
  },
  {
    name: "Artesanía El Guayabo",
    near: "brisa",
    category: "souvenirs",
    pin: { latitude: 9.6398, longitude: -85.1712 },
    addressLine1: "Frente al parque, local 2",
    hours: week("09:00", "18:00", ["sun"]),
    conditionEs: "En toda la tienda",
    conditionEn: "Across the shop",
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
  },
  {
    name: "Soda La Ceiba",
    near: "loft",
    category: "food",
    pin: { latitude: 9.9221, longitude: -84.1428 },
    addressLine1: "200 m al oeste de la iglesia",
    hours: week("07:00", "20:00"),
    conditionEs: "En consumo en el local",
    conditionEn: "Dine-in only",
    bookings: { asksTime: true, asksParty: true },
    photos: ["food-soda-1.webp", "food-soda-2.webp", "food-soda-3.webp"],
    souvenirs: [],
  },
  {
    name: "Bosque Nuboso Tours",
    near: "loft",
    category: "tours",
    pin: { latitude: 9.9104, longitude: -84.1351 },
    addressLine1: "Centro comercial del cruce, oficina 5",
    hours: week("06:30", "16:00", ["sun"]),
    conditionEs: "En tours de día completo",
    conditionEn: "On full-day tours",
    bookings: { asksTime: false, asksParty: true },
    photos: ["tour-bosque-1.webp", "tour-bosque-2.webp", "tour-bosque-3.webp"],
    souvenirs: [],
  },
  {
    name: "Café y Cacao La Loma",
    near: "loft",
    category: "souvenirs",
    pin: { latitude: 9.9262, longitude: -84.1305 },
    addressLine1: "Camino a la loma, 1 km al sur",
    hours: week("08:00", "17:00", ["mon"]),
    conditionEs: "En café en grano y chocolate",
    conditionEn: "On coffee beans and chocolate",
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
  },
];
