# Product Vision

> **Status:** Draft v1.0 (commission network) · **Owner:** Founder · **Last updated:** 2026-12-08 ·
> **Related:** [Business model](business-model.md) · [Personas](personas.md) · [PRD](prd.md) · [Roadmap](roadmap.md) · [UI plan](../plans/commission-network-ui-integration.md)

On 2026-12-07 the partners decided that Guidesk earns its money from commissions paid by a curated
network of local businesses. The founder settled the details on 2026-12-08. The network is called
**Guidesk Benefits**. This document replaces the vision of 2026-11-13, which was built around an AI
concierge on the rental platforms' chats and a services marketplace.

## Vision

Every guest gets a clear guide to the house they are staying in and saves money at the best local
businesses. Every host gets that guide for little or nothing and earns a share of what their guests
spend. Every local business gets new customers who walk in with a code.

## The problem

Three groups meet in a tourist town like La Fortuna, and none of them is well served.

- **Hosts answer the same questions every stay.** Check-in, the access code, Wi-Fi, the address,
  where to eat. The answers live in listing text, phone notes and the host's memory. Guests do not
  read long house manuals, so hosts answer in chat anyway, often at night and in a second language.
  Hosts also recommend restaurants and tours every day and earn nothing from it.
- **Guests do not know where to go.** They arrive tired, look for the access code in long message
  threads, and pick restaurants and tours from generic lists. They pay full price.
- **Local businesses depend on word of mouth.** A soda, a souvenir shop or a small tour operator
  near the rentals has no simple way to reach the guests staying next door. Big platforms charge
  high commissions and need system integrations.

## The solution

Guidesk has three parts. The first is the hook, the second is the business, and the third makes the
second work.

1. **The guest guide.** A mobile guide for each house: a check-in card with the access method and
   code, Wi-Fi, the written address with a map, blocks with photos, extras the host offers, and an
   emergency page. Guests open it from a link or a QR code, with no app and no account. A chat
   answers only from what the host wrote, and sends the guest to the host when it does not know.
   The guide costs the host little or nothing.
2. **Guidesk Benefits.** Each stay gets one benefits code that works at every business in the
   network. The guest shows the code at the cash desk and gets the offer's discount. The business
   registers the purchase with the amount, an invoice photo and its location. The guest earns
   points, redeemed for souvenirs at network souvenir shops. Guidesk earns a commission on every
   registered purchase, and the host gets a share in money.
3. **The network's operations.** Guidesk admins add every business and set each offer's
   percentages. Each business gets a monthly statement and pays by transfer or SINPE Móvil.
   Guidesk pays each host their share 45 business days after each purchase, only from what the
   business has paid. An admin portal runs all of it.

```mermaid
flowchart LR
    host["Host<br/>(host portal)"] -- "guide, stays, extras" --> guide["Guest guide"]
    guest["Guest"] -- "opens" --> guide
    guide -- "benefits code" --> guest
    guest -- "shows the code,<br/>pays less" --> business["Network business<br/>(provider panel)"]
    business -- "registers the purchase<br/>(amount, invoice photo, location)" --> guidesk["Guidesk<br/>(admin portal)"]
    guidesk -- "points" --> guest
    business -- "monthly statement,<br/>paid before the 10th" --> guidesk
    guidesk -- "host share,<br/>45 business days later" --> host
```

