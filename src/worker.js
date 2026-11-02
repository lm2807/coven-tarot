// The site itself is static (public/). This Worker only answers POST /api/draw, which deals the next card from one
// deck shared by every guest, so that guests drawing one after another never get the same card.
import { DurableObject } from 'cloudflare:workers';

// Any this-many draws in a row are all different cards. Within one pass through the deck nothing repeats at all;
// this also covers the seam where the deck is reshuffled, and any testing done before the party.
const SPREAD = 9;

export class Deck extends DurableObject {
  // Returns a 0-based card index. Requests are handled one at a time, so two guests can't get the same card.
  async draw(count) {
    const keep = (i) => Number.isInteger(i) && i < count;
    let remaining = ((await this.ctx.storage.get('remaining')) || []).filter(keep);
    let recent = ((await this.ctx.storage.get('recent')) || []).filter(keep);
    // A new pass when the deck runs out, or when cards were added or removed.
    if (!remaining.length || (await this.ctx.storage.get('count')) !== count) remaining = [...Array(count).keys()];
    const fresh = remaining.filter((i) => !recent.includes(i));
    const pool = fresh.length ? fresh : remaining;
    const card = pool[Math.floor(Math.random() * pool.length)];
    remaining = remaining.filter((i) => i !== card);
    const window = Math.min(SPREAD, count) - 1;
    recent = window > 0 ? [...recent, card].slice(-window) : [];
    await this.ctx.storage.put({ remaining, recent, count });
    return card;
  }

  // Forgets every draw so far: the next one starts a fresh pass through the deck.
  async reset() {
    await this.ctx.storage.deleteAll();
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/draw' && url.pathname !== '/api/reset') return new Response('Not found', { status: 404 });
    if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
    const stub = env.DECK.get(env.DECK.idFromName('party'));
    if (url.pathname === '/api/reset') {
      // `npm run reset`; RESET_KEY is a Worker secret, with a local copy in .reset-key.
      if (!env.RESET_KEY || request.headers.get('authorization') !== `Bearer ${env.RESET_KEY}`) {
        return new Response('Forbidden', { status: 403 });
      }
      await stub.reset();
      return Response.json({ reset: true });
    }
    const deck = await env.ASSETS.fetch(new URL('/cards.json', url)).then((r) => r.json());
    const index = await stub.draw(deck.length);
    return Response.json({ index }, { headers: { 'cache-control': 'no-store' } });
  },
};
