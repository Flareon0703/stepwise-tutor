import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'public', 'icon.svg');
const outDir = path.join(root, 'build');
const sizes = [16, 24, 32, 48, 64, 128, 256];

await mkdir(outDir, { recursive: true });
const svg = await readFile(source);

const pngs = [];
for (const size of sizes) {
  const png = await sharp(svg, { density: 384 }).resize(size, size).png().toBuffer();
  pngs.push({ size, png });
}

// Build a standard multi-resolution ICO with PNG-compressed images.
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(pngs.length, 4);

let offset = 6 + pngs.length * 16;
const entries = [];
for (const { size, png } of pngs) {
  const entry = Buffer.alloc(16);
  entry.writeUInt8(size >= 256 ? 0 : size, 0);
  entry.writeUInt8(size >= 256 ? 0 : size, 1);
  entry.writeUInt8(0, 2);
  entry.writeUInt8(0, 3);
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(png.length, 8);
  entry.writeUInt32LE(offset, 12);
  entries.push(entry);
  offset += png.length;
}

const ico = Buffer.concat([header, ...entries, ...pngs.map((p) => p.png)]);
await writeFile(path.join(outDir, 'icon.ico'), ico);
await writeFile(path.join(outDir, 'icon.png'), pngs[pngs.length - 1].png);

console.log(`Wrote build/icon.ico (${ico.length} bytes) and build/icon.png`);
