import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

declare const __PDF_ASSET_DIR__: string;

export async function extractPdfPages(bytes: Uint8Array): Promise<string[]> {
  GlobalWorkerOptions.workerSrc = workerUrl;
  const assets = new URL(
    import.meta.env.DEV ? '/@fs/' + __PDF_ASSET_DIR__ + '/' : './pdfjs/',
    window.location.href,
  ).href;
  const task = getDocument({
    data: bytes,
    cMapUrl: assets + 'cmaps/',
    cMapPacked: true,
    standardFontDataUrl: assets + 'standard_fonts/',
    wasmUrl: assets + 'wasm/',
  });
  try {
    const document = await task.promise;
    if (document.numPages > 80) throw new Error('每次最多读取 80 页 PDF，请拆分文件。');
    const pages = [];
    let length = 0;
    for (let index = 1; index <= document.numPages; index++) {
      const page = await document.getPage(index);
      const { items } = await page.getTextContent();
      const text = items
        .flatMap((item) => ('str' in item ? [item.str, item.hasEOL ? '\n' : ' '] : []))
        .join('');
      length += text.length + 1;
      if (length > 200000) throw new Error('PDF 文字超过 20 万字，请拆分文件。');
      pages.push(text);
    }
    return pages;
  } finally {
    await task.destroy();
  }
}
