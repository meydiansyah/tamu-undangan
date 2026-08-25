import { createWorker } from 'tesseract.js';

// ponytail: naive first-line-is-name / rest-is-address heuristic. Good enough
// as an OCR *starting point* for the manual-correction flow; a real
// handwriting parser (name/address/notes field detection) is future work if
// scanned formats turn out to be consistent enough to justify it.
export async function recognizeImage(file, onProgress) {
  const worker = await createWorker('ind+eng', 1, {
    logger: (m) => {
      if (onProgress && m.status === 'recognizing text') onProgress(m.progress);
    },
  });
  try {
    const { data } = await worker.recognize(file);
    const lines = data.text
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    return {
      text: data.text,
      nama: lines[0] || '',
      alamat: lines.slice(1).join(', '),
    };
  } finally {
    await worker.terminate();
  }
}
