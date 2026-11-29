import { z } from 'zod';
import { defineContract } from '../../core/protocol/contract';

export const campusAgent = 'campus-assistant';
export const campusProject = '校园事务管理';
export const campusTabs = ['guide', 'notice', 'cases', 'materials', 'library'] as const;
export const campusLevels = ['本科', '硕士', '博士'] as const;
export const caseStatus = z.enum([
  'exploring',
  'pending',
  'preparing',
  'ready',
  'submitted',
  'processing',
  'completed',
  'cancelled',
]);
export const statuses = {
  exploring: '待了解',
  pending: '待准备',
  preparing: '准备中',
  ready: '待提交',
  submitted: '已提交',
  processing: '办理中',
  completed: '已完成',
  cancelled: '已取消',
} as const;
export const categories = [
  '综合办事',
  '证件与证明',
  '奖助学金',
  '住宿',
  '考试教务',
  '比赛活动',
  '毕业',
  '其他',
] as const;
export const categorySchema = z.enum(categories);
export const subject = z.string().trim().min(1).max(160);
const shortText = z.string().trim().max(180);
const id = z.uuid();
const optionalDate = z.iso.date().nullable().optional();
const domainList = z
  .array(
    z
      .string()
      .trim()
      .toLowerCase()
      .regex(
        /^(?=.{4,253}$)[a-z0-9]+(?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9]+(?:[a-z0-9-]*[a-z0-9])?)+$/,
      ),
  )
  .max(10);
export const campusProfile = z.object({
  institution: shortText,
  department: shortText,
  program: shortText,
  grade: shortText,
  level: z.enum(campusLevels).nullable(),
  officialDomains: domainList,
  serviceDomains: domainList,
  reminders: z.boolean(),
});
export type CampusProfile = z.infer<typeof campusProfile>;
export const trust = z.enum(['A', 'B', 'C', 'D']);
export const sourceKind = z.enum(['web', 'pdf', 'docx', 'text', 'image']);
export const paragraphSchema = z.object({
  location: z.string().trim().min(1).max(50),
  text: z.string().trim().min(1).max(10000),
});
export type SourceParagraph = z.infer<typeof paragraphSchema>;
const metadata = z.object({
  title: subject,
  institution: shortText,
  department: shortText,
  category: categorySchema,
  published: optionalDate,
  effective: optionalDate,
  expires: optionalDate,
});
export const sourceMetadata = metadata;
export type SourceMetadata = z.infer<typeof sourceMetadata>;
export interface CampusSource extends SourceMetadata {
  id: string;
  kind: z.infer<typeof sourceKind>;
  originalUrl: string | null;
  url: string | null;
  imported: string;
  trust: z.infer<typeof trust>;
  expired: boolean;
  fileName: string | null;
  paragraphs: SourceParagraph[];
}
export type SourceSummary = Omit<CampusSource, 'paragraphs'>;
export const fileLimit = 16 * 1024 * 1024;
const imageKind = z.enum(['image/png', 'image/jpeg', 'image/webp']);
export const fileInput = z.object({
  name: subject,
  bytes: z
    .instanceof(Uint8Array)
    .refine((bytes) => bytes.length > 0 && bytes.length <= fileLimit, '文件须小于 16 MB'),
  pdfPages: z.array(paragraphSchema).max(100).optional(),
});
const urlSchema = z
  .string()
  .trim()
  .max(2000)
  .pipe(z.url({ protocol: /^https?$/ }));

