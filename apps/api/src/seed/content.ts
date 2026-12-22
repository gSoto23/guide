/**
 * Synthetic content for the seeded workspace (feature 014 US3, research R13). Written by hand: no AI
 * runs when the seed is created. Every name, code, and place below is fictional or generic; guests
 * have first names only and no contact details. The content follows the platform rules: extras are
 * optional, nothing asks for a deposit, and nothing moves a booking or its payment off the platform.
 */
export type SeedLanguage = "es" | "en";

/** A text block: a paragraph, or a bulleted list. `{door}` marks the locked code. */
export type SeedBlock = string | { list: string[] };

export interface SeedItem {
  topics?: string[];
  texts: Record<SeedLanguage, SeedBlock[]>;
  /** Spec 037: a numbered step (its first line is its title), with an optional photo. */
  step?: { photo?: string };
  /** Spec 037: a local tip. Fictional places only, so it has no link. */
  recommendation?: {
    name: string;
    category: "restaurant" | "grocery" | "beach" | "activity" | "shopping";
    address: string;
    personalTip: boolean;
  };
  /** Spec 037: added after the guide's first version, so «Versiones» has a history. */
  addedLater?: boolean;
  /**
   * Spec 039 FR-013: the drawn video (`video.ts`) or PDF (`pdf.ts`); its one paragraph is the
   * video's caption or the document's title.
   */
  file?: "video" | "document";
  /** Spec 039 FR-013: in the draft only, so the guide has unpublished changes. */
  unpublished?: boolean;
}

type SeedSectionKind =
  | "arrival"
  | "wifi"
  | "house_rules"
  | "appliances"
  | "amenities"
  | "parking"
  | "local_recommendations"
  | "emergency"
  | "checkout";

interface SeedExtra {
  name: Record<SeedLanguage, string>;
  description: Record<SeedLanguage, string>;
  price: number;
  /** Per day for rentals; per stay otherwise. */
  needsDate: boolean;
  maxPerStay: number;
  /** Its photo in `assets/` (spec 031b US5); an extra can have none. */
  photo?: string;
  /** Spec 037: the options a host can set on an extra. */
  needsTime?: boolean;
  leadTimeHours?: number;
  preApproved?: boolean;
  turnover?: "early_check_in" | "late_checkout";
  visible?: boolean;
}

/**
 * An upcoming stay besides the one every house has (spec 037). A stay without a guest reads as one
 * a calendar brought in: the host still has to type who is coming.
 */
interface SeedUpcomingStay {
  inDays: number;
  nights: number;
  channel: "Airbnb" | "Booking.com" | "Vrbo" | "Directo";
  guest: { name: string; count: number } | null;
}

export interface SeedProperty {
  key: "brisa" | "loft" | "completa";
  name: string;
  addressLine1: string;
  city: string;
  region: string;
  postalCode: string;
  /** Spec 028 FR-008a: every house has its pin (near the town; neither is in a Benefits zone). */
  pin: { latitude: number; longitude: number };
  timeZone: string;
  checkInTime: string;
  checkoutTime: string;
  maxGuests: number;
  /** The 5-digit Costa Rica district; `city` and `region` are its cantón and provincia. */
  districtCode: string;
  coverAlt: string;
  /** Fictional; stored only as vault ciphertext. */
  doorCode: string;
  /**
   * The house data's check-in card (spec 031b FR-010, spec 037). `doorCode` is the code the method
   * asks for: the keybox's or the gate's; a reception house keeps it as a door code in its guide.
   */
  checkIn: { method: "keybox" | "gate" | "reception"; note: string };
  /** Spec 037: fictional, for the guide's emergency page. */
  healthCenter: {
    name: string;
    hours: string;
    pin: { latitude: number; longitude: number };
  };
  wifiNetwork: string;
  /**
   * Shown to every guest by design (the schema allows a public Wi-Fi value). A neutral placeholder,
   * not a password-like literal, so secret scanners stay quiet (lesson from spec 004).
   */
  wifiShown: string;
  sections: Partial<Record<SeedSectionKind, SeedItem[]>>;
  /** Spec 031b US5: the cover, and image items after a block's texts, from `assets/`. */
  cover: string;
  images?: Partial<Record<SeedSectionKind, readonly string[]>>;
  extras: SeedExtra[];
  upcomingStays?: readonly SeedUpcomingStay[];
  /** Days from today to the current stay's checkout, 3 unless set. */
  currentStayDays?: number;
  /** Busier properties get more guest questions a day. */
  questionsPerDay: number;
}

/**
 * Where «WhatsApp» opens for the seed's host and health centers: no Costa Rica number starts with
 * a zero, so it can never reach a person (spec 037 FR-006).
 */
