import { extractText, getDocumentProxy } from 'unpdf';

export async function extractAttachmentText(
  mimeType: string,
  base64: string,
): Promise<string | undefined> {
  try {
    const buffer = Buffer.from(base64, 'base64');

    if (mimeType === 'application/pdf') {
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const { text } = await extractText(pdf, { mergePages: true });
      return text?.trim().slice(0, 30000) || undefined;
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
