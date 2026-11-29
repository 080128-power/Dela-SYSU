import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { DOMParser } from '@xmldom/xmldom';
import { strFromU8, unzipSync } from 'fflate';
import { requireDefaultModel } from '../../../core/agent/model-gateway';
import { runModelTask } from '../../../core/agent/model-task';
import { fetchWebPage } from '../../../core/capabilities/web-fetch';
import { hostPorts } from '../../../core/ports';
import { llmModelSettings } from '../../../core/protocol/llm-models';
import { assertNoCredentials, profileFacts } from '../../memory';
import {
  campusAgent,
  campusProfile,
  sourceMetadata,
  sourceKind,
  type CampusProfile,
  type CampusSource,
  type ImageMime,
  type SourceMetadata,
  type SourceParagraph,
  type SourceSummary,
} from '../contract';

export const db = () => hostPorts().database();
export const isoNow = () => new Date().toISOString();
export const beijingDay = (value = new Date()) =>
  value.toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' });
type DomainPreset = { officialDomains: string[]; serviceDomains: string[] };
const presets = new Map<string, DomainPreset>();
export function registerCampusSourcePreset(institution: string, preset: DomainPreset) {
  presets.set(institution, preset);
}

export function getProfile(): CampusProfile {
  const row = db().prepare('SELECT data FROM campus_assistant_profile WHERE id=1').get() as
    { data: string } | undefined;
  const saved = campusProfile.parse(
    row
      ? JSON.parse(row.data)
      : {
          institution: '',
          department: '',
          program: '',
          grade: '',
          level: null,
          officialDomains: [],
          serviceDomains: [],
          reminders: false,
        },
  );
  const facts = profileFacts(campusAgent, 'campus', ['学校', '学院', '专业', '年级', '学段']);
  const institution = saved.institution || facts['学校']?.slice(0, 180) || '';
  const preset = presets.get(institution);
  const level = (['本科', '硕士', '博士'] as const).find((item) => item === facts['学段']);
  return {
    ...saved,
    institution,
    department: saved.department || facts['学院']?.slice(0, 180) || '',
    program: saved.program || facts['专业']?.slice(0, 180) || '',
    grade: saved.grade || facts['年级']?.slice(0, 180) || '',
    level: saved.level ?? level ?? null,
    officialDomains: saved.officialDomains.length
      ? saved.officialDomains
      : (preset?.officialDomains ?? []),
    serviceDomains: saved.serviceDomains.length
      ? saved.serviceDomains
      : (preset?.serviceDomains ?? []),
  };
}

export function saveProfile(value: CampusProfile) {
  assertNoCredentials(JSON.stringify(value));
  db()
    .prepare('INSERT OR REPLACE INTO campus_assistant_profile VALUES(1,?)')
    .run(JSON.stringify(value));
  return getProfile();
}

type SourceRow = Omit<CampusSource, 'paragraphs' | 'trust' | 'expired'> & { paragraphs: string };
const columns =
  'id,title,institution,department,category,kind,original_url AS originalUrl,url,published,effective,expires,imported,paragraphs,file_name AS fileName';

export function sourceTrust(
  url: string | null,
  institution: string,
  profile: CampusProfile,
): CampusSource['trust'] {
  if (!url) return 'C';
  const parsed = new URL(url);
  const host = parsed.hostname;
  if (parsed.protocol !== 'https:' || !institution || institution !== profile.institution)
    return 'D';
  const includes = (domains: string[]) =>
    domains.some((domain) => host === domain || host.endsWith('.' + domain));
  if (includes(profile.serviceDomains)) return 'B';
  return includes(profile.officialDomains) ? 'A' : 'D';
}

function sourceOf(row: SourceRow, profile: CampusProfile): CampusSource {
  const paragraphs = JSON.parse(row.paragraphs) as SourceParagraph[];
  const deadline =
    row.expires && paragraphs.map(({ text }) => deadlineInstant(row.expires!, text)).find(Boolean);
  return {
    ...row,
    paragraphs,
    trust: sourceTrust(row.url, row.institution, profile),
    expired: Boolean(
      row.expires && (row.expires < beijingDay() || (deadline && deadline <= isoNow())),
    ),
  };
}

export function getSource(id: string): CampusSource {
  const row = db().prepare(`SELECT ${columns} FROM campus_assistant_sources WHERE id=?`).get(id) as
    SourceRow | undefined;
  if (!row) throw new Error('找不到这份校园资料');
  return sourceOf(row, getProfile());
}

export function summary(source: CampusSource): SourceSummary {
  const { paragraphs, ...view } = source;
  void paragraphs;
  return view;
}

