import {
  houseView,
  type BenefitsScope,
  type CodeState,
  type GuestBenefits,
  type GuestBenefitsBusiness,
  type GuestExtras,
  type GuestGuide,
} from "@guidesk/contracts";
import { mapLinks } from "@guidesk/domain";

/**
 * A fictional guide for Lighthouse CI and local design work (feature 004 research R19). Served
 * only when GUIDE_FIXTURES=true, which no deployed stage sets.
 */
export const FIXTURE_PUBLIC_ID = "demoguidedemoguidedemoguid";
/**
 * Spec 040 FR-H05: the same house as the house link alone shows it (no stay session): its name,
 * cover, zone and Emergencias. The fixture guide above is a stay session's.
 */
export const FIXTURE_HOUSE_ID = "demohousedemohousedemohous";

const paragraph = (text: string) => ({
  type: "doc" as const,
  content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text }] }],
});

const COPY = {
  es: {
    arrival: "Desde la entrada principal, sigue el camino de piedra hasta la puerta azul.",
    lockbox: "La caja de llaves está a la derecha de la puerta. Ábrela con ",
    wifi: "Red: CasaDemo.",
    rules: "Hora de silencio desde las 10 pm. No se permiten fiestas ni mascotas.",
    appliances:
      "La cafetera está sobre la encimera. Llénala con agua filtrada y presiona el botón verde.",
    checkout: "Deja las llaves en la caja, apaga el aire acondicionado y saca la basura.",
    emergency: "Clínica más cercana: a 10 minutos en carro, en el centro del pueblo.",
  },
  en: {
    arrival: "From the main entrance, follow the stone path to the blue door.",
    lockbox: "The lockbox is to the right of the door. Open it with ",
    wifi: "Network: CasaDemo.",
    rules: "Quiet hours start at 10 pm. No parties or pets.",
    appliances:
      "The coffee maker is on the counter. Fill it with filtered water and press the green button.",
    checkout:
      "Leave the keys in the lockbox, turn off the air conditioning, and take out the trash.",
    emergency: "Nearest clinic: 10 minutes by car, in the town center.",
  },
};

