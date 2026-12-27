/**
 * Attaches a generated 1-page vector PDF directly to an ATS <input type="file">
 * using the JavaScript DataTransfer API and dispatches native change/input events.
 */
export function attachPdfBytesToFileInput(
  bytes: number[],
  fileName: string
): { attached: boolean; inputCount: number; message: string } {
  const candidates = Array.from(
    document.querySelectorAll<HTMLInputElement>('input[type="file"]')
  );

  if (candidates.length === 0) {
    return {
      attached: false,
      inputCount: 0,
      message: 'No file input found on this page. Use Download PDF fallback.',
    };
  }

  // Prefer inputs that accept PDF or mention resume/cv
  const resumeInput =
    candidates.find((input) => {
      const hint = `${input.id} ${input.name} ${input.getAttribute('aria-label') ?? ''} ${
        input.accept
      }`.toLowerCase();
      return hint.includes('resume') || hint.includes('cv') || hint.includes('pdf');
    }) ?? candidates[0];

  try {
    const uint8 = new Uint8Array(bytes);
    const file = new File([uint8], fileName, {
      type: 'application/pdf',
      lastModified: Date.now(),
    });
    const transfer = new DataTransfer();
    transfer.items.add(file);

    resumeInput.files = transfer.files;
    resumeInput.dispatchEvent(new Event('input', { bubbles: true }));
    resumeInput.dispatchEvent(new Event('change', { bubbles: true }));

    return {
      attached: true,
      inputCount: candidates.length,
      message: `Attached "${fileName}" to resume upload field.`,
    };
  } catch (err) {
    return {
      attached: false,
      inputCount: candidates.length,
      message:
        err instanceof Error
          ? `DataTransfer attach failed: ${err.message}`
          : 'Could not attach PDF via DataTransfer.',
    };
  }
}