export function listSources(input: {
  query: string;
  department?: string;
  category?: SourceMetadata['category'];
  sort: 'recent' | 'published';
}) {
  const query = input.query;
  const profile = getProfile();
  const rows = db()
    .prepare(
      `SELECT ${columns} FROM campus_assistant_sources
    WHERE (instr(lower(title), lower(?))>0 OR instr(lower(paragraphs), lower(?))>0)
      AND (?='' OR instr(lower(department),lower(?))>0) AND (? IS NULL OR category=?)
    ORDER BY CASE WHEN ?='published' THEN coalesce(published,'') ELSE imported END DESC, imported DESC LIMIT 60`,
    )
    .all(
      query,
      query,
      input.department ?? '',
      input.department ?? '',
      input.category ?? null,
      input.category ?? null,
      input.sort,
    ) as SourceRow[];
  return rows.map((row) => summary(sourceOf(row, profile)));
}

export function textParagraphs(text: string): SourceParagraph[] {
  return text
    .replaceAll('\r', '')
    .split(/\n\s*\n+/)
    .flatMap((block) =>
      block.trim()
        ? Array.from(block.trim().matchAll(/[\s\S]{1,1600}/g), ([part]) => part.trim())
        : [],
    )
    .filter(Boolean)
    .slice(0, 100)
    .map((part, index) => ({ location: `第 ${index + 1} 段`, text: part }));
}

export function datesIn(text: string): string[] {
  return Array.from(
    text.matchAll(/(?<!\d)(20\d{2})\s*[-年/.]\s*(\d{1,2})\s*[-月/.]\s*(\d{1,2})\s*日?(?!\d)/g),
    ([, year, month, day]) => `${year}-${month!.padStart(2, '0')}-${day!.padStart(2, '0')}`,
  ).filter(
    (date) =>
      /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      !Number.isNaN(Date.parse(date)) &&
      new Date(date).toISOString().startsWith(date),
  );
}

export const deadlineMention = /截止|有效期至|受理至|开放至|截至|最迟|前提交|之前提交|止于/;
export function deadlineInstant(day: string, text: string): string | null {
  for (const clause of text.split(/[\n。；;]/)) {
    if (!deadlineMention.test(clause) || !datesIn(clause).includes(day)) continue;
    const clock = /(?:^|[^\d])(\d{1,2})\s*[:：]\s*(\d{2})(?!\d)/.exec(clause);
    if (!clock) continue;
    const instant = Date.parse(`${day}T${clock[1]!.padStart(2, '0')}:${clock[2]}:00+08:00`);
    if (Number.isFinite(instant)) return new Date(instant).toISOString();
  }
  return null;
}

function detectedDates(text: string): Pick<SourceMetadata, 'published' | 'effective' | 'expires'> {
  const dateAfter = (labels: RegExp) => datesIn(labels.exec(text)?.[1] ?? '')[0];
  return {
    published: dateAfter(/(?:发布日期|发布时间|发布于|发布日|印发日期)[：:\s]*([^\n。]{6,40})/),
    effective: dateAfter(/(?:生效日期|生效时间)[：:\s]*([^\n。]{6,42})/),
    expires: dateAfter(
      /(?:有效期至|申请截止日期|报名截止日期|提交截止日期|截止时间|截止日期)[：:\s]*([^\n。]{6,48})/,
    ),
  };
}

