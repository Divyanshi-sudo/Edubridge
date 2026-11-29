import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { createWorker } from 'tesseract.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

export type PDFTextItem = {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  page: number;
};

export type ExtractedPDF = {
  text: string;
  items: PDFTextItem[];
};

function extractNativeItems(
  textContent: any,
  pageNumber: number,
  pageHeight: number
): PDFTextItem[] {
  return textContent.items
    .filter(
      (item: any) =>
        typeof item.str === 'string' && item.str.trim().length > 0
    )
    .map((item: any) => ({
      text: item.str.trim(),
      x: Number(item.transform?.[4] ?? 0),
      y: pageHeight - Number(item.transform?.[5] ?? 0),
      width: Number(item.width ?? 0),
      height: Number(item.height ?? 0),
      page: pageNumber,
    }));
}

async function extractOCRItems(
  page: any,
  pageNumber: number,
  worker: Awaited<ReturnType<typeof createWorker>>,
  rotation: number,
): Promise<{ text: string; items: PDFTextItem[] }> {
  const scale = 3;

  const viewport = page.getViewport({ scale, rotation });

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');

  if (!context) {
    throw new Error('Unable to create canvas context for OCR.');
  }

  canvas.width = viewport.width;
  canvas.height = viewport.height;

  await page.render({
    canvas,
    canvasContext: context,
    viewport,
  }).promise;

  const result = await worker.recognize(canvas, {}, { tsv: true });
  const tsv = (result.data as any).tsv ?? '';
  const items: PDFTextItem[] = [];

  for (const row of tsv.split('\n').slice(1)) {
    const columns = row.split('\t');
    if (columns.length < 12 || Number(columns[0]) !== 5) continue;
    const word = columns.slice(11).join('\t').trim();
    const confidence = Number(columns[10]);
    if (!word || confidence < 20) continue;
    const left = Number(columns[6]);
    const top = Number(columns[7]);
    items.push({
      text: word,
      x: left / scale,
      y: top / scale,
      width: Number(columns[8]) / scale,
      height: Number(columns[9]) / scale,
      page: pageNumber,
    });
  }

  // Colored class blocks are reliable occupied-cell evidence even when OCR
  // misses the tiny course label. Add their bounds as synthetic text regions.
  const coloredBlocks = extractColoredBlocks(context, canvas.width, canvas.height, scale, pageNumber);
  items.push(...coloredBlocks);
  const text = result.data.text ?? '';
  return { text, items };
}

function extractColoredBlocks(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  scale: number,
  pageNumber: number,
): PDFTextItem[] {
  const step = 3;
  const gridWidth = Math.floor(width / step);
  const gridHeight = Math.floor(height / step);
  const pixels = context.getImageData(0, 0, width, height).data;
  const colored = new Uint8Array(gridWidth * gridHeight);
  const visited = new Uint8Array(colored.length);

  for (let y = 0; y < gridHeight; y++) {
    for (let x = 0; x < gridWidth; x++) {
      const offset = (y * step * width + x * step) * 4;
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      const minimum = Math.min(red, green, blue);
      const maximum = Math.max(red, green, blue);
      if (minimum > 110 && maximum - minimum > 16) colored[y * gridWidth + x] = 1;
    }
  }

  const blocks: PDFTextItem[] = [];
  for (let index = 0; index < colored.length; index++) {
    if (!colored[index] || visited[index]) continue;
    const queue = [index];
    visited[index] = 1;
    let minX = gridWidth;
    let minY = gridHeight;
    let maxX = 0;
    let maxY = 0;
    let pixelCount = 0;

    while (queue.length) {
      const current = queue.pop()!;
      const x = current % gridWidth;
      const y = Math.floor(current / gridWidth);
      pixelCount++;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      for (const [nextX, nextY] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        if (nextX < 0 || nextX >= gridWidth || nextY < 0 || nextY >= gridHeight) continue;
        const next = nextY * gridWidth + nextX;
        if (colored[next] && !visited[next]) {
          visited[next] = 1;
          queue.push(next);
        }
      }
    }

    const blockWidth = maxX - minX + 1;
    const blockHeight = maxY - minY + 1;
    if (blockWidth < 10 || blockHeight < 10 || pixelCount < 40) continue;
    blocks.push({
      text: '__occupied_block__',
      x: minX * step / scale,
      y: minY * step / scale,
      width: blockWidth * step / scale,
      height: blockHeight * step / scale,
      page: pageNumber,
    });
  }
  return blocks;
}

