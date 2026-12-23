import { drawnLeafInput, effectiveLeafInput } from './composerTree';
import { formChoicesFor, nextFormChoice, variantBaseChar, variantsOf } from './glyphVariants';
import { emptyProjectGlyphRegistry } from './projectGlyphRegistry';
import { previewComposerTree } from './projectGlyphStore';

describe('glyph variants', () => {
  it('offers 虎 with the long bottom stroke first when it surrounds another part from below left', () => {
    expect(variantsOf('虎', '⿺', 0)[0]).toBe('u864e-05');
    expect(variantsOf('虎', '⿰', 1)[0]).toBe('u864e-02');
    expect(variantsOf('虎', '⿰', 0)[0]).toBe('u864e-01');
  });

  it('cycles from the plain character through its variants and back', () => {
    const choices = formChoicesFor('虎', '⿺', 0);
    expect(choices[0]).toEqual({ char: '虎' });
    const first = nextFormChoice(choices, choices[0]!);
    expect(first).toEqual({ char: '虎', glyph: 'u864e-05' });
    expect(nextFormChoice(choices, choices[choices.length - 1]!)).toEqual({ char: '虎' });
  });

  it('keeps a radical’s own forms ahead of its variants', () => {
    const choices = formChoicesFor('言', '⿰', 0);
    expect(choices[0]).toEqual({ char: '言' });
    expect(choices.some((choice) => choice.char === '訁' && !choice.glyph)).toBe(true);
    expect(choices.findIndex((choice) => choice.glyph)).toBeGreaterThan(1);
  });

  it('has nothing to offer for a character GlyphWiki draws one way', () => {
    expect(nextFormChoice(formChoicesFor('〇', '⿰', 0), { char: '〇' })).toBeNull();
  });

  it('names the character a variant is a shape of', () => {
    expect(variantBaseChar('u864e-05')).toBe('虎');
    expect(variantBaseChar('u864e-05-var-001')).toBeNull();
  });

  it('draws the chosen variant, but keeps the character in the IDS', () => {
    const slot = { kind: 'leaf' as const, input: '虎', exactForm: true, glyphVariant: 'u864e-05' };
    expect(effectiveLeafInput(slot, '⿺', 0)).toBe('虎');
    expect(drawnLeafInput(slot, '⿺', 0)).toBe('u864e-05');
    const preview = previewComposerTree(
      '⿺',
      [slot, { kind: 'leaf', input: '黑' }],
      emptyProjectGlyphRegistry(),
    );
    expect(preview.ids).toBe('⿺虎黑');
    expect(preview.kageData).toContain('u864e-05');
    expect(preview.unresolvedComponents).toEqual([]);
  });
});
