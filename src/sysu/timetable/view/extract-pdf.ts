import { extractPdfPages } from '../../../modules/preview/view';

export async function extractSchedulePdf(bytes: Uint8Array): Promise<string> {
  const text = (await extractPdfPages(bytes)).join('\n') + '\n';
  if (!text.trim())
    throw new Error('PDF 中没有可提取的文字。请导出可复制文字的 PDF 或 Word 课表。');
  return text;
}