export const SEED_PHONE = "50600000000";

export const SEED_GUEST_NAMES = [
  "Emily",
  "Lucas",
  "Sofía",
  "Daniel",
  "Mariana",
  "Noah",
  "Valeria",
  "Liam",
  "Camila",
  "Ethan",
  "Isabella",
  "Mateo",
] as const;

const PICKUP: Record<SeedLanguage, string> = {
  es: "Traslado al aeropuerto",
  en: "Airport pickup",
};
const CLEANING: Record<SeedLanguage, string> = { es: "Limpieza extra", en: "Extra cleaning" };

export const SEED_PROPERTIES: readonly SeedProperty[] = [
  {
    key: "brisa",
    name: "Casa Brisa",
    addressLine1: "Santa Teresa, 150 m norte del supermercado, portón de madera número 12",
    city: "Puntarenas",
    region: "Puntarenas",
    postalCode: "60111",
    districtCode: "60111",
    coverAlt: "Terraza de madera con vista al mar",
    pin: { latitude: 9.6436, longitude: -85.1684 },
    timeZone: "America/Costa_Rica",
    checkInTime: "15:00",
    checkoutTime: "11:00",
    maxGuests: 6,
    doorCode: "4821",
    checkIn: {
      method: "gate",
      note: "El teclado está a la derecha del portón. Empújalo hasta oír el clic.",
    },
    healthCenter: {
      name: "Clínica de Prueba del Pueblo",
      hours: "Lunes a viernes, 7:00 a 16:00",
      pin: { latitude: 9.6571, longitude: -85.1622 },
    },
    wifiNetwork: "CasaBrisa-5G",
    wifiShown: "PRUEBA-1111",
    questionsPerDay: 4,
    cover: "cover-casa-brisa.webp",
    sections: {
      arrival: [
        {
          topics: ["arrival", "access"],
          texts: {
            es: [
              "La casa está en la calle principal de Santa Teresa, 150 m al norte del supermercado: un portón de madera con el número 12.",
              "El código de la puerta es {door}. Escríbelo en el teclado junto al portón y empuja.",
              "Si llegas de noche, la luz de la entrada se enciende sola al acercarte.",
            ],
            en: [
              "The house is on Santa Teresa's main road, 150 m north of the supermarket: a wooden gate with the number 12.",
              "The door code is {door}. Enter it on the keypad next to the gate and push.",
              "If you arrive at night, the entrance light turns on by itself as you get close.",
            ],
          },
        },
      ],
      wifi: [
        {
          topics: ["wifi"],
          texts: {
            es: [
              "El router del wifi está en la sala, junto al televisor. Si la señal se cae, desconéctalo 30 segundos.",
            ],
            en: [
              "The Wi-Fi router is in the living room, next to the TV. If the signal drops, unplug it for 30 seconds.",
            ],
          },
        },
      ],
      house_rules: [
        {
          topics: ["parties", "quiet_hours", "smoking", "pets"],
          texts: {
            es: [
              {
                list: [
                  "No se permiten fiestas ni eventos.",
                  "Horas de silencio de 22:00 a 7:00.",
                  "No se fuma dentro de la casa.",
                  "Mascotas bajo consulta con el anfitrión.",
                ],
              },
            ],
            en: [
              {
                list: [
                  "No parties or events.",
                  "Quiet hours from 10 p.m. to 7 a.m.",
                  "No smoking inside the house.",
                  "Pets only after checking with the host.",
                ],
              },
            ],
          },
        },
      ],
      appliances: [
        {
          topics: ["air_conditioning", "coffee"],
          texts: {
            es: [
              "Cada cuarto tiene aire acondicionado. El control está en la mesa de noche: usa el modo «Cool» a 24 °C.",
              "La cafetera usa café molido; los filtros están en la gaveta de arriba del fregadero.",
            ],
            en: [
              "Each bedroom has air conditioning. The remote is on the nightstand: use Cool mode at 24 °C.",
              "The coffee maker takes ground coffee; filters are in the drawer above the sink.",
            ],
          },
        },
      ],
      amenities: [
        {
          topics: ["pool", "towels", "bbq"],
          texts: {
            es: [
              {
                list: [
                  "Piscina pequeña, sin salvavidas.",
                  "Toallas de playa en el armario del pasillo.",
                  "Parrilla de gas en la terraza.",
                  "Dos tablas de surf para principiantes en la bodega.",
                ],
              },
            ],
            en: [
              {
                list: [
                  "Small pool, no lifeguard.",
                  "Beach towels in the hallway closet.",
                  "Gas grill on the terrace.",
                  "Two beginner surfboards in the storage room.",
                ],
              },
            ],
          },
        },
      ],
      parking: [
        {
          topics: ["parking"],
          texts: {
            es: ["Hay espacio para dos carros dentro del portón."],
            en: ["There is room for two cars inside the gate."],
          },
        },
      ],
      local_recommendations: [
        {
          topics: ["beach", "food"],
          texts: {
            es: [
              "La playa está a 3 minutos caminando por el sendero frente a la casa.",
              "Para comer cerca: la soda de la esquina sirve casado típico al mediodía, y la panadería del pueblo abre a las 6:00.",
            ],
            en: [
              "The beach is a 3-minute walk down the path in front of the house.",
              "To eat nearby: the corner soda serves a traditional casado at lunch, and the village bakery opens at 6 a.m.",
            ],
          },
        },
      ],
      emergency: [
        {
          topics: ["emergency_number", "medical"],
          texts: {
            es: [
              "En una emergencia llama al 911.",
              "El centro de salud más cercano está en Cóbano, a unos 15 minutos en carro.",
            ],
            en: [
              "In an emergency, call 911.",
              "The nearest health center is in Cóbano, about 15 minutes by car.",
            ],
          },
        },
      ],
      checkout: [
        {
          topics: ["checkout_steps"],
          texts: {
            es: [
              {
                list: [
                  "Salida hasta las 11:00.",
                  "Deja los platos en el fregadero; no hace falta lavarlos.",
                  "Saca la basura al basurero de la entrada.",
                  "Cierra el portón al salir.",
                ],
              },
            ],
            en: [
              {
                list: [
                  "Checkout by 11 a.m.",
                  "Leave the dishes in the sink; no need to wash them.",
                  "Take the trash to the bin at the entrance.",
                  "Close the gate when you leave.",
                ],
              },
            ],
          },
        },
      ],
    },
    extras: [
      {
        name: PICKUP,
        description: {
          es: "Te recogemos en el aeropuerto y te traemos a la casa. Coordina la hora con tu anfitrión.",
          en: "We pick you up at the airport and bring you to the house. Arrange the time with your host.",
        },
        price: 85,
        needsDate: true,
        maxPerStay: 2,
        photo: "extra-pickup.webp",
      },
      {
        name: CLEANING,
        description: {
          es: "Una limpieza completa durante tu estadía, con cambio de sábanas y toallas.",
          en: "A full cleaning during your stay, with fresh sheets and towels.",
        },
        price: 35,
        needsDate: true,
        maxPerStay: 3,
        photo: "extra-cleaning.webp",
      },
      {
        name: { es: "Alquiler de tabla de surf", en: "Surfboard rental" },
        description: {
          es: "Tabla de 8 pies con correa, por día. Ideal para principiantes.",
          en: "An 8-foot board with a leash, per day. Good for beginners.",
        },
        price: 15,
        needsDate: true,
        maxPerStay: 7,
        photo: "extra-surf.webp",
      },
    ],
  },
  {
    key: "loft",
    name: "Loft Escazú",
    addressLine1: "Condominio Las Colinas, torre B, apartamento 7",
    city: "Escazú",
    region: "San José",
    postalCode: "10201",
    districtCode: "10201",
    coverAlt: "Balcón con silla colgante y vista a la ciudad",
    pin: { latitude: 9.9186, longitude: -84.1393 },
    timeZone: "America/Costa_Rica",
    checkInTime: "14:00",
    checkoutTime: "11:00",
    maxGuests: 3,
    doorCode: "7395",
    checkIn: {
      method: "reception",
      note: "Da tu nombre en la caseta; el guarda tiene la lista de llegadas.",
    },
    healthCenter: {
      name: "Clínica de Prueba Las Colinas",
      hours: "Todos los días, 7:00 a 22:00",
      pin: { latitude: 9.9241, longitude: -84.1402 },
    },
    wifiNetwork: "LoftEscazu",
    wifiShown: "PRUEBA-2222",
    questionsPerDay: 2,
    cover: "cover-loft-escazu.webp",
    sections: {
      arrival: [
        {
          topics: ["arrival", "access"],
          texts: {
            es: [
              "Muestra tu nombre en la caseta del condominio; el guarda tiene la lista de llegadas.",
              "Sube a la torre B, piso 2. El código de la puerta del apartamento 7 es {door}.",
            ],
            en: [
              "Give your name at the condominium gatehouse; the guard has the arrivals list.",
              "Go up to tower B, floor 2. The code for apartment 7's door is {door}.",
            ],
          },
        },
      ],
      wifi: [
        {
          topics: ["wifi"],
          texts: {
            es: [
              "El router del wifi está en el mueble de la entrada. Si la señal se cae, desconéctalo 30 segundos.",
            ],
            en: [
              "The Wi-Fi router is on the cabinet by the door. If the signal drops, unplug it for 30 seconds.",
            ],
          },
        },
      ],
      house_rules: [
        {
          topics: ["quiet_hours", "smoking", "visitors"],
          texts: {
            es: [
              {
                list: [
                  "Horas de silencio del condominio: de 22:00 a 7:00.",
                  "No se fuma en el apartamento ni en los balcones.",
                  "Las visitas se registran en la caseta.",
                ],
              },
            ],
            en: [
              {
                list: [
                  "Condominium quiet hours: 10 p.m. to 7 a.m.",
                  "No smoking in the apartment or on the balcony.",
                  "Visitors sign in at the gatehouse.",
                ],
              },
            ],
          },
        },
      ],
      appliances: [
        {
          topics: ["washer"],
          texts: {
            es: ["La lavadora está en el cuarto de pilas; el detergente está en el estante."],
            en: ["The washer is in the laundry room; detergent is on the shelf."],
          },
        },
      ],
      amenities: [
        {
          topics: ["gym", "pool"],
          texts: {
            es: [
              { list: ["Gimnasio del condominio de 6:00 a 21:00.", "Piscina en el primer piso."] },
            ],
            en: [{ list: ["Condominium gym from 6 a.m. to 9 p.m.", "Pool on the ground floor."] }],
          },
        },
        {
          unpublished: true,
          texts: {
            es: ["Nuevo: cafetera de cápsulas en la cocina, con cápsulas de cortesía."],
            en: ["New: a capsule coffee maker in the kitchen, with complimentary capsules."],
          },
        },
      ],
      parking: [
        {
          topics: ["parking"],
          texts: {
            es: ["Tu espacio es el número 14 del sótano."],
            en: ["Your spot is number 14 in the basement."],
          },
        },
      ],
      local_recommendations: [
        {
          topics: ["food", "shopping"],
          texts: {
            es: [
              "Hay un centro comercial con supermercado a 5 minutos en carro, y varias cafeterías en la calle principal.",
            ],
            en: [
              "There is a mall with a supermarket 5 minutes away by car, and several cafés on the main street.",
            ],
          },
        },
      ],
      emergency: [
        {
          topics: ["emergency_number"],
          texts: {
            es: ["En una emergencia llama al 911. La caseta del condominio atiende las 24 horas."],
            en: ["In an emergency, call 911. The condominium gatehouse is staffed 24 hours."],
          },
        },
      ],
      checkout: [
        {
          topics: ["checkout_steps"],
          texts: {
            es: [{ list: ["Salida hasta las 11:00.", "Deja la tarjeta del parqueo en la mesa."] }],
            en: [{ list: ["Checkout by 11 a.m.", "Leave the parking card on the table."] }],
          },
        },
      ],
    },
    extras: [
      {
        name: PICKUP,
        description: {
          es: "Te recogemos en el aeropuerto internacional y te traemos al condominio.",
          en: "We pick you up at the international airport and bring you to the condominium.",
        },
        price: 40,
        needsDate: true,
        maxPerStay: 2,
        photo: "extra-pickup.webp",
      },
      {
        name: CLEANING,
        description: {
          es: "Una limpieza completa durante tu estadía, con cambio de sábanas.",
          en: "A full cleaning during your stay, with fresh sheets.",
        },
        price: 35,
        needsDate: true,
        maxPerStay: 3,
        photo: "extra-cleaning.webp",
      },
    ],
  },
  {
    // Spec 031b US4: the test house staging checks start from. Every part a guest or the builder
    // shows is filled in: pin, keybox, Wi-Fi, a guide in both languages and a shared block.
    key: "completa",
    name: "Casa Prueba Completa",
    addressLine1: "Santa Teresa, 300 m oeste de la escuela, casa celeste",
    city: "Puntarenas",
    region: "Puntarenas",
    postalCode: "60111",
    districtCode: "60111",
    coverAlt: "Casa celeste de madera entre árboles y flores",
    pin: { latitude: 9.6503, longitude: -85.1611 },
    timeZone: "America/Costa_Rica",
    checkInTime: "15:00",
    checkoutTime: "10:00",
    maxGuests: 4,
    doorCode: "2580",
    checkIn: {
      method: "keybox",
      note: "La caja de llaves está a la izquierda de la puerta, detrás de la maceta grande.",
    },
    healthCenter: {
      name: "Clínica de Prueba del Pueblo",
      hours: "Lunes a viernes, 7:00 a 16:00",
      pin: { latitude: 9.6571, longitude: -85.1622 },
    },
    wifiNetwork: "CasaPruebaCompleta",
    wifiShown: "PRUEBA-3333",
    questionsPerDay: 2,
    cover: "cover-test-house.webp",
    images: {
      arrival: ["item-keybox.webp"],
      wifi: ["item-router.webp"],
      appliances: ["item-coffee.webp", "item-washer.webp"],
      amenities: ["item-pool.webp", "item-bbq.webp"],
    },
    // Spec 037: a host who filled in everything, so every topic of the guide is covered.
    sections: {
      arrival: [
        {
          texts: {
            es: [
              "La casa es la celeste, 300 m al oeste de la escuela. Usa Waze o Google Maps con los botones de «Cómo llegar»: el pin está sobre la puerta.",
              "Las llaves están en la caja de llaves junto a la puerta. El código es {door}.",
            ],
            en: [
              "It's the light-blue house, 300 m west of the school. Use Waze or Google Maps from the directions buttons: the pin is on the door.",
              "The keys are in the keybox next to the door. The code is {door}.",
            ],
          },
        },
        {
          step: { photo: "block-arrival.webp" },
          texts: {
            es: ["Busca la puerta de madera", "Está al fondo del jardín, después de las flores."],
            en: ["Find the wooden door", "It's at the end of the garden, past the flowers."],
          },
        },
        {
          step: { photo: "item-keybox.webp" },
          texts: {
            es: ["Abre la caja de llaves", "Marca el código y baja la tapa con el pulgar."],
            en: ["Open the keybox", "Enter the code and pull the cover down with your thumb."],
          },
        },
        {
          step: {},
          texts: {
            es: ["Guarda las llaves", "Cierra la caja y mueve los números al salir."],
            en: ["Keep the keys with you", "Close the box and scramble the numbers."],
          },
        },
        {
          file: "video",
          texts: {
            es: ["Así se abre la caja de llaves, en seis segundos."],
            en: ["How to open the keybox, in six seconds."],
          },
        },
        // The steps, the video and the PDF in one block, so one page shows all three.
        {
          file: "document",
          texts: {
            es: ["Reglas de la casa para imprimir, para leer al llegar"],
            en: ["House rules to print, to read when you arrive"],
          },
        },
        {
          texts: {
            es: [
              "¿Llegas antes de las 15:00? Puedes dejar las maletas en la bodega desde las 11:00.",
            ],
            en: [
              "Arriving before 3 p.m.? You can leave your luggage in the storage room from 11 a.m.",
            ],
          },
        },
      ],
      wifi: [
        {
          texts: {
            es: [
              "El router del wifi está en el pasillo. Si la señal se cae, desconéctalo 30 segundos y vuelve a conectarlo.",
            ],
            en: [
              "The Wi-Fi router is in the hallway. If the signal drops, unplug it for 30 seconds and plug it back in.",
            ],
          },
        },
      ],
      house_rules: [
        {
          texts: {
            es: [
              {
                list: [
                  "No se permiten fiestas ni eventos.",
                  "Horas de silencio de 22:00 a 7:00.",
                  "No se permite fumar dentro de la casa.",
                  "No se permiten mascotas.",
                  "Separa la basura: orgánico en el verde, reciclaje en el azul.",
                ],
              },
            ],
            en: [
              {
                list: [
                  "No parties or events.",
                  "Quiet hours from 10 p.m. to 7 a.m.",
                  "No smoking inside the house.",
                  "No pets.",
                  "Sort the trash: organic in the green bin, recycling in the blue one.",
                ],
              },
            ],
          },
        },
      ],
      appliances: [
        {
          texts: {
            es: [
              "Aire acondicionado: el control está en la mesa de noche. Usa el modo «Cool» a 24 °C y cierra las ventanas.",
              "Agua caliente: el calentador de la ducha se enciende con el botón rojo del baño; espera 5 minutos.",
            ],
            en: [
              "Air conditioning: the remote is on the nightstand. Use Cool mode at 24 °C and close the windows.",
              "Hot water: the red switch in the bathroom turns on the shower's water heater; wait 5 minutes.",
            ],
          },
        },
        {
          texts: {
            es: [
              "La lavadora está en la pila de atrás; el detergente está en el estante de arriba.",
              "Hay café molido y un chorreador en la cocina.",
              "El televisor tiene Netflix; entra con tu propia cuenta y ciérrala al salir.",
            ],
            en: [
              "The washing machine is by the back sink; detergent is on the shelf above it.",
              "There's ground coffee and a pour-over stand in the kitchen.",
              "The TV has Netflix; sign in with your own account and sign out when you leave.",
            ],
          },
        },
      ],
      amenities: [
        {
          texts: {
            es: [
              {
                list: [
                  "Piscina pequeña, sin salvavidas.",
                  "Toallas de playa en el baño.",
                  "Parrilla de carbón en la terraza; el carbón está en la bodega.",
                  "Cuna y silla alta, gratis: pídelas antes de llegar.",
                ],
              },
            ],
            en: [
              {
                list: [
                  "Small pool, no lifeguard.",
                  "Beach towels in the bathroom.",
                  "Charcoal grill on the terrace; charcoal is in the storage room.",
                  "Free crib and high chair: ask for them before you arrive.",
                ],
              },
            ],
          },
        },
        {
          addedLater: true,
          texts: {
            es: ["Hay un adaptador de enchufe para Europa en la primera gaveta de la cocina."],
            en: ["There's a plug adapter for Europe in the kitchen's first drawer."],
          },
        },
      ],
      parking: [
        {
          texts: {
            es: ["Parquea frente a la casa: caben dos carros bajo techo."],
            en: ["Park in front of the house: there's covered parking for two cars."],
          },
        },
      ],
      local_recommendations: [
        {
          texts: {
            es: [
              "Playa Hermosa está a 5 minutos caminando; al atardecer hay buenas olas para surf.",
              "Para la compra, el supermercado del centro abre de 7:00 a 21:00.",
            ],
            en: [
              "Playa Hermosa is a 5-minute walk; the waves are good for surfing at sunset.",
              "For groceries, the supermarket in the center is open from 7 a.m. to 9 p.m.",
            ],
          },
        },
        {
          recommendation: {
            name: "Restaurante El Almendro (ficticio)",
            category: "restaurant",
            address: "Frente a la plaza, 400 m al sur de la casa",
            personalTip: true,
          },
          texts: { es: [], en: [] },
        },
        {
          recommendation: {
            name: "Mirador La Ventana (ficticio)",
            category: "activity",
            address: "Camino al mirador, 2 km al norte",
            personalTip: true,
          },
          texts: { es: [], en: [] },
        },
        {
          recommendation: {
            name: "Minisúper La Esquina (ficticio)",
            category: "grocery",
            address: "Cruce de la escuela, 300 m al este",
            personalTip: false,
          },
          texts: { es: [], en: [] },
        },
      ],
      emergency: [
        {
          texts: {
            es: [
              "En una emergencia llama al 911.",
              "La clínica más cercana está a 5 minutos en carro; la farmacia queda al lado.",
              "El extintor está junto a la cocina y el botiquín, en el baño.",
              "Para lo demás, escríbele a tu anfitrión por la plataforma de tu reserva.",
            ],
            en: [
              "In an emergency, call 911.",
              "The nearest clinic is 5 minutes away by car; the pharmacy is next to it.",
              "The fire extinguisher is by the kitchen and the first-aid kit is in the bathroom.",
              "For anything else, message your host through your booking platform.",
            ],
          },
        },
      ],
      checkout: [
        {
          step: {},
          texts: {
            es: ["Lava lo que usaste", "Deja los platos en el escurridor."],
            en: ["Wash what you used", "Leave the dishes on the rack."],
          },
        },
        {
          step: {},
          texts: {
            es: ["Apaga todo", "Las luces, el aire y el calentador de agua."],
            en: ["Turn everything off", "The lights, the AC and the water heater."],
          },
        },
        {
          step: { photo: "item-keybox.webp" },
          texts: {
            es: ["Devuelve las llaves", "Déjalas en la caja a más tardar a las 10:00."],
            en: ["Return the keys", "Leave them in the keybox by 10 a.m."],
          },
        },
        {
          texts: {
            es: ["¿Quieres una salida tardía? Pídela en Extras el día antes."],
            en: ["Need a late checkout? Ask for it in Extras the day before."],
          },
        },
      ],
    },
    extras: [
      {
        name: PICKUP,
        description: {
          es: "Te recogemos en el aeropuerto y te traemos a la casa.",
          en: "We pick you up at the airport and bring you to the house.",
        },
        price: 85,
        needsDate: true,
        needsTime: true,
        leadTimeHours: 48,
        maxPerStay: 2,
        photo: "extra-pickup.webp",
      },
      {
        name: CLEANING,
        description: {
          es: "Una limpieza completa durante tu estadía.",
          en: "A full cleaning during your stay.",
        },
        price: 30,
        needsDate: true,
        maxPerStay: 2,
        photo: "extra-cleaning.webp",
      },
      {
        name: { es: "Salida tardía", en: "Late checkout" },
        description: {
          es: "Quédate hasta las 13:00, si la casa está libre ese día.",
          en: "Stay until 1 p.m., if the house is free that day.",
        },
        price: 25,
        needsDate: false,
        leadTimeHours: 12,
        turnover: "late_checkout",
        maxPerStay: 1,
      },
      {
        name: { es: "Cuna y silla alta", en: "Crib and high chair" },
        description: {
          es: "Gratis. Las dejamos listas antes de que llegues.",
          en: "Free. We have them ready before you arrive.",
        },
        price: 0,
        needsDate: false,
        preApproved: true,
        maxPerStay: 1,
      },
      {
        // Hidden: the host sees it in «Extras», and no guest does.
        name: { es: "Masaje en la terraza", en: "Massage on the terrace" },
        description: {
          es: "Una hora, con terapeuta de la zona. Todavía sin publicar.",
          en: "One hour, with a local therapist. Not published yet.",
        },
        price: 60,
        needsDate: true,
        needsTime: true,
        leadTimeHours: 24,
        maxPerStay: 2,
        visible: false,
      },
    ],
    // Long enough for a few days of testing with one stay link (spec 037 FR-003).
    currentStayDays: 9,
    upcomingStays: [
      { inDays: 17, nights: 4, channel: "Airbnb", guest: null },
      { inDays: 24, nights: 3, channel: "Booking.com", guest: { name: "Camila", count: 4 } },
      { inDays: 38, nights: 7, channel: "Directo", guest: { name: "Noah", count: 2 } },
    ],
  },
];

