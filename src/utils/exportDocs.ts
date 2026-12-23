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

  const sources = message?.synthesisMeta?.sources ?? [];
  if (sources.length > 0) {
    parts.push('\n## Sources\n');
    parts.push(sources.map((s) => `- ${s}`).join('\n'));
  }

  const blob = new Blob([parts.join('\n')], { type: 'text/markdown;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFilename(title)}.md`);
}

export function downloadPlainText(title: string, content: string) {
  const clean = stripMarkdownSyntax(content);
  const text = `${title}\n${'='.repeat(Math.min(title.length, 60))}\n\n${clean}\n`;
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFilename(title)}.txt`);
}

export function formatConversationAsMarkdown(title: string, messages: ChatMessage[]): string {
  const header = `# ${title}\n\n_Exported from NEXORA AI_\n`;
  const body = messages
    .map((m) => {
      const role = m.role === 'user' ? '## You' : '## NEXORA AI';
      return `${role}\n\n${m.content.trim()}`;
    })
    .join('\n\n---\n\n');
  return `${header}\n${body}\n`;
}

export function formatConversationAsTxt(title: string, messages: ChatMessage[]): string {
  const header = `${title}\n${'='.repeat(Math.min(title.length, 60))}\n`;
  const body = messages
    .map((m) => {
      const role = m.role === 'user' ? 'YOU:' : 'NEXORA AI:';
      return `${role}\n${stripMarkdownSyntax(m.content.trim())}`;
    })
    .join('\n\n----------------------------------------\n\n');
  return `${header}\n${body}\n`;
}

export function exportConversationToMarkdown(title: string, messages: ChatMessage[]) {
  const md = formatConversationAsMarkdown(title, messages);
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFilename(title)}-chat.md`);
}

export function exportConversationToTxt(title: string, messages: ChatMessage[]) {
  const txt = formatConversationAsTxt(title, messages);
  const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFilename(title)}-chat.txt`);
}

export async function exportAnswerToPdf(title: string, content: string, message?: ChatMessage) {
  const { jsPDF } = await import('jspdf');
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
  doc.text('NEXORA AI - Structured Note', margin, y);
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

  const pdfSources = message?.synthesisMeta?.sources ?? [];
  if (pdfSources.length > 0) {
    y += 12;
    ensureSpace(26);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Sources', margin, y);
    y += 16;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    for (const item of pdfSources) {
      const wrapped = doc.splitTextToSize(toPdfSafeText(`- ${item}`), maxWidth) as string[];
      for (const w of wrapped) {
        ensureSpace(14);
        doc.text(w, margin, y);
        y += 14;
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
  const { Document, HeadingLevel, Packer, Paragraph, TextRun } = await import('docx');
  const children: InstanceType<typeof Paragraph>[] = [
    new Paragraph({
      children: [
        new TextRun({
          text: 'NEXORA AI — Structured Note',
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

  const docxSources = message?.synthesisMeta?.sources ?? [];
  if (docxSources.length > 0) {
    children.push(
      new Paragraph({
        text: 'Sources',
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 220, after: 80 },
      }),
    );
    for (const item of docxSources) {
      children.push(
        new Paragraph({
          text: item,
          bullet: { level: 0 },
          spacing: { after: 50 },
        }),
      );
    }
  }

  const doc = new Document({
    sections: [{ children }],
  });

  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, `${sanitizeFilename(title)}.docx`);
}

/**
 * Exports a clean, ATS-friendly, print-ready resume PDF without any app
 * header or watermark text.
 */
export async function exportResumeToPdf(
  fullName: string,
  contactLine: string,
  markdownContent: string,
) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const marginX = 48;
  const marginTop = 46;
  const marginBottom = 46;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const maxWidth = pageWidth - marginX * 2;
  let y = marginTop;

  const ensureSpace = (height: number) => {
    if (y + height > pageHeight - marginBottom) {
      doc.addPage();
      y = marginTop;
    }
  };

  // Candidate name
  const displayName = toPdfSafeText(fullName.trim() || 'Resume');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.setTextColor(17, 17, 17);
  doc.text(displayName, marginX, y);
  y += 18;

  if (contactLine.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(85, 85, 85);
    const contactLines = doc.splitTextToSize(toPdfSafeText(contactLine.trim()), maxWidth) as string[];
    for (const line of contactLines) {
      doc.text(line, marginX, y);
      y += 13;
    }
  }

  y += 4;
  doc.setDrawColor(40, 40, 40);
  doc.setLineWidth(0.9);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 16;

  const lines = markdownContent.split('\n');
  doc.setTextColor(28, 28, 28);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('```') || /^-{3,}$/.test(line)) {
      y += 5;
      continue;
    }

    // Skip duplicating candidate's name if model repeated it as top H1
    if (
      line.startsWith('# ') &&
      line.slice(2).trim().toLowerCase() === displayName.toLowerCase()
    ) {
      continue;
    }

    if (line.startsWith('## ') || line.startsWith('# ')) {
      const headingText = toPdfSafeText(
        stripMarkdownSyntax(line.replace(/^#+\s*/, '')),
      ).toUpperCase();
      y += 8;
      ensureSpace(24);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(17, 17, 17);
      doc.text(headingText, marginX, y);
      y += 5;
      doc.setDrawColor(180, 180, 180);
      doc.setLineWidth(0.5);
      doc.line(marginX, y, pageWidth - marginX, y);
      y += 12;
      doc.setTextColor(32, 32, 32);
      continue;
    }

    if (line.startsWith('### ')) {
      const subText = toPdfSafeText(stripMarkdownSyntax(line.slice(4)));
      y += 3;
      ensureSpace(16);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(20, 20, 20);
      const wrapped = doc.splitTextToSize(subText, maxWidth) as string[];
      for (const w of wrapped) {
        ensureSpace(14);
        doc.text(w, marginX, y);
        y += 13.5;
      }
      continue;
    }

    if (/^[-*•]\s+/.test(line)) {
      const item = toPdfSafeText(
        stripMarkdownSyntax(line.replace(/^[-*•]\s+/, '')),
      );
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(36, 36, 36);
      const wrapped = doc.splitTextToSize(item, maxWidth - 14) as string[];
      for (let i = 0; i < wrapped.length; i += 1) {
        ensureSpace(13);
        if (i === 0) doc.text('-', marginX + 2, y);
        doc.text(wrapped[i]!, marginX + 12, y);
        y += 12.8;
      }
      continue;
    }

    const clean = toPdfSafeText(stripMarkdownSyntax(line));
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(36, 36, 36);
    const wrapped = doc.splitTextToSize(clean, maxWidth) as string[];
    for (const w of wrapped) {
      ensureSpace(13);
      doc.text(w, marginX, y);
      y += 12.8;
    }
  }

  doc.save(`${sanitizeFilename(`${fullName || 'resume'}-resume`)}.pdf`);
}

