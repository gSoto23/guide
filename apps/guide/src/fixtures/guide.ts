import type { GuestExtras, GuestGuide } from "@guidesk/contracts";

/**
 * A fictional guide for Lighthouse CI and local design work (feature 004 research R19). Served
 * only when GUIDE_FIXTURES=true, which no deployed stage sets.
 */
export const FIXTURE_PUBLIC_ID = "demoguidedemoguidedemoguid";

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
        items: [text("00000000-0000-4000-8000-000000000201", copy.wifi)],
      },
      {
        id: "00000000-0000-4000-8000-000000000003",
        kind: "house_rules",
        title: null,
        items: [text("00000000-0000-4000-8000-000000000301", copy.rules)],
      },
      {
        id: "00000000-0000-4000-8000-000000000004",
        kind: "appliances",
        title: null,
        items: [text("00000000-0000-4000-8000-000000000401", copy.appliances)],
      },
      {
        // Spec 025 FR-011: the host's tips stay in their guide section.
        id: "00000000-0000-4000-8000-000000000007",
        kind: "local_recommendations",
        title: null,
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
        items: [text("00000000-0000-4000-8000-000000000501", copy.emergency)],
      },
      {
        id: "00000000-0000-4000-8000-000000000006",
        kind: "checkout",
        title: null,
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
    wifi: { network: "CasaDemo", fieldId: null, password: null },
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
