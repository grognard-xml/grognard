// Builds the composer's table of positional glyph variants
// (packages/cwrc-leafwriter/src/resources/ids/glyphVariants.json).
//
// GlyphWiki draws many characters in a different shape inside a composition: 虎 with a long
// bottom stroke around the part it holds (u864e-05 in 𧆰, 𧆷, ...), narrower on the left of a
// pair (u864e-01), and so on. These are glyphs of their own, named after the character with
// a two-digit suffix, and they are not Unicode characters, so the radical-forms table cannot
// list them. This script reads which of them GlyphWiki's own glyphs actually reference.
//
// For every character whose IDS is an operator and plain characters, it looks at the
// component glyphs the composed character references. A reference to `u<part>-NN` (two
// digits, no further suffix) is a variant of that part, in that operator and position
// (e.g. "⿺0"). A variant is kept when at least two characters use it. Variants are never
// applied automatically: the composer's "Next form" offers them, those used at the selected
// box's position first.
//
// Usage: node build-glyph-variants.mjs <kageCore.json> <idsUnicodeIndex.json> [output.json]
import fs from 'node:fs';

const [kagePath, idsPath, outputPath = 'glyphVariants.json'] = process.argv.slice(2);
if (!kagePath || !idsPath) {
  console.error(
    'Usage: node build-glyph-variants.mjs <kageCore.json> <idsUnicodeIndex.json> [output.json]',
  );
  process.exit(1);
}

const kage = JSON.parse(fs.readFileSync(kagePath, 'utf-8'));
const idsIndex = JSON.parse(fs.readFileSync(idsPath, 'utf-8'));

const ARITY = {
  '⿰': 2,
  '⿱': 2,
  '⿲': 3,
  '⿳': 3,
  '⿴': 2,
  '⿵': 2,
  '⿶': 2,
  '⿷': 2,
  '⿸': 2,
  '⿹': 2,
  '⿺': 2,
  '⿻': 2,
};
const MIN_USES = 2;
const glyphName = (char) => `u${char.codePointAt(0).toString(16).padStart(4, '0')}`;

// char -> variant glyph name -> position key -> number of characters
const tally = new Map();
for (const [ids, char] of idsIndex) {
  const parts = Array.from(ids);
  const arity = ARITY[parts[0]];
  if (!arity || parts.length !== arity + 1 || parts.slice(1).some((part) => part in ARITY))
    continue;
  const glyph = kage[glyphName(char)];
  if (!glyph) continue;
  const referenced = new Set(
    glyph
      .split('$')
      .filter((record) => record.startsWith('99:'))
      .map((record) => (record.split(':')[7] ?? '').split('@')[0]),
  );
  parts.slice(1).forEach((part, index) => {
    const base = glyphName(part);
    for (const name of referenced) {
      if (!name.startsWith(`${base}-`) || !/^-\d{2}$/.test(name.slice(base.length))) continue;
      if (!(name in kage)) continue;
      const variants = tally.get(part) ?? new Map();
      const positions = variants.get(name) ?? new Map();
      const key = `${parts[0]}${index}`;
      positions.set(key, (positions.get(key) ?? 0) + 1);
      variants.set(name, positions);
      tally.set(part, variants);
    }
  });
}

const output = {};
for (const [char, variants] of [...tally].sort((a, b) => a[0].localeCompare(b[0]))) {
  const kept = {};
  for (const [name, positions] of [...variants].sort((a, b) => a[0].localeCompare(b[0]))) {
    const total = [...positions.values()].reduce((sum, count) => sum + count, 0);
    if (total >= MIN_USES) kept[name] = Object.fromEntries([...positions].sort());
  }
  if (Object.keys(kept).length > 0) output[char] = kept;
}
fs.writeFileSync(outputPath, `${JSON.stringify(output)}\n`);
console.log(`${Object.keys(output).length} characters with variants -> ${outputPath}`);