export const evidenceSchema = z.object({
  sourceId: id,
  location: subject,
  quote: z.string().trim().min(4).max(700),
});
export type Citation = z.infer<typeof evidenceSchema>;
export const factKinds = [
  '事项简介',
  '发布单位',
  '发布时间',
  '适用对象',
  '申请条件',
  '所需材料',
  '截止时间',
  '办理步骤',
  '办理地点',
  '线上入口',
  '联系方式',
  '注意事项',
] as const;
export const factSchema = z.object({
  kind: z.enum(factKinds),
  text: z.string().trim().min(1).max(850),
  citation: evidenceSchema.optional(),
  basis: z.enum(['guidance', 'unverified']).optional(),
});
export const sourceFacts = z.object({
  title: subject,
  overview: z.string().trim().min(1).max(1800),
  applicability: z.enum(['applicable', 'inapplicable', 'unclear']).optional(),
  missing: z.array(subject).max(10),
  facts: z.array(factSchema).max(32),
});
export const caseUpdate = z.object({
  caseId: id,
  status: caseStatus,
  note: z.string().trim().min(1).max(600),
});
export const materialDraftNames = [
  '事务概览.md',
  '申请条件.md',
  '材料清单.md',
  '办理流程.md',
  '办理进度.md',
  '申请书草稿.md',
] as const;
const materialDraft = z.object({
  name: z.enum(materialDraftNames),
  markdown: z.string().trim().min(1).max(12000),
});
export const caseDraft = z.object({
  caseId: id.optional(),
  title: subject,
  category: categorySchema,
  applicant: shortText,
  requirements: z.array(subject).max(20),
  materials: z.array(subject).max(25),
  steps: z.array(subject).max(20),
  deadline: z.object({ date: z.iso.date(), citation: evidenceSchema }).optional(),
  tasks: z
    .array(
      z.object({
        title: subject,
        description: z.string().trim().max(800),
        due: z.iso.datetime().optional(),
        slot: z.object({ start: z.iso.datetime(), end: z.iso.datetime() }).optional(),
        existingTaskId: id.optional(),
      }),
    )
    .max(16),
  drafts: z.array(materialDraft).max(6),
});
export type CaseDraft = z.infer<typeof caseDraft>;
export type CaseUpdate = z.infer<typeof caseUpdate>;
export type CampusAnalysis = z.infer<typeof sourceFacts>;
export type MaterialName = (typeof materialDraftNames)[number];
export type CaseStatus = z.infer<typeof caseStatus>;
export const runInput = z.object({
  mode: z.enum(['guide', 'notice', 'cases', 'materials']),
  request: z.string().trim().max(5000),
  sourceIds: z.array(id).max(6),
  url: urlSchema.optional(),
  caseId: id.optional(),
});
export type CampusRunInput = z.infer<typeof runInput>;
export interface CampusCase {
  id: string;
  projectId: string;
  folder: string;
  title: string;
  institution: string;
  category: z.infer<typeof categorySchema>;
  applicant: string;
  requirements: string[];
  materials: string[];
  steps: string[];
  deadline: string | null;
  deadlineAt: string | null;
  status: CaseStatus;
  sourceIds: string[];
  taskIds: string[];
  updated: string;
  revision: number;
  checked: string[];
  history: { status: CaseStatus; note: string; time: string }[];
}
export interface CampusResult {
  sessionId: string | null;
  analysis: CampusAnalysis;
  sources: SourceSummary[];
  notes: string[];
  proposal: {
    id: string;
    plan?: CaseDraft;
    update?: CaseUpdate;
    conflicts: string[];
  } | null;
}
export const campusContract = defineContract('campus-assistant', {
  profile: { input: z.undefined(), output: campusProfile },
  saveProfile: { input: campusProfile, output: campusProfile },
  sources: {
    input: z.object({
      query: z.string().trim().max(160),
      department: shortText.optional(),
      category: categorySchema.optional(),
      sort: z.enum(['recent', 'published']).default('published'),
    }),
    output: z.array(z.custom<SourceSummary>()),
  },
  source: { input: id, output: z.custom<CampusSource>() },
  addText: {
    input: metadata.extend({ content: z.string().trim().min(1).max(80000) }),
    output: z.custom<SourceSummary>(),
  },
  addUrl: {
    input: metadata.partial().extend({ url: urlSchema }),
    output: z.custom<SourceSummary>(),
  },
  addFile: { input: fileInput, output: z.custom<SourceSummary>() },
  reviseSource: { input: metadata.extend({ id }), output: z.custom<SourceSummary>() },
  cases: { input: z.undefined(), output: z.array(z.custom<CampusCase>()) },
  run: { input: runInput, output: z.custom<CampusResult>() },
  cancel: { input: z.undefined(), output: z.void() },
  apply: { input: id, output: z.custom<CampusCase>() },
  update: {
    input: caseUpdate.extend({ revision: z.number().int().min(1) }),
    output: z.custom<CampusCase>(),
  },
  check: {
    input: z.object({ id, item: subject, checked: z.boolean(), revision: z.number().int().min(1) }),
    output: z.custom<CampusCase>(),
  },
  attach: { input: z.object({ caseId: id, sourceId: id }), output: z.custom<CampusCase>() },
});

export type ImageMime = z.infer<typeof imageKind>;

declare module '../../app/module' {
  interface NavTargets {
    campusAssistant: {};
  }
}
