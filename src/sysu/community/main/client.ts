import { writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { extname } from 'node:path';
import { z } from 'zod';
import { hostPorts } from '../../../core/ports';
import type { Handlers } from '../../../core/protocol/contract';
import { qaProcedures, type QaWrite } from '../qa-contract';
import { getMailState } from '../../../modules/mail';
import {
  existingNotifications,
  saveNotificationRefresh,
  systemNotifyItem,
  upsertNotification,
  type NoticeSource,
} from '../../../modules/notifications';
import { careStateSchema, type CareAction } from '../../../modules/companion/care-contract';
import {
  challengeSchema,
  communityDefaultServer,
  communityEmailSchema,
  communityFileLimit,
  communityIdentitySchema,
  communityPageSchema,
  communityPostSchema,
  type communityContract,
  type CommunityState,
} from '../contract';

export const communitySecret = 'sysu-community';
const settingKey = 'sysu-community-server';
const sessionSchema = z.object({ origin: z.string(), token: z.string().regex(/^[a-f0-9]{64}$/) });
type Session = z.infer<typeof sessionSchema>;

function normalizeOrigin(input: string) {
  if (!input) return '';
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new Error('请填写完整的社区 HTTPS 地址');
  }
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (
    (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) ||
    url.username ||
    url.password ||
    url.hash ||
    url.search ||
    url.pathname !== '/'
  )
    throw new Error('社区地址只填写 HTTPS 域名和端口，本机测试可用 http://127.0.0.1:8787');
  return url.origin;
}

function server() {
  const row = hostPorts()
    .database()
    .prepare('SELECT value FROM workspace_settings WHERE key=?')
    .get(settingKey) as { value: string } | undefined;
  return normalizeOrigin(row?.value ?? communityDefaultServer);
}

function session(): Session | null {
  const value = hostPorts().secrets.read(communitySecret);
  return value ? sessionSchema.parse(JSON.parse(value)) : null;
}

function localStudentEmail(): string | null {
  const result = communityEmailSchema.safeParse(getMailState().account?.address);
  return result.success ? result.data : null;
}

function requireStudentEmail(): string {
  const email = localStudentEmail();
  if (!email) throw new Error('请在 Dela 的「邮箱」连接你自己的中大学生邮箱，再验证逸友区身份');
  return email;
}

function qaNoticeAccount() {
  const credential = session();
  const email = localStudentEmail();
  if (!credential || !email || credential.origin !== server()) return null;
  return createHash('sha256')
    .update(credential.origin + '\n' + email)
    .digest('hex');
}

function requireSession() {
  const current = session();
  if (!current || current.origin !== server()) throw new Error('请先验证中大学生邮箱并登录逸友区');
  return current;
}

async function fetchCommunity(origin: string, path: string, init: RequestInit = {}) {
  if (!origin) throw new Error('请先在逸友区的「连接与身份」设置服务器地址');
  try {
    return await hostPorts().network.fetch(origin + path, { ...init, redirect: 'error' });
  } catch {
    throw new Error('无法连接逸友区，请检查网络和社区地址后重试');
  }
}

