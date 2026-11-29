import { z } from 'zod';
import { defineContract } from '../../core/protocol/contract';
import type { SpecialistDefinition } from '../../core/agent/specialists';

export const learningAgent = 'learning-planner';
export const learningProject = '学习规划与备考';
export const learningLevel = z.enum(['undergraduate', 'masters', 'doctorate']);
export const levels = { undergraduate: '本科', masters: '硕士', doctorate: '博士' } as const;
export const learningProfile = z.object({
  level: learningLevel,
  school: z.string().trim().min(1).max(100),
  program: z.string().trim().min(1).max(150),
  goal: z.string().trim().min(1).max(500),
  hours: z.number().int().min(1).max(90),
  exam: z.string().trim().max(300),
  preferences: z.string().trim().max(500),
});
export type LearningProfile = z.infer<typeof learningProfile>;

export const planningFiles = {
  'learning_profile.md': '学习档案',
  'semester_plan.md': '学期计划',
  'weekly_plan.md': '每周安排',
  'exam_plan.md': '考试备考',
  'course_analysis.md': '课程与薄弱环节',
  'learning_progress.md': '学习进度和复盘',
  'goals.md': '短期和长期目标',
} as const;
export const planningFile = z.enum(Object.keys(planningFiles) as (keyof typeof planningFiles)[]);
export type PlanningFile = keyof typeof planningFiles;

const task = z.object({
  title: z.string().trim().min(3).max(100),
  course: z.string().trim().min(1).max(100),
  goal: z.string().trim().min(4).max(400),
  minutes: z.number().int().min(5).max(480),
  priority: z.enum(['high', 'normal', 'low']),
  due: z.iso.datetime(),
  criterion: z.string().trim().min(4).max(300),
  slot: z.object({ start: z.iso.datetime(), end: z.iso.datetime() }).optional(),
  existingTaskId: z.uuid().optional(),
});
export const workoutPlan = z.object({
  reason: z.string().trim().min(5).max(900),
  files: z
    .array(z.object({ name: planningFile, markdown: z.string().trim().min(20).max(12000) }))
    .max(6),
  tasks: z.array(task).max(12),
  completedTaskIds: z.array(z.uuid()).max(12).optional(),
});
export type PlanDraft = z.infer<typeof workoutPlan>;
export type PlanProposal = PlanDraft & {
  id: string;
  sessionId: string;
  receivedAt: string;
  appliedFiles: PlanningFile[];
  tasksApplied: boolean;
  rejected: boolean;
  completedTaskTitles: string[];
};
export interface PlannerState {
  profile: LearningProfile | null;
  remembered: Partial<Pick<LearningProfile, 'level' | 'school' | 'program'>>;
  projectId: string | null;
  files: { name: PlanningFile; id: string }[];
  proposal: PlanProposal | null;
  followUp: boolean;
  nextCheck: string | null;
  error: string | null;
  running: boolean;
}

const state = z.custom<PlannerState>();
export const plannerContract = defineContract(
  'learning-planner',
  {
    agents: {
      input: z.undefined(),
      output: z.custom<Omit<SpecialistDefinition, 'systemPrompt'>[]>(),
    },
    state: { input: z.undefined(), output: state },
    profile: { input: learningProfile, output: state },
    run: { input: z.object({ request: z.string().trim().min(1).max(2000) }), output: state },
    cancel: { input: z.undefined(), output: z.void() },
    applyFile: { input: z.object({ id: z.uuid(), name: planningFile }), output: state },
    applyTasks: { input: z.uuid(), output: state },
    dismiss: { input: z.uuid(), output: state },
    followUp: { input: z.boolean(), output: state },
  },
  { changed: state },
);

declare module '../../app/module' {
  interface NavTargets {
    learningPlanner: {};
  }
}
