import { extractText, getDocumentProxy } from 'unpdf';
import mammoth from 'mammoth';

const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export async function extractAttachmentText(
  mimeType: string,
  base64: string,
): Promise<string | undefined> {
  try {
    const buffer = Buffer.from(base64, 'base64');

    if (mimeType === 'application/pdf') {
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const { text } = await extractText(pdf, { mergePages: false });
      const pages = Array.isArray(text) ? text : [String(text ?? '')];
      const formatted = pages
        .map((pageText, idx) => `--- Page ${idx + 1} ---\n${pageText.trim()}`)
        .filter((block) => block.replace(/^--- Page \d+ ---\n/, '').length > 0)
        .join('\n\n')
        .trim();
      return formatted.slice(0, 30000) || undefined;
    }

    if (mimeType === DOCX_MIME) {
      const result = await mammoth.extractRawText({ buffer });
      return result.value?.trim().slice(0, 30000) || undefined;
    }

    if (
      mimeType.startsWith('text/') ||
      mimeType === 'application/json' ||
      mimeType === 'application/csv'
    ) {
      return buffer.toString('utf8').trim().slice(0, 30000) || undefined;
    }

    return undefined;
  } catch (error) {
    console.error('Failed to extract text from attachment:', error);
    return undefined;
  }
}
