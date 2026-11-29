import { randomUUID } from 'node:crypto';
import { emit, hostPorts } from '../../../core/ports';
import { loadLlmConfig } from '../../../core/agent/llm-config';
import {
  memoryAccess,
  memoryContract,
  memoryDraft,
  type MemoryAccess,
  type MemoryDomain,
  type MemoryDraft,
  type MemoryHistory,
  type MemoryRecord,
  type MemoryStatus,
} from '../contract';

type Source = { agent: string; conversation?: string; task?: string };
type Row = Omit<MemoryRecord, 'userConfirmed' | 'topic'> & {
  userConfirmed: 0 | 1;
  topic: string | null;
};
const projection = `id,domain,type,content,status,importance,confidence,user_confirmed AS userConfirmed,
  created_at AS createdAt,updated_at AS updatedAt,expires_at AS expiresAt,source_agent AS sourceAgent,
  source_conversation AS sourceConversation,source_task AS sourceTask,revision,topic,supersedes`;
const db = () => hostPorts().database();
const now = () => new Date().toISOString();
const changed = () => emit(memoryContract, 'changed', undefined);

function view({ userConfirmed, topic, ...row }: Row): MemoryRecord {
  return { ...row, userConfirmed: Boolean(userConfirmed), ...(topic ? { topic } : {}) };
}

function lookup(id: string): MemoryRecord {
  const row = db().prepare(`SELECT ${projection} FROM memory_records WHERE id=?`).get(id) as
    Row | undefined;
  if (!row) throw new Error('这条记忆已移除');
  return view(row);
}

const sensitive =
  /-----BEGIN [^-]*PRIVATE KEY-----|\b(?:sk-[\w-]{12,}|AKIA[A-Z0-9]{16}|gh[pousr]_[\w]{12,}|Bearer\s+[A-Za-z0-9_.-]{8,})\b|(?:密码|授权码|验证码|api[ _-]?key|access[ _-]?token)\s*(?:是|[:=：])\s*\S+/iu;

export function assertNoCredentials(text: string): void {
  if (
    sensitive.test(text) ||
    loadLlmConfig().providers.some(({ apiKey }) => apiKey.length >= 8 && text.includes(apiKey))
  )
    throw new Error('请先移除密钥、密码或验证码');
}

function checkedMemory(input: MemoryDraft): MemoryDraft {
  const draft = memoryDraft.parse(input);
  assertNoCredentials(draft.content);
  if (draft.topic) assertNoCredentials(draft.topic);
  return draft;
}

const selectRecords = (suffix: string) =>
  db().prepare(`SELECT ${projection} FROM memory_records ${suffix}`);

export function listMemories(input: {
  domain?: MemoryDomain;
  status?: MemoryStatus;
  query?: string;
  offset: number;
}) {
  const { query = '', domain = null, status = null, offset } = input;
  const rows = selectRecords(`WHERE (? IS NULL OR domain=?) AND (? IS NULL OR status=?)
    AND (instr(lower(content),lower(?)) > 0 OR instr(lower(coalesce(topic,'')),lower(?)) > 0)
    ORDER BY updated_at DESC, id LIMIT 41 OFFSET ?`).all(
    domain,
    domain,
    status,
    status,
    query,
    query,
    offset,
  ) as Row[];
  return { records: rows.slice(0, 40).map(view), more: rows.length > 40 };
}

function insert(draft: MemoryDraft, source?: Source, supersedes?: string): MemoryRecord {
  const id = randomUUID();
  const time = now();
  db()
    .prepare(
      `INSERT INTO memory_records (id,domain,type,content,status,importance,confidence,
    user_confirmed,created_at,updated_at,expires_at,source_agent,source_conversation,
    source_task,revision,topic,supersedes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?)`,
    )
    .run(
      id,
      draft.domain,
      draft.type,
      draft.content,
      source ? 'pending' : 'confirmed',
      draft.type === 'profile' ? 0.8 : 0.6,
      source ? 0.75 : 1,
      source ? 0 : 1,
      time,
      time,
      draft.expiresAt ?? null,
      source?.agent ?? null,
      source?.conversation ?? null,
      source?.task ?? null,
      draft.topic ?? null,
      supersedes ?? null,
    );
  return lookup(id);
}

