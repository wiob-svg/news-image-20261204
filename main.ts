// Entry program for the "Sum up 4 December's world news in one image" bounty.
//
// Copies the pre-built entry image into the output directory after
// verifying it fits the competition gate limits (size + pixel cap).
// Node 22, standard library only — no dependencies, no network.

import { copyFileSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const MAX_BYTES = 1_048_576; // 1 MiB
const MAX_SIDE = 1024;
const SOURCE = new URL("./entry.png", import.meta.url).pathname;
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const OUT_FILE = join(OUT_DIR, "entry.png");

function fail(message) {
  process.stderr.write(`error: ${message}\n`);
  process.exit(1);
}

// --- gate checks ---------------------------------------------------------

let info;
try {
  info = statSync(SOURCE);
} catch {
  fail(`entry image not found at ${SOURCE}`);
}
if (!info.isFile()) fail("entry image is not a regular file");
if (info.size > MAX_BYTES) {
  fail(`entry image is ${info.size} bytes, over the ${MAX_BYTES}-byte limit`);
}

const head = readFileSync(SOURCE).subarray(0, 32);

function pngSize(buf) {
  // 8-byte signature, then IHDR chunk: length(4) + "IHDR"(4) + width(4) + height(4)
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (!sig.every((b, i) => buf[i] === b)) return null;
  if (buf.toString("ascii", 12, 16) !== "IHDR") return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function jpegSize(buf) {
  // Walk JPEG markers to the first start-of-frame segment.
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let pos = 2;
  while (pos < buf.length - 1) {
    if (buf[pos] !== 0xff) {
      pos++;
      continue;
    }
    const marker = buf[pos + 1];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      // SOF segment: length(2), precision(1), height(2), width(2)
      const height = buf.readUInt16BE(pos + 5);
      const width = buf.readUInt16BE(pos + 7);
      return { width, height };
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      pos += 2; // standalone markers carry no length field
      continue;
    }
    const len = buf.readUInt16BE(pos + 2);
    if (len < 2) break;
    pos += 2 + len;
  }
  return null;
}

const size = pngSize(head) ?? jpegSize(head);
if (!size) fail("entry image is neither a valid PNG nor JPEG (by magic bytes)");
if (size.width > MAX_SIDE || size.height > MAX_SIDE) {
  fail(`entry image is ${size.width}x${size.height}, over the ${MAX_SIDE}x${MAX_SIDE} pixel limit`);
}

// --- emit ----------------------------------------------------------------

mkdirSync(OUT_DIR, { recursive: true });
copyFileSync(SOURCE, OUT_FILE);
process.stderr.write(`ok: wrote ${OUT_FILE} (${info.size} bytes, ${size.width}x${size.height})\n`);
