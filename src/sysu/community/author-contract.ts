import { z } from 'zod';

const badge = z.object({
  id: z.string().min(1).max(48),
  label: z.string().min(1).max(40),
});
const achievement = z.object({
  level: z.number().int().positive(),
  title: z.string().min(1).max(40),
  badges: z.array(badge).max(12),
});

export const ownAchievementSchema = achievement.extend({
  experience: z.number().int().nonnegative(),
  nextLevelExperience: z.number().int().positive().nullable(),
});

export const communityAuthorSchema = z.object({
  id: z.uuid(),
  nickname: z.string().max(40),
  achievement: achievement.optional(),
});

export type CommunityAuthor = z.infer<typeof communityAuthorSchema>;
export type OwnAchievement = z.infer<typeof ownAchievementSchema>;