async function readBody(response: Response, limit: number): Promise<Buffer> {
  if (!response.body) return Buffer.alloc(0);
  if (Number(response.headers.get('content-length') ?? 0) > limit) {
    await response.body.cancel();
    throw new Error('社区返回的内容超过允许大小');
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, total);
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel();
        throw new Error('社区返回的内容超过允许大小');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

async function request(
  path: string,
  {
    origin = server(),
    method = 'GET',
    body,
    credential,
  }: { origin?: string; method?: string; body?: unknown; credential?: Session } = {},
) {
  const response = await fetchCommunity(origin, path, {
    method,
    signal: AbortSignal.timeout(body === undefined ? 15000 : 60000),
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(credential ? { Authorization: `Bearer ${credential.token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 401 && credential && session()?.token === credential.token)
    hostPorts().secrets.remove(communitySecret);
  const bytes = await readBody(response, 2 * 1024 * 1024);
  if (response.status === 413) throw new Error('社区服务器拒绝了附件大小，请减少附件后重试');
  let content: unknown;
  try {
    content = JSON.parse(bytes.toString('utf8'));
  } catch {
    throw new Error(response.ok ? '社区响应格式无效' : `社区请求失败（HTTP ${response.status}）`);
  }
  if (!response.ok) {
    const parsed = z.object({ error: z.string().max(300) }).safeParse(content);
    throw new Error(parsed.success ? parsed.data.error : `社区请求失败（HTTP ${response.status}）`);
  }
  return content;
}

const notices = z.object({
  email: communityEmailSchema,
  items: z
    .array(
      z.object({
        id: z.uuid(),
        questionId: z.uuid(),
        title: z.string().max(160),
        kind: z.enum(['answer', 'reply']),
        createdAt: z.iso.datetime(),
      }),
    )
    .max(100),
});

export const qaNoticeSource: NoticeSource = {
  id: 'sysu-qa',
  account: qaNoticeAccount,
  link: ({ questionId }) => {
    const parsed = z.uuid().safeParse(questionId);
    return parsed.success ? { target: { page: 'qa', questionId: parsed.data } } : null;
  },
  async refresh(account) {
    const credential = session();
    if (!credential || qaNoticeAccount() !== account) return;
    let data: z.infer<typeof notices>;
    try {
      data = notices.parse(
        await request('/v1/qa/notifications', {
          origin: credential.origin,
          credential,
        }),
      );
    } catch (error) {
      if (error instanceof Error && error.message === '答疑接口不存在') return;
      throw error;
    }
    if (
      qaNoticeAccount() !== account ||
      session()?.token !== credential.token ||
      data.email !== localStudentEmail()
    )
      return;
    const existing = existingNotifications('sysu-qa', account);
    for (const item of data.items) {
      const id = `sysu-qa:${account}:${item.id}`;
      const title = item.kind === 'answer' ? '你的问题有新回答' : '你收到了答疑回复';
      const href = { questionId: item.questionId };
      upsertNotification('sysu-qa', account, id, title, item.title, item.createdAt, href, 'reply');
      if (!existing.has(id)) systemNotifyItem({ id, source: 'sysu-qa', title, href });
    }
    saveNotificationRefresh('sysu-qa', account, null);
  },
};

async function state(): Promise<CommunityState> {
  const serverUrl = server();
  const localMailAddress = localStudentEmail();
  try {
    const saved = session();
    const identity =
      saved && saved.origin === serverUrl
        ? communityIdentitySchema.parse(
            await request('/v1/me', { origin: saved.origin, credential: saved }),
          )
        : null;
    return {
      serverUrl,
      localMailAddress,
      identity,
      hasLocalSession: !!saved,
      connectionError: null,
    };
  } catch (error) {
    const hasLocalSession = (() => {
      try {
        return !!session();
      } catch {
        return true;
      }
    })();
    return {
      serverUrl,
      localMailAddress,
      identity: null,
      hasLocalSession,
      connectionError: error instanceof Error ? error.message : '社区连接失败',
    };
  }
}

function forget() {
  hostPorts().secrets.remove(communitySecret);
  return state();
}

async function verifyPublishingSession() {
  const email = requireStudentEmail();
  const credential = requireSession();
  const identity = communityIdentitySchema.parse(
    await request('/v1/me', { origin: credential.origin, credential }),
  );
  if (
    identity.email !== email ||
    localStudentEmail() !== email ||
    session()?.token !== credential.token ||
    server() !== credential.origin
  )
    throw new Error('本机邮箱与当前社区身份不一致，请重新验证');
  return credential;
}

export async function companionContribution() {
  const credential = session();
  if (!credential || credential.origin !== server()) return null;
  const wallet = qaProcedures.qaWallet.output.parse(
    await request('/v1/qa/wallet', {
      origin: credential.origin,
      credential,
    }),
  );
  return session()?.token === credential.token && server() === credential.origin
    ? wallet.balance
    : null;
}

export function companionContributionScope() {
  try {
    const credential = session();
    if (credential && credential.origin === server())
      return createHash('sha256').update(credential.token).digest('hex').slice(0, 24);
  } catch {
    return undefined;
  }
}

export async function companionCare() {
  const credential = session();
  if (!credential || credential.origin !== server()) return null;
  const data = await request('/v1/qa/pet', { origin: credential.origin, credential });
  if (session()?.token !== credential.token || server() !== credential.origin) return null;
  return careStateSchema.parse(data);
}

export async function companionCareAction(input: CareAction) {
  const credential = await verifyPublishingSession();
  const data = await request('/v1/qa/pet/actions', {
    origin: credential.origin,
    credential,
    method: 'POST',
    body: input,
  });
  if (session()?.token !== credential.token || server() !== credential.origin)
    throw new Error('逸友区账号已切换，请重新打开养成面板');
  return careStateSchema.parse(data);
}

function qaWriteRequest(command: QaWrite): { path: string; method: string; body?: unknown } {
  switch (command.action) {
    case 'publish':
      return {
        path: '/questions',
        method: 'POST',
        body: {
          title: command.title,
          body: command.body,
          courseId: command.courseId,
          tags: command.tags,
          requestId: command.requestId,
          attachments: command.attachments.map(({ name, bytes }) => ({
            name,
            data: Buffer.from(bytes).toString('base64'),
          })),
        },
      };
    case 'editQuestion':
      return {
        path: '/questions/' + command.id,
        method: 'PATCH',
        body: {
          title: command.title,
          body: command.body,
          courseId: command.courseId,
          tags: command.tags,
        },
      };
    case 'answer':
      return {
        path: '/questions/' + command.id + '/answers',
        method: 'POST',
        body: {
          requestId: command.requestId,
          body: command.body,
          attachments: command.attachments?.length
            ? command.attachments.map(({ name, bytes }) => ({
                name,
                data: Buffer.from(bytes).toString('base64'),
              }))
            : undefined,
        },
      };
    case 'editAnswer':
      return { path: '/answers/' + command.id, method: 'PATCH', body: { body: command.body } };
    case 'note':
      return {
        path: '/questions/' + command.id + '/notes',
        method: 'POST',
        body: {
          requestId: command.requestId,
          answerId: command.answerId,
          replyToId: command.replyToId,
          body: command.body,
        },
      };
    case 'accept':
      return {
        path: '/questions/' + command.id + '/accept',
        method: 'PUT',
        body: { answerId: command.answerId },
      };
    case 'vote':
      return {
        path: '/answers/' + command.id + '/vote',
        method: 'PUT',
        body: { active: command.active, kind: command.kind },
      };
    case 'report':
      return {
        path: '/reports',
        method: 'POST',
        body: {
          targetType: command.targetType,
          targetId: command.targetId,
          reason: command.reason,
          details: command.details,
        },
      };
    case 'remove':
      return { path: '/' + command.targetType + 's/' + command.id, method: 'DELETE' };
  }
}

export const community: Handlers<typeof communityContract> = {
  async qaCategories() {
    return qaProcedures.qaCategories.output.parse(await request('/v1/qa/categories'));
  },
  async qaList(filter) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filter)) {
      if (value !== undefined && value !== '') params.set(key, String(value));
    }
    return qaProcedures.qaList.output.parse(await request('/v1/qa/questions?' + params));
  },
  async qaRead({ id, offset }) {
    const origin = server();
    const current = session();
    const credential = current?.origin === origin ? current : undefined;
    const path = `/v1/qa/questions/${id}?offset=${offset ?? 0}`;
    try {
      return qaProcedures.qaRead.output.parse(await request(path, { origin, credential }));
    } catch (error) {
      if (!credential || session()) throw error;
      return qaProcedures.qaRead.output.parse(await request(path, { origin }));
    }
  },
  async qaWallet(offset) {
    const credential = requireSession();
    return qaProcedures.qaWallet.output.parse(
      await request('/v1/qa/wallet?offset=' + (offset ?? 0), {
        origin: credential.origin,
        credential,
      }),
    );
  },
  async qaWrite(command) {
    const credential =
      command.action === 'remove' ? requireSession() : await verifyPublishingSession();
    const { path, method, body } = qaWriteRequest(command);
    return qaProcedures.qaWrite.output.parse(
      await request('/v1/qa' + path, { origin: credential.origin, credential, method, body }),
    );
  },
  state,
  async configure(input) {
    const origin = normalizeOrigin(input);
    const saved = session();
    if (saved && saved.origin !== origin) throw new Error('更换服务器前，请先退出当前逸友区账号');
    if (origin)
      z.object({ name: z.literal('逸友区'), version: z.literal(1) }).parse(
        await request('/health', { origin }),
      );
    hostPorts()
      .database()
      .prepare('INSERT OR REPLACE INTO workspace_settings(key, value) VALUES (?, ?)')
      .run(settingKey, origin);
    return state();
  },
  async list({ query, course, kind, offset }) {
    const params = new URLSearchParams({ query, course, offset: String(offset) });
    if (kind) params.set('kind', kind);
    return communityPageSchema.parse(await request(`/v1/posts?${params}`));
  },
  async read(id) {
    return communityPostSchema.parse(await request(`/v1/posts/${id}`));
  },
  async requestCode() {
    return challengeSchema.parse(
      await request('/v1/auth/code', {
        method: 'POST',
        body: { email: requireStudentEmail() },
      }),
    );
  },
  async verify(input) {
    const email = requireStudentEmail();
    const origin = server();
    const result = z
      .object({ token: sessionSchema.shape.token, identity: communityIdentitySchema })
      .parse(await request('/v1/auth/verify', { origin, method: 'POST', body: input }));
    if (result.identity.email !== email || server() !== origin || localStudentEmail() !== email)
      throw new Error('邮箱或社区地址已改变，请重新获取验证码');
    hostPorts().secrets.write(communitySecret, JSON.stringify({ origin, token: result.token }));
    return {
      serverUrl: origin,
      localMailAddress: email,
      identity: result.identity,
      hasLocalSession: true,
      connectionError: null,
    };
  },
  async logout() {
    const credential = requireSession();
    await request('/v1/auth/logout', { origin: credential.origin, method: 'POST', credential });
    return forget();
  },
  forget,
  async deleteAccount() {
    const credential = requireSession();
    await request('/v1/me', { origin: credential.origin, method: 'DELETE', credential });
    return forget();
  },
  async publish({ attachments, ...input }) {
    const credential = await verifyPublishingSession();
    return communityPostSchema.parse(
      await request('/v1/posts', {
        origin: credential.origin,
        credential,
        method: 'POST',
        body: {
          requestId: input.requestId,
          title: input.title,
          body: input.body,
          kind: input.kind,
          course: input.course,
          tags: input.tags,
          attachments: attachments.map(({ name, bytes }) => ({
            name,
            data: Buffer.from(bytes).toString('base64'),
          })),
        },
      }),
    );
  },
  async remove(id) {
    const credential = requireSession();
    await request(`/v1/posts/${id}`, { origin: credential.origin, method: 'DELETE', credential });
    return undefined;
  },
  async download(file) {
    const name = file.name.replace(/[<>:"/\\|?*]/g, '_');
    const { desktop, workspaceClient } = hostPorts();
    const path = await desktop.pickSavePath(workspaceClient(), {
      title: '保存逸友区资料',
      defaultPath: name,
      extension: extname(name).slice(1) || 'bin',
    });
    if (!path) return false;
    const response = await fetchCommunity(server(), `/v1/attachments/${file.id}`, {
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error('资料已删除或下载失败');
    }
    const bytes = await readBody(response, communityFileLimit);
    if (bytes.length !== file.size)
      throw new Error('附件大小与帖子中的记录不一致，请刷新帖子后重试');
    await writeFile(path, bytes);
    return true;
  },
};
