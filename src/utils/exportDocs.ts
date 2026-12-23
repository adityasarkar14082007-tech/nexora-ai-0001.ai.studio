import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import { jsPDF } from 'jspdf';
import type { ChatMessage } from '../types.ts';

function sanitizeFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'nexora-answer'
  );
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function stripMarkdownSyntax(line: string): string {
  return line
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1 ($2)');
}

/**
 * jsPDF's built-in Helvetica font only covers Latin-1 glyphs. Map non-Latin-1
 * math and Greek symbols to clean, readable plain text so PDFs never show
 * garbled characters.
 */
function toPdfSafeText(text: string): string {
  const map: Record<string, string> = {
    '√': 'sqrt',
    '≤': '<=',
    '≥': '>=',
    '≠': '!=',
    '≈': '~',
    '≡': '=',
    '∝': 'proportional to',
    '∞': 'infinity',
    '→': '->',
    '←': '<-',
    '↔': '<->',
    '⇒': '=>',
    '⇐': '<=',
    '⇔': '<=>',
    '∴': 'therefore',
    '∵': 'because',
    'Σ': 'Sigma',
    'Π': 'Pi',
    '∫': 'integral',
    '∂': 'd',
    '∇': 'grad',
    '∈': 'in',
    '∉': 'not in',
    '⊂': 'subset of',
    '⊆': 'subset or equal to',
    '∪': 'union',
    '∩': 'intersection',
    '∅': 'empty set',
    '∀': 'for all',
    '∃': 'there exists',
    'α': 'alpha',
    'β': 'beta',
    'γ': 'gamma',
    'Γ': 'Gamma',
    'δ': 'delta',
    'Δ': 'Delta',
    'ε': 'epsilon',
    'θ': 'theta',
    'Θ': 'Theta',
    'λ': 'lambda',
    'Λ': 'Lambda',
    'μ': 'mu',
    'π': 'pi',
    'ρ': 'rho',
    'σ': 'sigma',
    'τ': 'tau',
    'φ': 'phi',
    'ω': 'omega',
    'Ω': 'Omega',
    '⁰': '^0',
    '¹': '^1',
    '⁴': '^4',
    '⁵': '^5',
    '⁶': '^6',
    '⁷': '^7',
    '⁸': '^8',
    '⁹': '^9',
    '⁺': '^+',
    '⁻': '^-',
    'ⁿ': '^n',
    '₀': '0',
    '₁': '1',
    '₂': '2',
    '₃': '3',
    '₄': '4',
    '₅': '5',
    '₆': '6',
    '₇': '7',
    '₈': '8',
    '₉': '9',
    '∓': '-/+',
    '–': '-',
    '—': '-',
    '“': '"',
    '”': '"',
    '‘': "'",
    '’': "'",
    '…': '...',
    '•': '-',
  };
  return text.replace(/[^\x00-\xFF]/g, (ch) => map[ch] ?? ch);
}

