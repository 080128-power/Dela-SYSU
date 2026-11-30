import { z } from 'zod';
import { communityAuthorSchema } from './author-contract';

const slug = z.string().regex(/^[a-z0-9][a-z0-9-]{0,59}$/);
const name = z.string().max(80);
const uuid = z.uuid();
const offset = z.number().int().min(0).max(100_000);
const text = (max: number) => z.string().trim().min(1).max(max);
const course = z.object({ id: slug, name, subjectId: slug });
const person = communityAuthorSchema;
const vote = z.enum(['helpful', 'like']);
const target = z.enum(['question', 'answer', 'note']);
const note = z.object({
  id: uuid,
  author: person,
  body: text(1500),
  createdAt: z.iso.datetime(),
  replyToId: uuid.nullable().optional(),
});
const card = z.object({
  id: uuid,
  title: text(160),
  excerpt: z.string().max(220),
  tags: z.array(z.string().max(30)).max(5),
  course: course.extend({ subject: name }),
  author: person,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  acceptedAnswerId: uuid.nullable(),
  answers: z.number().int().nonnegative(),
  featured: z.boolean(),
});
const questionFields = {
  title: text(160),
  body: text(12_000),
  courseId: slug,
  tags: z.array(text(30)).max(5),
};
export const qaImageLimit = 5 * 1024 * 1024;
export const qaImageCount = 3;
export const isQaImageName = (name: string) =>
  !/[<>:"/\\|?*]/.test(name) &&
  !Array.from(name).some((character) => character.charCodeAt(0) < 32) &&
  /\.(png|jpe?g|webp)$/i.test(name);
const picture = z.object({
  name: z.string().max(150).refine(isQaImageName),
  bytes: z
    .instanceof(Uint8Array)
    .refine((bytes) => bytes.length > 0 && bytes.length <= qaImageLimit),
});
const imageAttachment = z.object({
  id: uuid,
  name: z.string().max(150).refine(isQaImageName),
  size: z.number().int().min(1).max(qaImageLimit),
});
const answer = z.object({
  id: uuid,
  author: person,
  body: text(8000),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  featured: z.boolean(),
  helpful: z.number().int().nonnegative(),
  likes: z.number().int().nonnegative(),
  voted: z.array(vote).max(2),
  notes: z.array(note).max(20),
  attachments: z.array(imageAttachment).max(qaImageCount).default([]),
});
const command = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('publish'),
      ...questionFields,
      requestId: uuid,
      attachments: z.array(picture).max(qaImageCount),
      confirmedPublic: z.literal(true),
    })
    .strict(),
  z.object({ action: z.literal('editQuestion'), id: uuid, ...questionFields }).strict(),
  z
    .object({
      action: z.literal('answer'),
      id: uuid,
      requestId: uuid,
      body: text(8000),
      attachments: z.array(picture).max(qaImageCount).optional(),
    })
    .strict(),
  z.object({ action: z.literal('editAnswer'), id: uuid, body: text(8000) }).strict(),
  z
    .object({
      action: z.literal('note'),
      id: uuid,
      answerId: uuid.optional(),
      replyToId: uuid.optional(),
      requestId: uuid,
      body: text(1500),
    })
    .strict(),
  z.object({ action: z.literal('accept'), id: uuid, answerId: uuid.nullable() }).strict(),
  z.object({ action: z.literal('vote'), id: uuid, kind: vote, active: z.boolean() }).strict(),
  z
    .object({
      action: z.literal('report'),
      targetType: target,
      targetId: uuid,
      reason: z.enum(['spam', 'abuse', 'privacy', 'other']),
      details: z.string().trim().max(600),
    })
    .strict(),
  z.object({ action: z.literal('remove'), targetType: target, id: uuid }).strict(),
]);
const list = z
  .object({
    query: z.string().trim().max(160).optional(),
    subjectId: slug.optional(),
    courseId: slug.optional(),
    tag: text(30).optional(),
    order: z.enum(['new', 'unanswered', 'quality']).optional(),
    offset: offset.optional(),
  })
  .strict();
const wallet = z.object({
  balance: z.number().int(),
  totalEarned: z.number().int(),
  totalSpent: z.number().int(),
  updatedAt: z.number().int().nullable(),
  nextOffset: offset.nullable(),
  transactions: z
    .array(
      z.object({
        id: uuid,
        amount: z.number().int(),
        type: z.string().max(30),
        description: z.string().max(500),
        createdAt: z.number().int(),
      }),
    )
    .max(20),
});
const categories = z.object({
  subjects: z.array(z.object({ id: slug, name })),
  courses: z.array(course),
});
const detail = card.extend({
  body: text(12_000),
  attachments: z.array(imageAttachment).max(qaImageCount),
  notes: z.array(note).max(20),
  items: z.array(answer).max(12),
  nextOffset: offset.nullable(),
});
export const qaProcedures = {
  qaCategories: { input: z.undefined(), output: categories },
  qaList: {
    input: list,
    output: z.object({
      items: z.array(card).max(20),
      total: z.number().int().nonnegative(),
      nextOffset: offset.nullable(),
    }),
  },
  qaRead: { input: z.object({ id: uuid, offset: offset.optional() }).strict(), output: detail },
  qaWrite: { input: command, output: z.object({ id: uuid.optional() }) },
  qaWallet: { input: offset.optional(), output: wallet },
};

export type QaCategories = z.infer<typeof categories>;
export type QaDetail = z.infer<typeof detail>;
export type QaAnswer = z.infer<typeof answer>;
export type QaNote = z.infer<typeof note>;
export type QaImageAttachment = z.infer<typeof imageAttachment>;
export type QaFilters = z.infer<typeof list>;
export type QaWrite = z.infer<typeof command>;
export type QaTarget = z.infer<typeof target>;

declare module '../../app/module' {
  interface NavTargets {
    qa: { questionId?: string };
  }
}