function recordVersion(record: MemoryRecord): void {
  db()
    .prepare('INSERT INTO memory_versions VALUES (?,?,?,?,?,?,?)')
    .run(
      record.id,
      record.revision,
      record.content,
      record.domain,
      record.type,
      record.status,
      record.updatedAt,
    );
}

export function saveMemory(input: MemoryDraft & { id?: string; revision?: number }): MemoryRecord {
  const { id, revision } = input;
  const draft = checkedMemory(input);
  const result = db().transaction(() => {
    if (!id) return insert(draft);
    const current = lookup(id);
    if (current.revision !== revision) throw new Error('这条记忆已更新，请重新打开后再编辑');
    recordVersion(current);
    db()
      .prepare(
        `UPDATE memory_records SET domain=?,type=?,content=?,topic=?,expires_at=?,
      updated_at=?,revision=revision+1 WHERE id=?`,
      )
      .run(
        draft.domain,
        draft.type,
        draft.content,
        draft.topic ?? null,
        draft.expiresAt ?? null,
        now(),
        id,
      );
    return lookup(id);
  })();
  changed();
  return result;
}

function setStatus(current: MemoryRecord, status: MemoryStatus) {
  recordVersion(current);
  db()
    .prepare(
      `UPDATE memory_records SET status=?,user_confirmed=?,updated_at=?,revision=revision+1 WHERE id=?`,
    )
    .run(
      status,
      Number(status === 'confirmed' || (status === 'archived' && current.userConfirmed)),
      now(),
      current.id,
    );
}

export function reviewMemory({
  id,
  revision,
  action,
}: {
  id: string;
  revision: number;
  action: 'confirm' | 'reject' | 'archive';
}) {
  const result = db().transaction(() => {
    const current = lookup(id);
    if (current.revision !== revision) throw new Error('这条记忆已更新，请刷新后重试');
    if (action === 'confirm' && current.supersedes) {
      const prior = lookup(current.supersedes);
      if (prior.status === 'confirmed') setStatus(prior, 'archived');
    }
    const statuses = { confirm: 'confirmed', reject: 'rejected', archive: 'archived' } as const;
    setStatus(current, statuses[action]);
    return lookup(id);
  })();
  changed();
  return result;
}

export function proposeMemory(
  input: MemoryDraft,
  source: Source,
  editableDomain: MemoryDomain,
): MemoryRecord | null {
  const draft = checkedMemory(input);
  if (draft.domain !== editableDomain || !getMemoryAccess(source.agent).automatic)
    throw new Error('记忆提取未启用或不允许写入此领域');
  const result = db().transaction(() => {
    const duplicate = db()
      .prepare(
        `SELECT 1 FROM memory_records
      WHERE domain=? AND type=? AND status IN ('confirmed','pending','rejected') AND content=?
      AND (expires_at IS NULL OR expires_at>?)`,
      )
      .get(draft.domain, draft.type, draft.content, now());
    if (duplicate) return null;
    const prior = draft.topic
      ? (db()
          .prepare(
            `SELECT id FROM memory_records WHERE domain=? AND type=? AND topic=?
          AND status='confirmed' ORDER BY updated_at DESC LIMIT 1`,
          )
          .get(draft.domain, draft.type, draft.topic) as { id: string } | undefined)
      : undefined;
    return insert(draft, source, prior?.id);
  })();
  if (result) changed();
  return result;
}

export function removeMemory(id: string): void {
  db().prepare('DELETE FROM memory_records WHERE id=?').run(id);
  changed();
}

export function memoryDetails(id: string) {
  return {
    history: db()
      .prepare(
        `SELECT content,domain,type,status,revision,updated_at AS updatedAt
      FROM memory_versions WHERE memory_id=? ORDER BY revision DESC LIMIT 100`,
      )
      .all(id) as MemoryHistory[],
    uses: db()
      .prepare(
        `SELECT agent,conversation,time FROM memory_uses WHERE memory_id=?
      ORDER BY time DESC LIMIT 100`,
      )
      .all(id) as { agent: string; conversation: string | null; time: string }[],
  };
}