/**
 * Spec 031b FR-010: «Parqueo y transporte», a shared block published in both languages and used by
 * Casa Brisa and Casa Prueba Completa; Loft Escazú leaves it out.
 */
export const SEED_SHARED_BLOCK = {
  name: "Parqueo y transporte",
  sectionKind: "parking",
  houses: ["brisa", "completa"] as readonly SeedProperty["key"][],
  items: [
    {
      topics: ["parking", "transport"],
      texts: {
        es: [
          "Desde el aeropuerto de Liberia son unas 3 horas y media en carro.",
          "En el pueblo hay taxis, y un bus a Cóbano sale cada hora desde la parada de la escuela.",
        ],
        en: [
          "From Liberia airport it's about three and a half hours by car.",
          "There are taxis in the village, and a bus to Cóbano leaves hourly from the school stop.",
        ],
      },
    },
  ] as readonly SeedItem[],
} as const;

/** Spec 031b US5: each block's photo, the same in every house. */
export const SEED_BLOCK_PHOTOS: Record<SeedSectionKind, string> = {
  arrival: "block-arrival.webp",
  wifi: "block-wifi.webp",
  house_rules: "block-house-rules.webp",
  appliances: "block-appliances.webp",
  amenities: "block-amenities.webp",
  parking: "block-parking.webp",
  local_recommendations: "block-local.webp",
  emergency: "block-emergency.webp",
  checkout: "block-checkout.webp",
};

