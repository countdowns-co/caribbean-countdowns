import type { APIRoute } from "astro";
const md = `---
title: Cutting event emissions in the Caribbean
description: Shared attendee transport, renewable energy, carbon offsets, regional artists and low-carbon catering — the emissions playbook for Caribbean events.
url: https://caribbean.countdowns.co/blog/eco-events-emissions
---

# Cutting event emissions in the Caribbean

_Eco guide · dimension 1 of 5 · hub: https://caribbean.countdowns.co/blog/organize-eco-friendly-event_

Emissions are the biggest, most visible lever. Five things move the needle: how the crowd travels, how you power the site, who headlines, what's on the plates and what you offset. Attendee transport dwarfs the rest.

## Shared attendee transport
Fan travel generates ~38× more CO₂ than artist travel, hotels and gear combined (REVERB, 2024) — the single highest-impact item on the list. Organize at least one option, then promote it on every ticket, the website and socials.

Rule: make solo driving the least convenient option — carpools & shuttles get the closest parking.

Concrete examples of actions to implement:

- **Carsharing** — event code / drop-off zone with a local operator.
- **Taxi / VTC** — group flat rate + signposted pickup with a co-op or VTC; number on tickets.
- **Shuttle** — charter a bus company for loops from relay car parks.
- **Carpool** — event page on a carpool platform or a shared form; reserve the best parking for full cars.
- **Public transit** — ask the island bus network for event-day service or bundle a transit pass.
- **Active travel** — staffed bike parking + a walking/cycling map.

## Renewable or grid energy
Diesel generators are the biggest on-site emission source. Choose the source, size it to the real load, then publish your energy mix.

Rule: grid power first, solar + battery off-grid, diesel last.

Concrete examples of actions to implement:

- **Grid power** — use it wherever the venue allows it.
- **Solar + battery** — off-grid, rent solar + battery generators instead of diesel.
- **Right-sizing** — size units to the real load and sub-meter each stage.
- **Transparency** — publish your energy mix.

## Carbon offset programme
Island isolation makes some emissions unavoidable (artist flights, freight). For the average festival, covering them costs about €1–2 per ticket.

Rule: offset only what you can't cut, through a certified scheme, and publish the tonnes.

Concrete examples of actions to implement:

- **Certified scheme** — partner with a Gold Standard or VCS-certified scheme; avoid uncertified “offsets”.
- **Per-ticket levy** — a €1–2 levy per ticket is enough to cover the average festival footprint.
- **What to offset** — the unavoidable: artist flights and freight.
- **Publication** — publish the total tonnes offset alongside ticket sales: transparency is the point.

## Regional headliners
A long-haul intercontinental return flight ≈ 1.2 t CO₂e/person; a transatlantic act + crew can equal a 2,000-person festival's ground transport. Who you book decides how far the line-up flies.

Rule: book Caribbean and regional artists first.

Concrete examples of actions to implement:

- **Regional first** — prioritise Caribbean and regional artists when you build the line-up.
- **Inter-island flights** — they emit roughly 20× less than transatlantic routes.
- **Count the crew** — a transatlantic act with a crew of 5 can equal the ground-transport footprint of a 2,000-person festival.
- **Regional scene** — the line-up stays rooted in the region's own scene.

## Low-carbon catering
Food ≈ 25% of global GHG; beef/lamb up to 20× more per serving than plant-based. Plant-based dishes fit Caribbean cuisine naturally: put them up front.

Rule: every vendor features at least one plant-based or legume dish, prominently.

Concrete examples of actions to implement:

- **Vendor requirement** — require each vendor to feature at least one plant-based or legume dish prominently.
- **Caribbean dishes** — rice and peas, lentil soup, breadfruit, plantain.
- **Ratio** — document and publish the plant-based : meat stall ratio.


---

Score your event across all five dimensions: https://caribbean.countdowns.co/eco-evaluator/
`;
export const GET: APIRoute = () => new Response(md, { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
