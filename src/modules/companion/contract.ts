import { z } from 'zod';
import { defineContract } from '../../core/protocol/contract';
import type { AgentWork } from '../../core/protocol/agent-work';
import { companionTargets } from '../../core/protocol/companion-navigation';
export type { CompanionTarget } from '../../core/protocol/companion-navigation';
import type { TodoItem } from '../todo/contract';
import { careActionSchema, careStateSchema } from './care-contract';

export const companionModes = [
  'idle',
  'happy',
  'hungry',
  'sleepy',
  'working',
  'thinking',
  'celebrating',
  'reminding',
  'resting',
] as const;
export type CompanionMode = (typeof companionModes)[number];
export const companionPetIds = ['qiqi', 'lianlian', 'wanwan', 'lili'] as const;
export type CompanionPet = (typeof companionPetIds)[number];
export const companionPrefs = z.object({
  pet: z.enum(companionPetIds),
  visibleOnLaunch: z.boolean(),
  alwaysOnTop: z.boolean(),
  size: z.number().int().min(72).max(168),
  opacity: z.number().int().min(45).max(100),
  activityEnabled: z.boolean(),
  activityMinutes: z.number().int().min(1).max(240),
  waterEnabled: z.boolean(),
  waterMinutes: z.number().int().min(1).max(240),
  coursesEnabled: z.boolean(),
  courseMinutes: z.array(z.number().int().min(1).max(120)).min(1).max(2),
  todosEnabled: z.boolean(),
  spacingMinutes: z.number().int().min(1).max(30),
  quiet: z.boolean(),
});
export type CompanionPrefs = z.output<typeof companionPrefs>;
export const defaultCompanionPrefs: CompanionPrefs = {
  pet: 'qiqi',
  visibleOnLaunch: false,
  alwaysOnTop: true,
  size: 104,
  opacity: 100,
  activityEnabled: true,
  activityMinutes: 50,
  waterEnabled: true,
  waterMinutes: 60,
  coursesEnabled: true,
  courseMinutes: [15, 5],
  todosEnabled: true,
  spacingMinutes: 2,
  quiet: false,
};
export const companionPatch = companionPrefs.partial().strict();
export const companionReminders = ['rest', 'water', 'course', 'todo'] as const;
export type ReminderKind = (typeof companionReminders)[number];
export type CompanionNotice = {
  kind: ReminderKind;
  key: string;
  title: string;
  detail: string;
  targetId?: string;
  timestamp: number;
  expires: number;
};
export type CompanionGrowth = {
  level: number;
  experience: number;
  mood: number;
  hunger: number;
  energy: number;
  affection: number;
};
export const dailyLearningGoal = { tasks: 3, experience: 12 } as const;
export type CompanionLesson = {
  id: number;
  title: string;
  startAt: string;
  endAt: string;
  location: string;
};
export type CompanionSnapshot = {
  prefs: CompanionPrefs;
  contributionScope?: string;
  openAtLogin: boolean;
  expanded: boolean;
  visible: boolean;
  mode: CompanionMode;
  growth: CompanionGrowth;
  trialBalance: number;
  trialClaimed: boolean;
  activeMinutes: number;
  waterMinutesLeft: number;
  today: CompanionLesson[];
  next: CompanionLesson | null;
  todo: {
    today: number;
    overdue: number;
    completed: number;
    items: Pick<TodoItem, 'id' | 'title' | 'time' | 'status' | 'source'>[];
  };
  work: AgentWork[];
  notices: CompanionNotice[];
};

const none = z.undefined();
const snap = z.custom<CompanionSnapshot>();
const petDragPhase = z.enum(['arm', 'move', 'drop', 'cancel']);
export type PetDragPhase = z.output<typeof petDragPhase>;
export const companionContract = defineContract(
  'companion',
  {
    state: { input: none, output: snap },
    contribution: { input: none, output: z.number().int().nullable() },
    care: { input: none, output: careStateSchema.nullable() },
    careAction: { input: careActionSchema, output: careStateSchema },
    panel: { input: z.boolean(), output: snap },
    drag: { input: petDragPhase, output: none },
    hide: { input: none, output: none },
    prefs: { input: companionPatch, output: snap },
    resetPosition: { input: none, output: snap },
    login: { input: z.boolean(), output: snap },
    navigate: { input: companionTargets, output: none },
    done: { input: z.string().uuid(), output: snap },
    notice: {
      input: z.object({
        key: z.string().min(1).max(640),
        action: z.enum(['done', 'later', 'dismiss']),
      }),
      output: snap,
    },
    trial: { input: none, output: snap },
  },
  { update: snap },
);