/**
 * Guest questions by scenario, in both languages, with what the assistant did (the analytics
 * outcome). Topics and reasons use the product's values (spec 007, spec 010).
 */
export interface SeedQuestion {
  topic: string;
  decision: "answered" | "held";
  reason: string | null;
  weight: number;
  question: Record<SeedLanguage, string>;
  /** The assistant's reply, or its holding message when the guide can't answer (spec 025). */
  reply: Record<SeedLanguage, string>;
}

export const SEED_HOLDING: Record<SeedLanguage, string> = {
  es: "Escríbele a tu anfitrión por los mensajes de la plataforma de tu reserva.",
  en: "Please message your host through your booking platform.",
};

export const SEED_QUESTIONS: readonly SeedQuestion[] = [
  {
    topic: "wifi",
    decision: "answered",
    reason: null,
    weight: 6,
    question: { es: "¿Cuál es la clave del wifi?", en: "What's the Wi-Fi password?" },
    reply: {
      es: "La red y la contraseña están en la sección Wi-Fi de la guía.",
      en: "The network and password are in the guide's Wi-Fi section.",
    },
  },
  {
    topic: "arrival",
    decision: "answered",
    reason: null,
    weight: 5,
    question: { es: "¿A qué hora podemos llegar?", en: "What time can we arrive?" },
    reply: {
      es: "Puedes llegar desde la hora de entrada que indica la guía.",
      en: "You can arrive from the check-in time shown in the guide.",
    },
  },
  {
    topic: "appliances",
    decision: "answered",
    reason: null,
    weight: 3,
    question: { es: "¿Cómo enciendo el aire acondicionado?", en: "How do I turn on the AC?" },
    reply: {
      es: "El control está en la mesa de noche: usa el modo «Cool» a 24 °C.",
      en: "The remote is on the nightstand: use Cool mode at 24 °C.",
    },
  },
  {
    topic: "amenities",
    decision: "answered",
    reason: null,
    weight: 3,
    question: { es: "¿Hay toallas de playa?", en: "Are there beach towels?" },
    reply: {
      es: "Sí, están en el armario del pasillo.",
      en: "Yes, they're in the hallway closet.",
    },
  },
  {
    topic: "parking",
    decision: "answered",
    reason: null,
    weight: 2,
    question: { es: "¿Dónde podemos parquear?", en: "Where can we park?" },
    reply: {
      es: "El parqueo está explicado en la sección Parqueo de la guía.",
      en: "Parking is explained in the guide's Parking section.",
    },
  },
  {
    topic: "local_recommendations",
    decision: "answered",
    reason: null,
    weight: 3,
    question: { es: "¿Qué tours recomiendan?", en: "Which tours do you recommend?" },
    reply: {
      es: "La guía tiene una sección con los lugares que tu anfitrión recomienda cerca de la casa.",
      en: "The guide has a section with the places your host recommends near the house.",
    },
  },
  {
    topic: "checkout",
    decision: "answered",
    reason: null,
    weight: 2,
    question: {
      es: "¿Qué hacemos con la basura al salir?",
      en: "What do we do with the trash at checkout?",
    },
    reply: {
      es: "Sácala al basurero de la entrada; los pasos de salida están en la guía.",
      en: "Take it to the bin at the entrance; the checkout steps are in the guide.",
    },
  },
  {
    topic: "house_rules",
    decision: "answered",
    reason: null,
    weight: 2,
    question: { es: "¿Podemos traer a nuestro perro?", en: "Can we bring our dog?" },
    reply: {
      es: "Las reglas de la casa no permiten mascotas.",
      en: "The house rules don't allow pets.",
    },
  },
  {
    topic: "checkout",
    decision: "held",
    reason: "reservation_change",
    weight: 2,
    question: { es: "¿Podemos salir a las 2 de la tarde?", en: "Can we check out at 2 p.m.?" },
    reply: SEED_HOLDING,
  },
  {
    topic: "appliances",
    decision: "held",
    reason: "malfunction",
    weight: 1,
    question: {
      es: "La ducha del baño principal no tiene agua caliente.",
      en: "The main bathroom shower has no hot water.",
    },
    reply: SEED_HOLDING,
  },
  {
    topic: "other",
    decision: "held",
    reason: "complaint",
    weight: 1,
    question: {
      es: "Hay mucho ruido de una construcción cerca.",
      en: "There's a lot of noise from construction nearby.",
    },
    reply: SEED_HOLDING,
  },
  {
    topic: "other",
    decision: "held",
    reason: "money",
    weight: 1,
    question: {
      es: "¿Me pueden hacer una factura de la estadía?",
      en: "Can you send me an invoice for the stay?",
    },
    reply: SEED_HOLDING,
  },
  {
    topic: "emergency",
    decision: "held",
    reason: "emergency",
    weight: 0.3,
    question: {
      es: "Hay una fuga de agua en la cocina, ¿qué hago?",
      en: "There's a water leak in the kitchen, what do I do?",
    },
    reply: {
      es: "Si hay peligro, llama ya al número de emergencias. Escríbele también a tu anfitrión por los mensajes de la plataforma de tu reserva.",
      en: "If anyone is in danger, call the emergency number now. Please also message your host through your booking platform.",
    },
  },
  {
    topic: "other",
    decision: "held",
    reason: "not_confident",
    weight: 1.5,
    question: {
      es: "¿Tienen un adaptador de enchufe para Europa?",
      en: "Do you have a plug adapter for Europe?",
    },
    reply: SEED_HOLDING,
  },
];

/**
 * Spec 037: questions «Casa Prueba Completa» always has, by the reason the assistant couldn't answer,
 * so «Preguntas» shows one the host answered in the guide, one discarded and one still waiting.
 */
export const SEED_PINNED_QUESTIONS: readonly {
  daysAgo: number;
  reason: "not_confident" | "money" | "malfunction";
  language: SeedLanguage;
  hour: number;
  resolution: "saved" | "discarded" | null;
}[] = [
  { daysAgo: 20, reason: "money", language: "es", hour: 10, resolution: "discarded" },
  { daysAgo: 13, reason: "not_confident", language: "en", hour: 19, resolution: "saved" },
  { daysAgo: 1, reason: "malfunction", language: "es", hour: 9, resolution: null },
];

/** The host's own instructions for the assistant (spec 037); they hold nothing a guest can't see. */
export const SEED_ASSISTANT_INSTRUCTIONS =
  "Responde corto y amable. Si preguntan por la playa, recuerda que la piscina y la playa no tienen salvavidas.";