export function downloadMarkdown(title: string, content: string, message?: ChatMessage) {
  const parts: string[] = [`# ${title}\n`, content];

  if (message?.synthesisMeta) {
    const meta = message.synthesisMeta;
    if (meta.disagreements.length > 0) {
      parts.push('\n## Disagreements Across Models\n');
      parts.push(meta.disagreements.map((d) => `- ${d}`).join('\n'));
    }
    if (meta.uncertainties.length > 0) {
      parts.push('\n## Uncertainties to Note\n');
      parts.push(meta.uncertainties.map((u) => `- ${u}`).join('\n'));
    }
    if (meta.unsupportedClaims.length > 0) {
      parts.push('\n## Claims Needing Verification\n');
      parts.push(meta.unsupportedClaims.map((c) => `- ${c}`).join('\n'));
    }
    if (meta.sources.length > 0) {
      parts.push('\n## Sources\n');
      parts.push(meta.sources.map((s) => `- ${s}`).join('\n'));
    }
  }

  const blob = new Blob([parts.join('\n')], { type: 'text/markdown;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFilename(title)}.md`);
}

export function exportAnswerToPdf(title: string, content: string, message?: ChatMessage) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const margin = 48;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const maxWidth = pageWidth - margin * 2;
  let y = margin;

  const ensureSpace = (height: number) => {
    if (y + height > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(80, 80, 80);
  doc.text('NEXORA AI - Synthesized Answer', margin, y);
  y += 20;

  doc.setFontSize(16);
  doc.setTextColor(17, 17, 17);
  const titleLines = doc.splitTextToSize(toPdfSafeText(title), maxWidth) as string[];
  for (const line of titleLines) {
    ensureSpace(22);
    doc.text(line, margin, y);
    y += 22;
  }

  y += 6;
  doc.setDrawColor(220, 220, 220);
  doc.line(margin, y, pageWidth - margin, y);
  y += 20;

  const lines = content.split('\n');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(30, 30, 30);

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line) {
      y += 8;
      continue;
    }

    if (line.startsWith('### ')) {
      ensureSpace(20);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      const wrapped = doc.splitTextToSize(toPdfSafeText(stripMarkdownSyntax(line.slice(4))), maxWidth) as string[];
      for (const w of wrapped) {
        ensureSpace(16);
        doc.text(w, margin, y);
        y += 16;
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      continue;
    }

    if (line.startsWith('## ') || line.startsWith('# ')) {
      const text = line.replace(/^#+\s*/, '');
      y += 6;
      ensureSpace(22);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12.5);
      const wrapped = doc.splitTextToSize(toPdfSafeText(stripMarkdownSyntax(text)), maxWidth) as string[];
      for (const w of wrapped) {
        ensureSpace(18);
        doc.text(w, margin, y);
        y += 18;
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      continue;
    }

    const clean = toPdfSafeText(stripMarkdownSyntax(line.replace(/^```.*$/, '')));
    const wrapped = doc.splitTextToSize(clean, maxWidth) as string[];
    for (const w of wrapped) {
      ensureSpace(15);
      doc.text(w, margin, y);
      y += 15;
    }
  }

  if (message?.synthesisMeta) {
    const sections: Array<[string, string[]]> = [
      ['Disagreements Across Models', message.synthesisMeta.disagreements],
      ['Uncertainties to Note', message.synthesisMeta.uncertainties],
      ['Claims Needing Verification', message.synthesisMeta.unsupportedClaims],
      ['Sources', message.synthesisMeta.sources],
    ];
    for (const [heading, items] of sections) {
      if (items.length === 0) continue;
      y += 12;
      ensureSpace(26);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text(heading, margin, y);
      y += 16;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      for (const item of items) {
        const wrapped = doc.splitTextToSize(toPdfSafeText(`• ${item}`), maxWidth) as string[];
        for (const w of wrapped) {
          ensureSpace(14);
          doc.text(w, margin, y);
          y += 14;
        }
      }
    }
  }

  doc.save(`${sanitizeFilename(title)}.pdf`);
}

export async function exportAnswerToDocx(
  title: string,
  content: string,
  message?: ChatMessage,
) {
  const children: Paragraph[] = [
    new Paragraph({
      children: [
        new TextRun({
          text: 'NEXORA AI — Synthesized Answer',
          size: 18,
          color: '666666',
        }),
      ],
      spacing: { after: 120 },
    }),
    new Paragraph({
      text: title,
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 220 },
    }),
  ];

  const lines = content.split('\n');
  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line || line.startsWith('```')) continue;

    if (line.startsWith('### ')) {
      children.push(
        new Paragraph({
          text: stripMarkdownSyntax(line.slice(4)),
          heading: HeadingLevel.HEADING_3,
          spacing: { before: 160, after: 80 },
        }),
      );
    } else if (line.startsWith('## ')) {
      children.push(
        new Paragraph({
          text: stripMarkdownSyntax(line.slice(3)),
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 200, after: 100 },
        }),
      );
    } else if (line.startsWith('# ')) {
      children.push(
        new Paragraph({
          text: stripMarkdownSyntax(line.slice(2)),
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 220, after: 120 },
        }),
      );
    } else if (/^[-*]\s+/.test(line)) {
      children.push(
        new Paragraph({
          text: stripMarkdownSyntax(line.replace(/^[-*]\s+/, '')),
          bullet: { level: 0 },
          spacing: { after: 60 },
        }),
      );
    } else {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: stripMarkdownSyntax(line), size: 22 })],
          spacing: { after: 100 },
        }),
      );
    }
  }

  if (message?.synthesisMeta) {
    const sections: Array<[string, string[]]> = [
      ['Disagreements Across Models', message.synthesisMeta.disagreements],
      ['Uncertainties to Note', message.synthesisMeta.uncertainties],
      ['Claims Needing Verification', message.synthesisMeta.unsupportedClaims],
      ['Sources', message.synthesisMeta.sources],
    ];
    for (const [heading, items] of sections) {
      if (items.length === 0) continue;
      children.push(
        new Paragraph({
          text: heading,
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 220, after: 80 },
        }),
      );
      for (const item of items) {
        children.push(
          new Paragraph({
            text: item,
            bullet: { level: 0 },
            spacing: { after: 50 },
          }),
        );
      }
    }
  }

  const doc = new Document({
    sections: [{ children }],
  });

  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, `${sanitizeFilename(title)}.docx`);
}
