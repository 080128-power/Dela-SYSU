import { z } from 'zod';

export const companionTargets = z.discriminatedUnion('page', [
  z.object({ page: z.literal('sysuTimetable') }),
  z.object({ page: z.literal('todo'), todoId: z.string().min(1).max(512).optional() }),
  z.object({
    page: z.literal('chat'),
    projectId: z.string().uuid().nullable(),
    sessionId: z.string().uuid().optional(),
  }),
  z.object({ page: z.literal('community') }),
  z.object({ page: z.literal('qa') }),
]);

export type CompanionTarget = z.output<typeof companionTargets>;