export function fixtureGuide(publicId: string, language: "es" | "en"): GuestGuide | null {
  if (publicId === FIXTURE_HOUSE_ID) {
    const full = fixtureGuide(FIXTURE_PUBLIC_ID, language)!;
    return houseView({ ...full, publicId });
  }
  if (publicId !== FIXTURE_PUBLIC_ID) return null;
  const copy = COPY[language];
  const text = (id: string, value: string) => ({
    id,
    kind: "text" as const,
    language,
    translated: true,
    doc: paragraph(value),
  });
  return {
    access: "stay",
    publicId,
    language,
    languages: ["es", "en"],
    primaryLanguage: "es",
    propertyName: "Casa Demo",
    zone: "Sámara, Nicoya",
    timeZone: "America/Costa_Rica",
    country: "CR",
    emergencyNumber: "911",
    facts: {
      checkInTime: "15:00",
      checkoutTime: "11:00",
      maxGuests: 4,
      address: "Calle Ficticia 1; Sámara, Nicoya, Guanacaste, 50205",
    },
    publishedAt: "2026-11-17T20:00:00.000Z",
    sections: [
      {
        id: "00000000-0000-4000-8000-000000000001",
        kind: "arrival",
        title: null,
        cover: null,
        items: [
          text("00000000-0000-4000-8000-000000000101", copy.arrival),
          {
            id: "00000000-0000-4000-8000-000000000102",
            kind: "text",
            language,
            translated: true,
            doc: {
              type: "doc",
              content: [
                {
                  type: "paragraph",
                  content: [
                    { type: "text", text: copy.lockbox },
                    {
                      type: "lockedField",
                      attrs: { fieldId: "00000000-0000-4000-8000-0000000000f1" },
                    },
                  ],
                },
              ],
            },
          },
        ],
      },
      {
        id: "00000000-0000-4000-8000-000000000002",
        kind: "wifi",
        title: null,
        cover: null,
        items: [text("00000000-0000-4000-8000-000000000201", copy.wifi)],
      },
      {
        id: "00000000-0000-4000-8000-000000000003",
        kind: "house_rules",
        title: null,
        cover: null,
        items: [text("00000000-0000-4000-8000-000000000301", copy.rules)],
      },
      {
        id: "00000000-0000-4000-8000-000000000004",
        kind: "appliances",
        title: null,
        cover: null,
        items: [text("00000000-0000-4000-8000-000000000401", copy.appliances)],
      },
      {
        // Spec 025 FR-011: the host's tips stay in their guide section.
        id: "00000000-0000-4000-8000-000000000007",
        kind: "local_recommendations",
        title: null,
        cover: null,
        items: [
          {
            id: "00000000-0000-4000-8000-000000000701",
            kind: "recommendation",
            language,
            translated: true,
            doc: null,
            recommendation: {
              name: language === "es" ? "Soda de ejemplo" : "Sample diner",
              category: "restaurant",
              url: null,
              address: null,
              benefit: false,
              benefitKind: null,
              personalTip: true,
            },
          },
        ],
      },
      {
        id: "00000000-0000-4000-8000-000000000005",
        kind: "emergency",
        title: null,
        cover: null,
        items: [text("00000000-0000-4000-8000-000000000501", copy.emergency)],
      },
      {
        id: "00000000-0000-4000-8000-000000000006",
        kind: "checkout",
        title: null,
        cover: null,
        items: [text("00000000-0000-4000-8000-000000000601", copy.checkout)],
      },
    ],
    lockedFields: [
      {
        id: "00000000-0000-4000-8000-0000000000f1",
        kind: "lockbox_code",
        label: language === "es" ? "Código de la caja" : "Lockbox code",
        set: true,
      },
    ],
    // Spec 036b: a long network name, so the whole-word checks and the size gate see one.
    wifi: { network: "CasaDemoCompleta", fieldId: null, password: null },
    // Spec 026: the house data of the home (synthetic; the pin is in the sea off Sámara).
    checkIn: {
      rows: [{ method: "keybox", fieldId: "00000000-0000-4000-8000-0000000000f1" }],
      note:
        language === "es"
          ? "La caja está junto a la puerta azul."
          : "The lockbox is next to the blue door.",
      stepsSectionId: null,
    },
    address: {
      printed: "Calle Ficticia 1\nSámara, Nicoya, Guanacaste, 50205",
      copyLine: "Calle Ficticia 1; Sámara, Nicoya, Guanacaste, 50205",
    },
    map: {
      plusCode: "66XPVFC2+22",
      googleUrl: "https://www.google.com/maps/search/?api=1&query=9.87%2C-85.55",
      wazeUrl: "https://waze.com/ul?ll=9.87%2C-85.55&navigate=yes",
      uberUrl:
        "https://m.uber.com/looking?pickup=my_location&drop[0]=%7B%22latitude%22%3A9.87%2C%22longitude%22%3A-85.55%2C%22addressLine1%22%3A%22Casa%20Demo%22%7D",
    },
    healthCenter: {
      name: language === "es" ? "Clínica Ficticia de Sámara" : "Sámara Sample Clinic",
      hours: language === "es" ? "Abierta 24 horas" : "Open 24 hours",
      phone: "50622220000",
      distanceKm: 4.2,
      directionsUrl: "https://www.google.com/maps/search/?api=1&query=9.9%2C-85.52",
    },
    contact: {
      whatsapp: "50688887777",
      email: "anfitrion@example.com",
      urgentPhone: "50688887777",
    },
    extrasChannels: { whatsapp: true, email: true },
    blocks: [
      ["00000000-0000-4000-8000-000000000001", "arrival"],
      ["00000000-0000-4000-8000-000000000002", "wifi"],
      ["00000000-0000-4000-8000-000000000003", "house_rules"],
      ["00000000-0000-4000-8000-000000000004", "appliances"],
      ["00000000-0000-4000-8000-000000000007", "local_recommendations"],
      ["00000000-0000-4000-8000-000000000006", "checkout"],
    ].map(([id, kind]) => ({
      id: id!,
      kind: kind as GuestGuide["blocks"][number]["kind"],
      title: null,
      photo: null,
    })),
    extras: { visible: true },
    credit: true,
    cover: null,
    benefits: { code: FIXTURE_CODE },
    share: { codeRequired: false },
  };
}

