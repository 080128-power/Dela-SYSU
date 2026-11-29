import { z } from 'zod';
import { providerIdSchema } from '../../core/protocol/agent';
import { defineContract } from '../../core/protocol/contract';

const clock = { hour: z.number().int().min(0).max(23), minute: z.number().int().min(0).max(59) };
const schedule = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('once'), at: z.string().datetime() }).strict(),
  z.object({ kind: z.literal('daily'), ...clock }).strict(),
  z
    .object({ kind: z.literal('weekly'), ...clock, weekday: z.number().int().min(0).max(6) })
    .strict(),
]);
const id = z.string().uuid();

export const automationSpec = z
  .object({
    name: z.string().trim().min(1).max(80),
    instruction: z.string().trim().min(1).max(8000),
    providerId: providerIdSchema,
    model: z.string().min(1).max(250),
    includeTodos: z.boolean(),
    schedule,
  })
  .strict();

const save = automationSpec.extend({ id: id.optional() });
export type AutomationSpec = z.infer<typeof automationSpec>;
export type AutomationSchedule = z.infer<typeof schedule>;
export type AutomationSave = z.infer<typeof save>;
export type RunStatus = 'running' | 'succeeded' | 'failed' | 'stopped' | 'interrupted';

export interface AutomationJob extends AutomationSpec {
  id: string;
  paused: boolean;
  nextAt: number | null;
  lastRun: { status: RunStatus; startedAt: number } | null;
}

export interface AutomationRun {
  id: string;
  trigger: 'scheduled' | 'manual';
  startedAt: number;
  status: RunStatus;
  result: string | null;
  sessionId: string | null;
}

export interface AutomationTimelineItem extends Omit<AutomationRun, 'result'> {
  name: string;
}

const state = z.custom<AutomationJob[]>();
const timeline = z.custom<AutomationTimelineItem[]>();
export const automationContract = defineContract(
  'automation',
  {
    state: { input: z.undefined(), output: state },
    history: { input: id, output: z.custom<AutomationRun[]>() },
    timeline: { input: z.undefined(), output: timeline },
    save: { input: save, output: state },
    pause: { input: z.object({ id, paused: z.boolean() }).strict(), output: state },
    remove: { input: id, output: state },
    run: { input: id, output: state },
    stop: { input: id, output: state },
  },
  { state, history: z.undefined(), timeline },
);