Guidesk does not integrate with Airbnb or with the businesses' systems. It only reads and exports
calendars by iCal. Since 2026-12-08 the platforms' policies are therefore background on the risk to
the host's listing, not product requirements (see [Strategic bets](#strategic-bets) and the
[business model risks](business-model.md#6-key-business-risks)).

## Who it is for

| Group | Main need | Guidesk promise |
|---|---|---|
| Hosts and property managers in La Fortuna (Airbnb, Booking.com, Vrbo) | A guide that is ready fast, fewer repeated questions, extra income | A guide loaded in minutes (by hand or from an Excel template), a chat that answers from it, and a share in money of what guests buy in the network. Free for up to 2 properties. |
| Guests | The house's information in one screen, and good local places | Check-in, Wi-Fi and directions without searching, answers from the host's guide, discounts in the zone, and points for souvenirs |
| Network businesses (restaurants, souvenir shops, tours) | New customers without new systems | Guests who arrive with a code, a phone page to validate and register purchases, no monthly or entry fee, and a commission only on registered purchases |
| The Guidesk team | Run the network with few people | One admin portal for businesses, offers, audits, collections, payouts and plans |

Details are in [Personas](personas.md).

## Positioning

> For short-term rental hosts and managers in La Fortuna, **Guidesk** is a free or low-cost house
> guide that comes with **Guidesk Benefits**: one code per stay that gives guests discounts at a
> curated network of local businesses and pays the host a share of what they spend. Unlike
> guidebook tools that charge per unit and leave the host's recommendations unpaid, Guidesk is paid
> by the businesses, speaks Spanish and English, and needs no integration with the platforms or
> with the businesses' systems.

## Differentiators

1. **The guide is the hook, not the product.** Free for up to 2 properties, and USD 5 or USD 10 per
   property for more AI replies. The businesses pay for the network.
2. **One code for the whole network.** One code per stay, valid in every business from the booking
   until 30 days after check-out, with a short code and a QR. No guest account and no guest name
   shared with businesses.
3. **The host earns money from day one.** Each offer sets a host commission. It is paid by transfer
   or SINPE Móvil, not as credit.
4. **No integrations for anyone.** Businesses use a page on their phone's browser, with nothing to
   install. Hosts load properties by hand or from Excel. Calendars come in and go out by iCal.
5. **Curated and local.** Only Guidesk admins add businesses and offers. A business that does not
   register its purchases is warned once and removed the second time.
6. **Built for Costa Rica first.** Spanish and English, colones, SINPE Móvil, the provincia, cantón
   and distrito address format for the migration form, and Costa Rica business days for payouts.

## What Guidesk is not

- **Not a PMS or channel manager.** Guidesk does not manage prices, availability or bookings on the
  platforms. It shows the stays it knows, imports them by iCal, and exports the stays created in
  Guidesk by iCal.
- **Not a chat on the platforms.** There is no conversation inbox and no reply copilot. Human
  contact stays on the booking platform. The guide's chat answers only from the guide.
- **Not a booking or payments platform.** Guests pay businesses at the business and pay hosts for
  extras directly. WhatsApp bookings at network businesses carry no payment and no commission.
  Guidesk never moves a reservation or its payment off the booking platform.
- **Not an open marketplace.** Hosts do not add businesses, businesses do not list themselves, and
  there are no rankings or paid placements.
- **Not for hotels.**

## North Star metric

**Registered network purchases per stay** (proposed; confirm with pilot data).

It only grows when the guide gets opened, the guest finds the Benefits code useful, and the business
registers the purchase. The supporting metrics follow the same order, guide value first:

1. guide opens per stay, and the share of stays with the guide opened;
2. questions the chat answered from the guide;
3. network sales and guest savings;
4. statement collection rate (businesses that pay before the 10th).

Definitions and pilot targets are in the [PRD](prd.md#8-success-metrics).

## Strategic bets

1. **A cheap, excellent guide gets shared with every guest.** Hosts send the link in the platform's
   scheduled messages and leave the printed QR in the house, because the guide saves them questions.
2. **Guests will use one code when the discount is clear and the code is in the guide.** The code
   is on the guide's Benefits tab from the booking until 30 days after check-out, with the
   businesses by category and distance.
3. **Businesses will register purchases when the commission is low and the rules are clear.** The
   invoice photo, the required location, the heavy-use warnings and the guests' «¿Falta una
   compra?» reports keep it honest.
4. **A money share makes hosts promote the guide.** The share is small per stay, and it is real
   money on a predictable schedule.
5. **One zone can be run by a small team, and the design repeats.** The pilot is La Fortuna with
   10 to 15 businesses and about 100 properties. The product is designed to hold 50 zones without a
   rewrite.
6. **Official channels keep hosts safe.** Guidesk reads and exports iCal calendars and does nothing
   else on the platforms. The guide stays optional, and access to the property never depends on a
   purchase, a registration or a third-party app. The remaining risk to the host's listing is
   recorded as a risk in [platform policies](../research/platform-policies.md), not built as rules.

Each bet has validation criteria in the [roadmap](roadmap.md#the-la-fortuna-pilot) and open items
in the [open questions](../open-questions.md) log.

---

*Change log:*
- 2026-11-13: first version (guide, agent and marketplace).
- 2026-12-08: rewritten for the commission network (Guidesk Benefits).
- 2026-12-27: the code is valid from the booking until 30 days after check-out (founder).