/** Spec 028: a fictional code with a drawn (not scannable) pattern, for design work only. */
const FIXTURE_CODE: CodeState = {
  state: "active",
  code: "SA-7Q4M-2HXP",
  validUntil: "2026-12-14",
  qr: {
    size: 25,
    path: "M2 2h7V3H2zM16 2h7V3H16zM2 8h7V9H2zM16 8h7V9H16zM2 16h7V17H2zM2 22h7V23H2zM11 11h3V14H11zM17 17h4V21H17z",
  },
};

const FIXTURE_BUSINESSES = [
  {
    id: "00000000-0000-4000-8000-0000000000b1",
    name: "Soda La Playa",
    category: "food" as const,
    es: "10 % de descuento",
    en: "10% off",
    distanceMeters: 450,
  },
  {
    id: "00000000-0000-4000-8000-0000000000b2",
    name: "Tours del Río",
    category: "tours" as const,
    es: "15 % de descuento",
    en: "15% off",
    // Past the first distance chip, so G4 at 10 km shows the empty Tours message (FR-011a).
    distanceMeters: 12400,
  },
  {
    id: "00000000-0000-4000-8000-0000000000b3",
    name: "Recuerdos Sámara",
    category: "souvenirs" as const,
    es: "5 % de descuento",
    en: "5% off",
    distanceMeters: 800,
  },
  // Spec 036b: one business past 25 km and one past 50 km, so each slider stop shows a change.
  {
    id: "00000000-0000-4000-8000-0000000000b4",
    name: "Mariscos Ficticios",
    category: "food" as const,
    es: "10 % de descuento",
    en: "10% off",
    distanceMeters: 30000,
  },
  {
    id: "00000000-0000-4000-8000-0000000000b5",
    name: "Canopy de Prueba",
    category: "tours" as const,
    es: "20 % de descuento",
    en: "20% off",
    distanceMeters: 80000,
  },
];

/** Spec 028: fixture Benefits for Lighthouse CI and design work only (synthetic). */
export function fixtureBenefits(
  publicId: string,
  language: "es" | "en",
  view: { scope: BenefitsScope; category: "food" | "tours" | "souvenirs" | null; page: number },
): GuestBenefits | null {
  if (publicId !== FIXTURE_PUBLIC_ID) return null;
  const limit = view.scope === "country" ? Infinity : view.scope * 1000;
  const groups = (["food", "tours", "souvenirs"] as const)
    .filter((category) => view.category === null || view.category === category)
    .map((category) => {
      const businesses = FIXTURE_BUSINESSES.filter(
        (business) => business.category === category && business.distanceMeters <= limit,
      ).map((business) => ({
        id: business.id,
        name: business.name,
        category: business.category,
        offer: { text: business[language], condition: null },
        distanceMeters: business.distanceMeters,
        photo: null,
      }));
      return { category, total: businesses.length, businesses };
    })
    .filter((group) => group.total > 0);
  const radii = [10, 25, 50, 100] as const;
  return {
    code: FIXTURE_CODE,
    scope: view.scope,
    category: view.category,
    groups,
    page: 1,
    hasMore: false,
    nextRadius: view.scope === "country" ? null : (radii[radii.indexOf(view.scope) + 1] ?? null),
  };
}

