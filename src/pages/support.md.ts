import type { APIRoute } from "astro";
const md = `---
title: Support the cause — Caribbean Countdowns
description: Support the cause as an engaged company or an engaged citizen; 100% of the donation goes to the NGO.
url: https://caribbean.countdowns.co/support
---

# Support the cause

100% of a donation goes directly to L'Asso-Mer, the marine conservation nonprofit based in Martinique. Nothing goes to this site.

Visitors can also leave a single word on the support wall at /support/wall (free, no account, one word per device per day); the words form a word cloud. Choose how to support on the live /support page: as an engaged company or professional (visibility on the site and a possible corporate tax deduction, with a calculator) or as an engaged citizen (a possible income tax reduction, with a calculator). Donation page: https://www.lassomer.fr/je-donne
`;
export const GET: APIRoute = () => new Response(md, { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