export function getMemoryAccess(agent: string): MemoryAccess {
  const row = db()
    .prepare('SELECT automatic,domains FROM memory_access WHERE agent=?')
    .get(agent) as { automatic: number; domains: string } | undefined;
  if (!row) {
    if (agent === 'campus-assistant') return { automatic: false, domains: ['campus'] };
    return { automatic: false, domains: agent === 'learning-planner' ? ['learning'] : [] };
  }
  return memoryAccess.parse({
    automatic: Boolean(row.automatic),
    domains: JSON.parse(row.domains),
  });
}

export function profileFacts(agent: string, domain: MemoryDomain, topics: readonly string[]) {
  if (!getMemoryAccess(agent).domains.includes(domain)) return {};
  const rows = db()
    .prepare(
      `SELECT topic,content FROM memory_records WHERE domain=? AND type='profile'
      AND status='confirmed' AND user_confirmed=1 AND (expires_at IS NULL OR expires_at>?)
      AND topic IN (SELECT value FROM json_each(?)) ORDER BY updated_at ASC`,
    )
    .all(domain, now(), JSON.stringify(topics)) as { topic: string; content: string }[];
  return Object.fromEntries(rows.map(({ topic, content }) => [topic, content]));
}

export function setMemoryAccess({
  agent,
  access,
}: {
  agent: string;
  access: MemoryAccess;
}): MemoryAccess {
  const value = { ...access, domains: [...new Set(access.domains)] };
  db()
    .prepare(
      `INSERT INTO memory_access VALUES(?,?,?) ON CONFLICT(agent)
    DO UPDATE SET automatic=excluded.automatic,domains=excluded.domains`,
    )
    .run(agent, Number(value.automatic), JSON.stringify(value.domains));
  changed();
  return value;
}

function queryTerms(text: string): string[] {
  const normalized = text.toLowerCase();
  const words: string[] = Array.from(normalized.match(/[a-z0-9]{2,}/g) ?? []);
  for (const segment of normalized.match(/\p{Script=Han}{2,}/gu) ?? []) {
    for (let index = 0; index < segment.length - 1; index++)
      words.push(segment.slice(index, index + 2));
  }
  return [...new Set(words)].slice(0, 80);
}

export function retrieveMemories(text: string, source: Source, allowed: readonly MemoryDomain[]) {
  const domains = getMemoryAccess(source.agent).domains.filter((domain) =>
    allowed.includes(domain),
  );
  const terms = queryTerms(text);
  if (!domains.length || !terms.length) return [];
  const rows =
    selectRecords(`WHERE status='confirmed' AND user_confirmed=1 AND (expires_at IS NULL OR expires_at>?)
    AND domain IN (SELECT value FROM json_each(?)) ORDER BY updated_at DESC LIMIT 500`).all(
      now(),
      JSON.stringify(domains),
    ) as Row[];
  const matches = rows
    .map(view)
    .map((record) => {
      const body = (record.content + ' ' + (record.topic ?? '')).toLowerCase();
      const count = terms.filter((term) => body.includes(term)).length;
      return { record, score: count ? count + record.importance : 0 };
    })
    .filter(({ score }) => score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, 6)
    .map(({ record }) => ({
      id: record.id,
      domain: record.domain,
      type: record.type,
      content: record.content.slice(0, 500),
      updatedAt: record.updatedAt,
      sourceConversation: record.sourceConversation,
    }));
  db().transaction(() => {
    const recordUse = db().prepare('INSERT INTO memory_uses VALUES(?,?,?,?)');
    for (const match of matches)
      recordUse.run(match.id, source.agent, source.conversation ?? null, now());
  })();
  return matches;
}

export function memoryExport() {
  return {
    format: 1,
    exportedAt: now(),
    records: (selectRecords('ORDER BY created_at').all() as Row[]).map(view),
    versions: db().prepare('SELECT * FROM memory_versions ORDER BY memory_id,revision').all(),
    uses: db().prepare('SELECT * FROM memory_uses ORDER BY time').all(),
    permissions: db().prepare('SELECT * FROM memory_access ORDER BY agent').all(),
  };
}
