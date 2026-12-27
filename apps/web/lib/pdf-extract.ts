import { extractText, getDocumentProxy } from 'unpdf';

/**
 * Extracts plain text from an in-memory PDF buffer using unpdf.
 * Runs purely in memory with zero temporary files written to disk.
 */
export async function extractTextFromPdfBuffer(buffer: ArrayBuffer): Promise<{
  text: string;
  totalPages: number;
}> {
  const bytes = new Uint8Array(buffer);
  const pdf = await getDocumentProxy(bytes);
  try {
    const result = await extractText(pdf, { mergePages: true });
    return {
      text: (result.text || '').trim(),
      totalPages: result.totalPages,
    };
  } finally {
    const cleanup = pdf as unknown as { destroy?: () => Promise<void> };
    if (typeof cleanup.destroy === 'function') {
      await cleanup.destroy();
    }
  }
}
