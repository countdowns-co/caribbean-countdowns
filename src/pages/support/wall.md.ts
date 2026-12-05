import type { APIRoute } from "astro";
const md = `---
title: Support wall — Caribbean Countdowns
description: Leave one word to support the cause; the words left by visitors form a word cloud. No account, the message is never sent.
url: https://caribbean.countdowns.co/support/wall
---

# Support wall

Visitors leave one word for the cause. The more often a word comes back, the bigger it grows in the word cloud.

How it works: write a short message in your browser, pick the word that sums it up, and send only that word. The message is never sent or stored. One word per device per day; words are reviewed before they appear, and a counter shows how many words have been left.

Leave a word on the live /support/wall page.
`;
export const GET: APIRoute = () => new Response(md, { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
