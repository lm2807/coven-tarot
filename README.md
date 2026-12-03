# The Coven's Oracle

A one-page tarot reveal for a witch-themed dinner party. Guests tap their phone on an NFC tag hidden in a
bowl of moss, land on this site, touch the sigil, and a random card is summoned out of a swirl of wisps.
Tapping the card turns it over to show the fortune.

Static site on Cloudflare Workers. The only server code is `src/worker.js`: `POST /api/draw`
deals the next card from one deck shared by every guest, kept in a Durable Object. Nothing repeats until the whole deck
has been dealt, and any 9 draws in a row are always different cards, even across a reshuffle or after testing. If the
API can't be reached, the page falls back to a random card.

## Layout

- `public/index.html`, `style.css`, `app.js`: the whole site. The wisps, glitter, and burst are drawn on a canvas;
  all sound is synthesized with Web Audio (no audio files).
- `public/img/forest.webp` (2000px) and `forest.jpg` (1600px fallback): the background painting, downsized from a
  4737px original. If you swap it, update `BG` in `app.js` (the moon's position as a fraction of the image) so the
  moonbeams line up, and keep `object-position` in `style.css` in sync with `BG.posX`/`posY`.
- `public/cards.json`: the deck, one entry per card: `{ numeral, name, fortune, front, ratio }`. `ratio` is the front
  image's width / height; the card is sized to it.
- `public/cards/NN.webp`: card fronts. `back.webp` is the shared blank back; the numeral, fortune, and name are live
  text laid over it (positions in `style.css` under `.back`), with font sizes fitted to each fortune by `app.js`.
- `art/import.mjs`: builds all of the above from a folder of source art (see below).

## Updating the deck

The source folder (default `~/Downloads/tarots`) holds `1-whatever.jpeg` … `N-whatever.jpeg`, `blank.jpeg`, and
`fortunes.txt` with one block per card in order: `IV. The Card Name` on the first line, the fortune below, and a blank
line between blocks. Run `npm run cards` (or `node art/import.mjs path/to/folder`): it shaves a thin edge off each
image, resizes to 900px wide WebP, and rewrites `public/cards/` and `public/cards.json`. Small text fixes can also be
made directly in `cards.json`.

## Commands

```sh
npm install
npm run dev       # http://localhost:8787 ; add ?card=4 to force card IV (doesn't touch the shared deck)
npm run cards     # re-import the deck from ~/Downloads/tarots
npm run deploy
npm run reset     # forget all draws so far; the next guest starts a fresh pass through the deck
```

`npm run reset` sends the key in `.reset-key` (not in git), which must match the Worker secret `RESET_KEY`. To make a
new one: `openssl rand -hex 16 > .reset-key && npx wrangler secret put RESET_KEY < .reset-key`.

## The NFC tag

Write a single URL record with the site's address using a tag-writing app such as NFC Tools. iPhones (XS and later)
read tags without an app; hold the top edge of the phone to the tag. Keep the tag away from metal.
Sound starts on the first touch (browsers block audio until then). On iPhone it plays even in silent mode.

## License

The code is [MIT](LICENSE). The fonts in `public/fonts/` are under the SIL Open Font License. The card art and fortunes aren't covered by the MIT License.
