import { buildPdf } from './simple-pdf';

describe('buildPdf (FLT-23 e-ticket)', () => {
  it('writes a valid PDF with a correct cross-reference table', () => {
    const pdf = buildPdf([{ text: 'Electronic Ticket', bold: true, size: 20 }, { text: 'Ticket (A\\B)' }], 'E');
    const text = pdf.toString('latin1');
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    const xrefAt = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(xrefAt, xrefAt + 4)).toBe('xref');
    // every xref offset points at "N 0 obj"
    const entries = text.slice(xrefAt).split('\n').slice(3).filter((l) => / n $/.test(l));
    entries.forEach((entry, i) => {
      const offset = Number(entry.slice(0, 10));
      expect(text.slice(offset).startsWith(`${i + 1} 0 obj`)).toBe(true);
    });
    expect(text).toContain('(Ticket \\(A\\\\B\\)) Tj');
  });

  it('breaks long documents onto several pages and replaces unsupported characters', () => {
    const lines = Array.from({ length: 80 }, (_, i) => ({ text: `Line ${i} محمد` }));
    const text = buildPdf(lines).toString('latin1');
    expect(text).toMatch(/\/Count [2-9]/);
    expect(text).toContain('(Line 0 ????) Tj');
  });
});
