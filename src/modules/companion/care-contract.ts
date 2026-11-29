import { z } from 'zod';

const key = z.string().regex(/^[a-z][a-z0-9-]{1,39}$/);
const nonnegative = z.number().int().nonnegative();
const indicator = nonnegative.max(100);
const maxPrice = nonnegative.max(500);
const requestId = z.uuid();
const slot = z.enum(['decor', 'clothing', 'background', 'animation', 'skin']);
const outfits = z
  .object({
    decor: key.optional(),
    clothing: key.optional(),
    background: key.optional(),
    animation: key.optional(),
    skin: key.optional(),
  })
  .strict();
const item = z.object({
  id: key,
  kind: z.enum(['food', 'toy', ...slot.options]),
  name: z.string().min(1).max(60),
  detail: z.string().min(1).max(160),
  price: maxPrice,
  level: z.number().int().min(1).max(5),
  quantity: nonnegative.max(99),
});
export const careStateSchema = z.object({
  balance: z.number().int(),
  experience: nonnegative,
  helped: nonnegative,
  level: z.number().int().min(1).max(5),
  rank: z.string().min(1).max(12),
  levelStart: nonnegative,
  nextLevelAt: nonnegative.nullable(),
  hunger: indicator,
  mood: indicator,
  energy: indicator,
  affection: indicator,
  playAfter: nonnegative.nullable(),
  outfits,
  cue: z.enum(['feed', 'play', 'toy']).nullable(),
  catalog: z.array(item).max(60),
  achievements: z
    .array(
      z.object({
        id: key,
        name: z.string().min(1).max(60),
        detail: z.string().min(1).max(160),
        achieved: z.boolean(),
      }),
    )
    .max(30),
});
export const careActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('buy'), requestId, itemId: key, maxPrice }).strict(),
  z.object({ action: z.literal('feed'), requestId, itemId: key }).strict(),
  z.object({ action: z.literal('quickFeed'), requestId, maxPrice }).strict(),
  z.object({ action: z.literal('play'), requestId, itemId: key.optional() }).strict(),
  z.object({ action: z.literal('equip'), requestId, itemId: key }).strict(),
  z.object({ action: z.literal('unequip'), requestId, slot }).strict(),
]);
export type CareState = z.infer<typeof careStateSchema>;
export type CareAction = z.infer<typeof careActionSchema>;
export type CareItem = z.infer<typeof item>;
export type PetOutfit = z.infer<typeof outfits>;