export function fixtureBenefitsBusiness(
  publicId: string,
  businessId: string,
  language: "es" | "en",
): GuestBenefitsBusiness | null {
  const business = FIXTURE_BUSINESSES.find((candidate) => candidate.id === businessId);
  if (publicId !== FIXTURE_PUBLIC_ID || !business) return null;
  const open = [{ open: "08:00", close: "18:00" }];
  return {
    id: business.id,
    name: business.name,
    category: business.category,
    offer: { text: business[language], condition: null },
    distanceMeters: business.distanceMeters,
    // Spec 036b FR-012: the first business has a gallery, drawn with the guide's own icons.
    photos:
      business.id === FIXTURE_BUSINESSES[0]!.id
        ? ["icon-512.png", "icon-maskable-512.png", "icon-512.png"].map((file, index) => ({
            url: `/icons/${file}?${index}`,
            smallUrl: null,
            width: 512,
            height: 512,
            alt: business.name,
          }))
        : [],
    openNow: null,
    hours: { mon: open, tue: open, wed: open, thu: open, fri: open, sat: open, sun: [] },
    hoursSummary: {
      groups: [
        { days: ["mon", "tue", "wed", "thu", "fri", "sat"], ranges: open },
        { days: ["sun"], ranges: "closed" },
      ],
      next: { kind: "opens", day: "tomorrow", time: "08:00" },
    },
    address: "Calle Ficticia 45; Sámara, Nicoya, Guanacaste",
    addressLines: ["Calle Ficticia 45", "Sámara, Nicoya, Guanacaste"],
    pin: null,
    map: mapLinks(null, "Calle Ficticia 45; Sámara, Nicoya, Guanacaste", business.name),
    links: { instagram: null, tiktok: null },
    souvenirs:
      business.category === "souvenirs"
        ? [
            { id: "00000000-0000-4000-8000-0000000000c1", name: "Taza", points: 20, photo: null },
            {
              id: "00000000-0000-4000-8000-0000000000c2",
              name: "Camiseta",
              points: 60,
              photo: null,
            },
          ]
        : null,
    // Spec 030: the fixture's food business takes bookings, with the time and the party.
    booking:
      business.category === "food"
        ? { asksTime: true, asksParty: true, timeZone: "America/Costa_Rica" }
        : null,
    code: FIXTURE_CODE,
  };
}

/** Feature 008: fixture extras for Lighthouse CI only (synthetic). */
export function fixtureExtras(publicId: string, language: "es" | "en"): GuestExtras | null {
  if (publicId !== FIXTURE_PUBLIC_ID) return null;
  const es = language === "es";
  return {
    extras: [
      {
        id: "00000000-0000-4000-8000-0000000000e1",
        name: es ? "Recogida en el aeropuerto" : "Airport pickup",
        description: es
          ? "Te esperamos en el aeropuerto con un letrero y te llevamos a la casa."
          : "We meet you at the airport with a sign and drive you to the house.",
        language,
        price: 85,
        currency: "USD",
        leadTimeHours: 24,
        needsDate: true,
        needsTime: true,
        dateRange: "before_arrival",
        weekdays: [1, 2, 3, 4, 5, 6, 7],
        maxPerStay: 1,
        turnover: null,
        image: null,
      },
      {
        id: "00000000-0000-4000-8000-0000000000e2",
        name: es ? "Bicicletas" : "Bikes",
        description: es ? "Dos bicicletas de paseo por día." : "Two cruiser bikes per day.",
        language,
        price: 0,
        currency: "USD",
        leadTimeHours: 0,
        needsDate: true,
        needsTime: false,
        dateRange: "stay",
        weekdays: [1, 3, 5],
        maxPerStay: 4,
        turnover: null,
        image: null,
      },
      {
        id: "00000000-0000-4000-8000-0000000000e3",
        name: es ? "Salida tarde" : "Late checkout",
        description: es ? "Quédate hasta las 2 pm." : "Stay until 2 pm.",
        language,
        price: 15000,
        currency: "CRC",
        leadTimeHours: 12,
        needsDate: false,
        needsTime: false,
        dateRange: "stay",
        weekdays: [1, 2, 3, 4, 5, 6, 7],
        maxPerStay: 1,
        turnover: "late_checkout",
        image: null,
      },
    ],
  };
}
