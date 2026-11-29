import { z } from 'zod';
import { defineContract } from '../../core/protocol/contract';

export const memoryDomain = z.enum([
  'learning',
  'campus',
  'career',
  'health',
  'social',
  'research',
  'general',
]);
export type MemoryDomain = z.infer<typeof memoryDomain>;
export const domainLabels: Record<MemoryDomain, string> = {
  learning: '学习',
  campus: '校园',
  career: '职业',
  health: '健康',
  social: '社交',
  research: '科研',
  general: '通用',
};
export const memoryType = z.enum(['domain', 'profile', 'episode']);
export type MemoryType = z.infer<typeof memoryType>;
export const memoryStatus = z.enum(['pending', 'confirmed', 'rejected', 'archived']);
export type MemoryStatus = z.infer<typeof memoryStatus>;

export const memoryText = z.string().trim().min(1).max(1000);
export const memoryDraft = z.object({
  domain: memoryDomain,
  type: memoryType,
  content: memoryText,
  topic: z.string().trim().min(1).max(100).optional(),
  expiresAt: z.iso.datetime().optional(),
});
export type MemoryDraft = z.infer<typeof memoryDraft>;
export type MemoryRecord = Omit<MemoryDraft, 'expiresAt'> & {
  id: string;
  status: MemoryStatus;
  importance: number;
  confidence: number;
  userConfirmed: boolean;
  createdAt: string;
  updatedAt: string;
  expiresAt: string | null;
  sourceAgent: string | null;
  sourceConversation: string | null;
  sourceTask: string | null;
  supersedes: string | null;
  revision: number;
};
export type MemoryHistory = Pick<
  MemoryRecord,
  'content' | 'domain' | 'type' | 'status' | 'revision' | 'updatedAt'
>;
export interface MemoryAccess {
  automatic: boolean;
  domains: MemoryDomain[];
}
export const memoryAccess = z.object({
  automatic: z.boolean(),
  domains: z.array(memoryDomain).max(7),
});
export const memoryAgentId = z.string().regex(/^[a-z][a-z0-9-]{0,47}$/);
const id = z.uuid();
const record = z.custom<MemoryRecord>();
const access = z.custom<MemoryAccess>();

export const memoryContract = defineContract(
  'memory',
  {
    list: {
      input: z.object({
        domain: memoryDomain.optional(),
        status: memoryStatus.optional(),
        query: z.string().trim().max(120).optional(),
        offset: z.number().int().min(0).default(0),
      }),
      output: z.object({ records: z.array(record), more: z.boolean() }),
    },
    save: {
      input: memoryDraft.extend({
        id: id.optional(),
        revision: z.number().int().positive().optional(),
      }),
      output: record,
    },
    review: {
      input: z.object({
        id,
        revision: z.number().int().positive(),
        action: z.enum(['confirm', 'reject', 'archive']),
      }),
      output: record,
    },
    remove: { input: id, output: z.void() },
    details: {
      input: id,
      output: z.object({
        history: z.array(z.custom<MemoryHistory>()),
        uses: z.array(
          z.object({ agent: z.string(), time: z.string(), conversation: z.string().nullable() }),
        ),
      }),
    },
    getAccess: { input: memoryAgentId, output: access },
    setAccess: { input: z.object({ agent: memoryAgentId, access: memoryAccess }), output: access },
    exportData: { input: z.undefined(), output: z.string().nullable() },
  },
  { changed: z.undefined() },
);

declare module '../../app/module' {
  interface NavTargets {
    memory: {};
  }
}