function insertSource(
  meta: SourceMetadata,
  kind: CampusSource['kind'],
  paragraphs: SourceParagraph[],
  urls?: [string, string],
  file?: { name: string; bytes: Uint8Array },
) {
  if (!paragraphs.length) throw new Error('这份资料没有可读取的文字');
  const text = paragraphs.map(({ text }) => text).join('\n');
  const detected = detectedDates(text);
  const profile = getProfile();
  const existing =
    urls &&
    (db()
      .prepare(
        'SELECT id FROM campus_assistant_sources WHERE url=? AND paragraphs=? ORDER BY imported DESC LIMIT 1',
      )
      .get(urls[1], JSON.stringify(paragraphs)) as { id: string } | undefined);
  if (existing) return summary(getSource(existing.id));
  const key = randomUUID();
  if (file) {
    const dir = sourceFolder(key);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, file.name), file.bytes, { flag: 'wx', mode: 0o600 });
  }
  db()
    .prepare(
      `INSERT INTO campus_assistant_sources
    (id,title,institution,department,category,kind,original_url,url,published,effective,expires,imported,paragraphs,file_name)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .run(
      key,
      meta.title,
      meta.institution || profile.institution,
      meta.department,
      meta.category,
      kind,
      urls?.[0] ?? null,
      urls?.[1] ?? null,
      meta.published ?? detected.published ?? null,
      meta.effective ?? detected.effective ?? null,
      meta.expires ?? detected.expires ?? null,
      isoNow(),
      JSON.stringify(paragraphs),
      file?.name ?? null,
    );
  return summary(getSource(key));
}

function sourceFolder(id: string): string {
  return join(hostPorts().paths.userData(), 'campus-assistant', 'sources', id);
}

export function sourcePath(source: CampusSource) {
  return source.fileName ? join(sourceFolder(source.id), source.fileName) : null;
}

export function addText(input: SourceMetadata & { content: string }) {
  assertNoCredentials(input.content);
  return insertSource(input, 'text', textParagraphs(input.content));
}

export async function addUrl(input: Partial<SourceMetadata> & { url: string }) {
  const url = new URL(input.url);
  url.hash = '';
  const fetched = await fetchWebPage(url.toString(), 0, undefined, true);
  const profile = getProfile();
  const meta = sourceMetadata.parse({
    title: fetched.title?.slice(0, 160) || new URL(fetched.source.url).hostname,
    institution: profile.institution,
    department: '',
    category: '综合办事',
    ...input,
  });
  return insertSource(meta, 'web', textParagraphs(fetched.text), [input.url, fetched.source.url]);
}

export function reviseSource({ id, ...meta }: SourceMetadata & { id: string }) {
  getSource(id);
  db()
    .prepare(
      `UPDATE campus_assistant_sources SET title=?,institution=?,department=?,category=?,
    published=?,effective=?,expires=? WHERE id=?`,
    )
    .run(
      meta.title,
      meta.institution,
      meta.department,
      meta.category,
      meta.published ?? null,
      meta.effective ?? null,
      meta.expires ?? null,
      id,
    );
  return summary(getSource(id));
}

const wordNS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
export function wordParagraphs(bytes: Uint8Array): SourceParagraph[] {
  const file = unzipSync(bytes, {
    filter: ({ name, originalSize }) =>
      name === 'word/document.xml' && originalSize <= 3 * 1024 * 1024,
  })['word/document.xml'];
  if (!file) throw new Error('找不到可读取的 Word 正文，请提供 DOCX 文件');
  const xml = strFromU8(file);
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('Word 正文包含不支持的 XML 声明');
  const document = new DOMParser().parseFromString(xml, 'application/xml');
  return textParagraphs(
    Array.from(document.getElementsByTagNameNS(wordNS, 'p'), (node) =>
      Array.from(node.getElementsByTagNameNS(wordNS, 't'), (text) => text.textContent ?? '').join(
        '',
      ),
    ).join('\n\n'),
  );
}

const extensionKinds = {
  '.pdf': 'pdf',
  '.docx': 'docx',
  '.txt': 'text',
  '.md': 'text',
  '.png': 'image',
  '.jpg': 'image',
  '.jpeg': 'image',
  '.webp': 'image',
} as const;

async function imageParagraphs(bytes: Uint8Array, ext: string) {
  const selection = requireDefaultModel();
  if (!llmModelSettings(selection.provider, selection.model).vision)
    throw new Error('图片需要支持图片输入的模型，请到模型服务更换默认模型');
  const mimeType: ImageMime =
    ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  const text = await runModelTask(
    selection,
    '逐字转录这张校园通知图片中的可辨认文字，保留分段。看不清时标注无法辨认；不要扩写或编造。只输出转录。',
    '请转录所选通知。',
    AbortSignal.timeout(90000),
    [{ type: 'image', mimeType, data: Buffer.from(bytes).toString('base64') }],
  );
  return textParagraphs(text).map((paragraph, index) => ({
    ...paragraph,
    location: `图片转录第 ${index + 1} 段`,
  }));
}

export async function addFile(input: {
  name: string;
  bytes: Uint8Array;
  pdfPages?: SourceParagraph[];
}) {
  const name = basename(input.name).replace(/[<>:"/\\|?*\p{Cc}]/gu, '＿');
  const extension = extname(name).toLowerCase();
  const kind = sourceKind.safeParse(extensionKinds[extension as keyof typeof extensionKinds]);
  if (!kind.success) throw new Error('请选择 PDF、DOCX、TXT、Markdown 或常用图片格式');
  const { bytes } = input;
  const paragraphs =
    kind.data === 'pdf'
      ? (input.pdfPages ?? [])
      : kind.data === 'docx'
        ? wordParagraphs(bytes)
        : kind.data === 'image'
          ? await imageParagraphs(bytes, extension)
          : textParagraphs(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  if (kind.data === 'pdf' && !Buffer.from(bytes.subarray(0, 1024)).includes('%PDF-'))
    throw new Error('文件不是可读取的 PDF');
  return insertSource(
    { title: name.slice(0, 160), department: '', institution: '', category: '综合办事' },
    kind.data,
    paragraphs,
    undefined,
    { name, bytes },
  );
}
