// Imports a folder of card art into the site:
//   - N-anything.jpeg for each card (N = 1-based card number), plus blank.jpeg for the shared back
//   - fortunes.txt: one block per card, "<numeral>. <name>" on the first line and the fortune below,
//     blocks separated by a blank line, in card order
// Writes public/cards/NN.webp, public/cards/back.webp, and public/cards.json.
//   node art/import.mjs [folder]      (default ~/Downloads/tarots)
import sharp from 'sharp';
import { readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = process.argv[2] || join(homedir(), 'Downloads/tarots');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public/cards');
const WIDTH = 900; // About 3x the card's on-screen width on a phone.
const CROP = 0.012; // Shaved off every edge: some source images have a thin stray border.

async function convert(file, out) {
  const { width, height } = await sharp(file).metadata();
  const dx = Math.round(width * CROP);
  const dy = Math.round(height * CROP);
  const info = await sharp(file)
    .extract({ left: dx, top: dy, width: width - dx * 2, height: height - dy * 2 })
    .resize({ width: WIDTH })
    .webp({ quality: 80, effort: 6 })
    .toFile(out);
  return info;
}

const blocks = readFileSync(join(SRC, 'fortunes.txt'), 'utf8')
  .replace(/\r/g, '')
  .split(/\n\s*\n/)
  .map((b) => b.trim())
  .filter(Boolean);
const entries = blocks.map((block) => {
  const [head, ...rest] = block.split('\n');
  const m = head.match(/^([IVXLC]+)\.\s+(.+)$/);
  if (!m) throw new Error(`Can't read a card heading from: ${head}`);
  return { numeral: m[1], name: m[2].trim(), fortune: rest.join(' ').replace(/\s+/g, ' ').trim() };
});

const files = readdirSync(SRC);
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const cards = [];
for (const [i, entry] of entries.entries()) {
  const n = i + 1;
  const file = files.find((f) => new RegExp(`^${n}-.*\\.(jpe?g|png|webp)$`, 'i').test(f));
  if (!file) throw new Error(`No image for card ${n} (${entry.name})`);
  const id = String(n).padStart(2, '0');
  const info = await convert(join(SRC, file), join(OUT, `${id}.webp`));
  cards.push({ ...entry, front: `cards/${id}.webp`, ratio: +(info.width / info.height).toFixed(4) });
  console.log(`${id} ${entry.numeral.padEnd(6)} ${entry.name.padEnd(28)} ${file}  ${info.width}x${info.height} ${Math.round(info.size / 1024)}KB`);
}

const blank = files.find((f) => /^blank\.(jpe?g|png|webp)$/i.test(f));
if (!blank) throw new Error('No blank.jpeg for the card back');
const b = await convert(join(SRC, blank), join(OUT, 'back.webp'));
console.log(`back ${b.width}x${b.height} ${Math.round(b.size / 1024)}KB`);

writeFileSync(join(ROOT, 'public/cards.json'), JSON.stringify(cards, null, 2) + '\n');