function timetableOCRScore(items: PDFTextItem[]): number {
  const text = items.map((item) => item.text).join(' ').toLowerCase();
  const dayCount = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
    .filter((day) => new RegExp(`\\b${day}\\b`, 'i').test(text)).length;
  const timeCount = text.match(/\b\d{1,2}:?\d{2}\s*[-–]\s*\d{1,2}:?\d{2}\b/g)?.length ?? 0;
  const timeFragments = items.filter((item) => /\b\d{1,2}:?\d{2}\s*[-–—]?\b/.test(item.text)).length;
  const dayItems = items.filter((item) => /\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(item.text));
  const timeItems = items.filter((item) => /\d{1,2}:?\d{2}/.test(item.text));
  const daySpreadX = dayItems.length ? Math.max(...dayItems.map((item) => item.x)) - Math.min(...dayItems.map((item) => item.x)) : 0;
  const daySpreadY = dayItems.length ? Math.max(...dayItems.map((item) => item.y)) - Math.min(...dayItems.map((item) => item.y)) : 0;
  const timeSpreadX = timeItems.length ? Math.max(...timeItems.map((item) => item.x)) - Math.min(...timeItems.map((item) => item.x)) : 0;
  const timeSpreadY = timeItems.length ? Math.max(...timeItems.map((item) => item.y)) - Math.min(...timeItems.map((item) => item.y)) : 0;
  const rowsLayout = daySpreadY > daySpreadX && timeSpreadX > timeSpreadY;
  const columnsLayout = daySpreadX > daySpreadY && timeSpreadY > timeSpreadX;
  const layoutBonus = dayCount >= 2 && timeItems.length >= 2 && (rowsLayout || columnsLayout) ? 20 : 0;
  return dayCount * 10 + timeCount * 3 + timeFragments + layoutBonus;
}

export async function extractPDFData(
  file: File
): Promise<ExtractedPDF> {
  try {
    const pdf = await pdfjsLib.getDocument({
      data: await file.arrayBuffer(),
    }).promise;

    let fullText = '';
    const allItems: PDFTextItem[] = [];
    let worker: Awaited<ReturnType<typeof createWorker>> | undefined;

    try {
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        const page = await pdf.getPage(pageNumber);

        const viewport = page.getViewport({ scale: 1 });

        const content = await page.getTextContent();

        const nativeItems = extractNativeItems(content, pageNumber, viewport.height);

        const nativeText = nativeItems.map((item) => item.text).join(' ');

        // Use the actual embedded PDF text whenever possible.
        if (nativeItems.length >= 5 && nativeText.trim().length >= 15) {
          allItems.push(...nativeItems);

          fullText += `\n--- Page ${pageNumber} ---\n${nativeText}\n`;
        } else {
          // Load OCR only when a page is scanned. Timetables are commonly
          // landscape tables scanned into portrait pages, so check both axes.
          worker ??= await createWorker('eng');
          await worker.setParameters({ tessedit_pageseg_mode: '11' });
          const candidates = [
            await extractOCRItems(page, pageNumber, worker, 0),
            await extractOCRItems(page, pageNumber, worker, 90),
          ];
          if (Math.max(...candidates.map((candidate) => timetableOCRScore(candidate.items))) < 36) {
            candidates.push(await extractOCRItems(page, pageNumber, worker, 270));
          }
          const ocr = candidates.sort(
            (first, second) => timetableOCRScore(second.items) - timetableOCRScore(first.items),
          )[0];

          allItems.push(...ocr.items);

          fullText += `\n--- Page ${pageNumber} ---\n${ocr.text}\n`;
        }
      }
    } finally {
      await worker?.terminate();
    }

    if (!allItems.length) {
      throw new Error(
        'No readable text was found in this PDF.'
      );
    }

    return {
      text: fullText.trim(),
      items: allItems,
    };
  } catch (error) {
    console.error('PDF extraction error:', error);

    throw new Error(
      error instanceof Error
        ? `PDF extraction failed: ${error.message}`
        : 'Unable to extract PDF data.'
    );
  }
}
