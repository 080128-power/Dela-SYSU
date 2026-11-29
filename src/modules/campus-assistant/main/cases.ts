import { createHash } from 'node:crypto';
import { lstatSync } from 'node:fs';
import { join } from 'node:path';
import { hostPorts } from '../../../core/ports';
import {
  createWorkspaceEntry,
  importWorkspaceFiles,
  readWorkspaceEntry,
  saveWorkspaceNote,
} from '../../workspace';
import { getTodoState, saveTodo } from '../../todo';
import { todoInRange, todoTimeRange, todoTimeSchema, type TodoItem } from '../../todo/contract';
import { assertNoCredentials, getMemoryAccess } from '../../memory';
import { learningSchedule } from '../../learning-planner';
import {
  campusAgent,
  campusProject,
  statuses,
  type CampusCase,
  type CaseDraft,
  type CaseUpdate,
  type MaterialName,
} from '../contract';
import {
  beijingDay,
  db,
  deadlineInstant,
  getProfile,
  getSource,
  isoNow,
  sourcePath,
} from './sources';

type DraftVersions = Partial<Record<MaterialName, string>>;
export interface StoredProposal {
  id: string;
  sessionId: string;
  institution: string;
  plan?: CaseDraft;
  update?: CaseUpdate;
  sourceIds: string[];
  caseRevision?: number;
  versions: DraftVersions;
  tasks: Record<string, string>;
  exam: Interval[];
}
type Interval = { start: string; end: string; label: string };
const rows = () =>
  db().prepare('SELECT data FROM campus_assistant_cases').all() as { data: string }[];
export const isOpen = (value: CampusCase) =>
  value.status !== 'completed' && value.status !== 'cancelled';
export const listCases = () =>
  rows()
    .map(({ data }) => JSON.parse(data) as CampusCase)
    .sort((a, b) => b.updated.localeCompare(a.updated));

export function getCase(id: string) {
  const row = db().prepare('SELECT data FROM campus_assistant_cases WHERE id=?').get(id) as
    { data: string } | undefined;
  if (!row) throw new Error('找不到这项校园事务');
  return JSON.parse(row.data) as CampusCase;
}

function writeCase(value: CampusCase) {
  db()
    .prepare('INSERT OR REPLACE INTO campus_assistant_cases VALUES(?,?)')
    .run(value.id, JSON.stringify(value));
  return value;
}

export function auditCase(sessionId: string, tool: string, permission: string, status: string) {
  db()
    .prepare('INSERT INTO campus_assistant_audit VALUES(?,?,?,?,?)')
    .run(sessionId, tool, permission, status, isoNow());
}

export function rememberProposal(value: StoredProposal) {
  db()
    .prepare('INSERT INTO campus_assistant_proposals VALUES(?,?,NULL,?)')
    .run(value.id, JSON.stringify(value), isoNow());
}

function updateHistory(current: CampusCase, status: CampusCase['status'], note: string) {
  const time = isoNow();
  return {
    ...current,
    status,
    updated: time,
    revision: current.revision + 1,
    history: [...current.history, { status, note, time }],
  };
}

function checkRevision(current: CampusCase, revision: number) {
  if (current.revision !== revision) throw new Error('事务已更新，请重新打开并核对修改');
}

export function updateCase(input: CaseUpdate & { revision: number }) {
  const current = getCase(input.caseId);
  checkRevision(current, input.revision);
  assertNoCredentials(input.note);
  return writeCase(updateHistory(current, input.status, input.note));
}

export function checkMaterial(input: {
  id: string;
  item: string;
  checked: boolean;
  revision: number;
}) {
  const current = getCase(input.id);
  checkRevision(current, input.revision);
  if (!current.materials.includes(input.item)) throw new Error('材料已更新，请刷新清单');
  return writeCase({
    ...current,
    checked: [
      ...new Set(
        input.checked
          ? [...current.checked, input.item]
          : current.checked.filter((item) => item !== input.item),
      ),
    ],
    updated: isoNow(),
    revision: current.revision + 1,
  });
}

function ensureFolder(parentId: string, path: string, name: string) {
  const dir = join(path, name);
  const existing = lstatSync(dir, { throwIfNoEntry: false });
  if (!existing) createWorkspaceEntry({ parentId, name, kind: 'folder' });
  else if (!existing.isDirectory()) throw new Error('事务工作区存在同名内容，请在项目中检查');
  return dir;
}

function workspace(id: string, title: string) {
  const existing = hostPorts()
    .projects.local()
    .find(({ name }) => name === campusProject);
  const project =
    existing ?? createWorkspaceEntry({ parentId: null, name: campusProject, kind: 'project' });
  if (!project.path || !lstatSync(project.path, { throwIfNoEntry: false })?.isDirectory())
    throw new Error('校园事务项目目录不可用');
  const cases = ensureFolder(project.id, project.path, '申请办理');
  const name =
    title
      .replace(/[<>:"/\\|?*\p{Cc}]/gu, '＿')
      .replace(/[. ]+$/, '')
      .slice(0, 42) || '事务';
  const folder = ensureFolder(cases, cases, name + ' ' + id.slice(0, 8));
  ensureFolder(folder, folder, '相关文件');
  return { projectId: project.id, folder };
}

function localFile(folder: string, name: MaterialName) {
  if (!lstatSync(folder, { throwIfNoEntry: false })?.isDirectory())
    throw new Error('事务目录已移动，请确认工作区位置');
  const path = join(folder, name);
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) return null;
  if (!stat.isFile()) throw new Error('事务文件不可编辑');
  return path;
}

export async function readCaseFile(value: CampusCase, name: MaterialName) {
  const file = localFile(value.folder, name);
  if (!file) return { text: '', revision: 'missing' };
  const document = await readWorkspaceEntry(file);
  if (document.format !== 'markdown' || document.readOnly || !document.revision)
    throw new Error('该规划文件不可读取或超过编辑上限');
  return { text: document.text ?? '', revision: document.revision };
}

export function taskVersion({ title, notes, time, status }: TodoItem) {
  return createHash('sha256')
    .update(JSON.stringify([title, notes, time, status]))
    .digest('hex');
}

export function realCaseTasks(value: CampusCase) {
  const ids = new Set(value.taskIds);
  return getTodoState().items.filter(
    ({ id, source, projectId }) =>
      ids.has(id) && projectId === value.projectId && source === 'personal',
  );
}

export function calendarBusy(from: string, until: string, excludeId?: string): Interval[] {
  return getTodoState()
    .items.flatMap((item) => {
      if (
        item.id === excludeId ||
        item.status === 'done' ||
        item.time?.kind === 'due' ||
        !item.time ||
        !todoInRange(item.time, from, until)
      )
        return [];
      const [start, end] = todoTimeRange(item.time);
      return [
        {
          start: new Date(start).toISOString(),
          end: new Date(end).toISOString(),
          label: item.calendarEvent ? '课程' : '已有日程',
        },
      ];
    })
    .slice(0, 100);
}

export function examIntervals(text: string): Interval[] {
  if (!/考试|考核|期中|期末|答辩|补考|测验/.test(text)) return [];
  const out: Interval[] = [];
  for (const match of text.matchAll(
    /(20\d{2})\s*[-年/]\s*(\d{1,2})\s*[-月/]\s*(\d{1,2})\s*日?[^\n。]{0,24}?((?:\d{1,2}:\d{2})(?:\s*[-–—至到~]\s*\d{1,2}:\d{2})?)?/g,
  )) {
    const [, year, month, day] = match;
    const tail = text
      .slice((match.index ?? 0) + match[0].length, (match.index ?? 0) + match[0].length + 27)
      .split(/[\n。；;]/)[0]!;
    const times = (match[4] ?? tail).match(/\d{1,2}:\d{2}/g) ?? [];
    const date = `${year}-${month!.padStart(2, '0')}-${day!.padStart(2, '0')}`;
    const instant = (time: string) => Date.parse(`${date}T${time.padStart(5, '0')}:00+08:00`);
    const start = instant(times.length >= 2 ? times[0]! : '00:00');
    const end = times.length >= 2 ? instant(times[1]!) : start + 86400000;
    if (Number.isFinite(start) && end > start)
      out.push({
        start: new Date(start).toISOString(),
        end: new Date(end).toISOString(),
        label: '已授权的考试安排',
      });
  }
  return out;
}

export function confirmedExams(memories: string[]) {
  return getMemoryAccess(campusAgent).domains.includes('learning')
    ? [learningSchedule().exam, ...memories].flatMap(examIntervals)
    : [];
}

export function conflictsFor(plan: CaseDraft, exam: Interval[], includeLatest = true): string[] {
  const dated = plan.tasks.flatMap(({ title, slot, due, existingTaskId }) =>
    slot ? [{ title, ...slot, existingTaskId: due ? undefined : existingTaskId }] : [],
  );
  return dated.flatMap((slot, index) => {
    const times = todoTimeSchema.safeParse({ kind: 'span', start: slot.start, end: slot.end });
    if (!times.success || slot.start <= isoNow())
      return [`「${slot.title}」的时间已过或时段格式不正确。`];
    const ranges = [
      ...exam,
      ...(includeLatest ? calendarBusy(slot.start, slot.end, slot.existingTaskId) : []),
      ...dated.slice(0, index).map((item) => ({ ...item, label: '同一提案的其他时段' })),
    ];
    return ranges
      .filter((busy) => slot.start < busy.end && busy.start < slot.end)
      .slice(0, 4)
      .map(({ label }) => `「${slot.title}」与${label}冲突。`);
  });
}

function baseFiles(value: CampusCase) {
  const bullets = (items: string[]) =>
    items.length ? items.map((item) => '- ' + item).join('\n') : '待核实';
  const sources = value.sourceIds.map(getSource);
  const taskLinks = sources
    .map(({ title, url, kind }) => (url ? `- ${title} <${url}>` : `- ${title}（${kind}）`))
    .join('\n');
  return {
    '事务概览.md': `# ${value.title}\n\n- 学校 ${value.institution || '待确认'}\n- 对象 ${value.applicant || '待核实'}\n- 截止日期 ${value.deadline ?? '待核实'}\n\n## 资料来源\n\n${taskLinks}\n`,
    '申请条件.md': '# 申请条件\n\n' + bullets(value.requirements) + '\n',
    '材料清单.md':
      '# 材料清单\n\n' + value.materials.map((item) => '- [ ] ' + item).join('\n') + '\n',
    '办理流程.md': '# 办理流程\n\n' + bullets(value.steps) + '\n',
    '办理进度.md':
      '# 办理进度\n\n' +
      value.history
        .map((item) => `- ${item.time} ${statuses[item.status]}：${item.note}`)
        .join('\n') +
      '\n',
  };
}

function copySource(value: CampusCase, sourceId: string) {
  const source = getSource(sourceId);
  const origin = sourcePath(source);
  if (!origin) return;
  const dest = ensureFolder(value.folder, value.folder, '相关文件');
  if (!lstatSync(join(dest, source.fileName!), { throwIfNoEntry: false }))
    importWorkspaceFiles(dest, [origin]);
}

export function attachSource({ caseId, sourceId }: { caseId: string; sourceId: string }) {
  const value = getCase(caseId);
  if (value.sourceIds.includes(sourceId)) return value;
  copySource(value, sourceId);
  return writeCase({
    ...value,
    sourceIds: [...value.sourceIds, sourceId],
    updated: isoNow(),
    revision: value.revision + 1,
  });
}

function getProposal(id: string) {
  const row = db()
    .prepare('SELECT data,applied_case FROM campus_assistant_proposals WHERE id=?')
    .get(id) as { data: string; applied_case: string | null } | undefined;
  if (!row) throw new Error('这份提案不存在，请重新生成');
  return { ...row, value: JSON.parse(row.data) as StoredProposal };
}

export async function applyProposal(id: string): Promise<CampusCase> {
  const stored = getProposal(id);
  if (stored.applied_case) return getCase(stored.applied_case);
  const { value } = stored;
  const { plan, update } = value;
  const deadlineAt = plan?.deadline
    ? deadlineInstant(plan.deadline.date, plan.deadline.citation.quote)
    : null;
  const caseId = plan?.caseId ?? update?.caseId;
  const current = caseId ? getCase(caseId) : null;
  if (current) checkRevision(current, value.caseRevision ?? 0);
  if (
    plan?.deadline &&
    (plan.deadline.date < beijingDay() ||
      (deadlineAt && deadlineAt <= isoNow()) ||
      getSource(plan.deadline.citation.sourceId).expired)
  )
    throw new Error('通知或办理期限已过，请核实最新资料后重新生成');
  if (plan && conflictsFor(plan, [...value.exam, ...confirmedExams([])]).length)
    throw new Error('拟安排的时段存在冲突，请重新生成提案');
  if (plan?.tasks.some(({ due }) => due && due < isoNow()))
    throw new Error('提案中的待办时间已过，请重新生成');
  const files: {
    name: MaterialName;
    content: string;
    saved: { text: string; revision: string };
  }[] = [];
  if (current && plan)
    for (const draft of plan.drafts) {
      const saved = await readCaseFile(current, draft.name);
      const content = draft.markdown + '\n';
      if (saved.revision !== value.versions[draft.name] && saved.text !== content)
        throw new Error(`「${draft.name}」已手工修改，请重新生成并核对提案`);
      files.push({ ...draft, content, saved });
    }

  return db().transaction(() => {
    const latest = getProposal(id);
    if (latest.applied_case) return getCase(latest.applied_case);
    if (current) checkRevision(getCase(current.id), current.revision);
    let result: CampusCase;
    if (!plan && current && update) {
      result = updateHistory(current, update.status, update.note);
    } else if (plan) {
      const stamp = isoNow();
      const id = current?.id ?? value.id;
      const directory = current ?? workspace(id, plan.title);
      const priorTasks = current ? realCaseTasks(current) : [];
      for (const [taskId, revision] of Object.entries(value.tasks)) {
        const item = priorTasks.find((task) => task.id === taskId);
        if (!item || taskVersion(item) !== revision) throw new Error('待办被修改，请重新生成提案');
      }
      result = {
        id,
        projectId: directory.projectId,
        folder: directory.folder,
        title: plan.title,
        institution: current?.institution ?? value.institution,
        category: plan.category,
        applicant: plan.applicant,
        requirements: plan.requirements,
        materials: plan.materials,
        steps: plan.steps,
        deadline: plan.deadline?.date ?? current?.deadline ?? null,
        deadlineAt: deadlineAt ?? current?.deadlineAt ?? null,
        status: current?.status ?? 'pending',
        sourceIds: [...new Set([...(current?.sourceIds ?? []), ...value.sourceIds])],
        taskIds: [...(current?.taskIds ?? [])],
        revision: (current?.revision ?? 0) + 1,
        updated: stamp,
        checked: (current?.checked ?? []).filter((item) => plan.materials.includes(item)),
        history: current?.history ?? [{ status: 'pending', note: '已批准事务提案', time: stamp }],
      };
      if (!current) {
        const defaults: Partial<Record<MaterialName, string>> = baseFiles(result);
        for (const draft of plan.drafts) defaults[draft.name] = draft.markdown + '\n';
        for (const [name, text] of Object.entries(defaults))
          if (!localFile(result.folder, name as MaterialName))
            createWorkspaceEntry({ parentId: result.folder, kind: 'file', name, text });
      }
      for (const file of files)
        if (file.saved.text !== file.content) {
          const path = localFile(result.folder, file.name);
          if (path) saveWorkspaceNote(path, file.content, file.saved.revision);
          else
            createWorkspaceEntry({
              parentId: result.folder,
              kind: 'file',
              name: file.name,
              text: file.content,
            });
        }
      for (const sourceId of value.sourceIds) copySource(result, sourceId);
      for (const task of plan.tasks) {
        const add = (title: string, time: TodoItem['time'], existingTaskId?: string) => {
          const existing = priorTasks.find(
            (item) => item.title === title && JSON.stringify(item.time) === JSON.stringify(time),
          );
          if (existing && !existingTaskId) return;
          const next = saveTodo({
            id: existingTaskId,
            projectId: result.projectId,
            title,
            notes: task.description,
            time,
          });
          const known = new Set([...result.taskIds, ...priorTasks.map(({ id }) => id)]);
          const added = next.items.find(
            (item) =>
              item.source === 'personal' &&
              item.projectId === result.projectId &&
              !known.has(item.id),
          );
          if (added) result.taskIds.push(added.id);
        };
        if (!task.slot || task.due)
          add(task.title, task.due ? { kind: 'due', at: task.due } : null, task.existingTaskId);
        if (task.slot)
          add(
            '办理时段 · ' + task.title,
            { kind: 'span', ...task.slot },
            task.due ? undefined : task.existingTaskId,
          );
      }
    } else {
      throw new Error('这份提案缺少可提交的内容');
    }
    writeCase(result);
    db()
      .prepare('UPDATE campus_assistant_proposals SET applied_case=? WHERE id=?')
      .run(result.id, id);
    auditCase(value.sessionId, 'apply_campus_proposal', 'approved', 'ok');
    return result;
  })();
}

export function startCampusReminders() {
  const run = () => {
    if (!getProfile().reminders) return;
    const now = Date.now();
    for (const value of listCases().filter(isOpen)) {
      const due = value.deadline
        ? Date.parse(value.deadlineAt ?? value.deadline + 'T00:00:00+08:00')
        : null;
      const soon = due !== null && due <= now + 86400000;
      if (!soon && Date.parse(value.updated) + 7 * 86400000 > now) continue;
      const key = soon ? 'due:' + value.deadline : 'follow:' + value.updated;
      const last = db()
        .prepare('SELECT key FROM campus_assistant_reminders WHERE case_id=?')
        .get(value.id) as { key: string } | undefined;
      if (last?.key === key) continue;
      hostPorts().notifier.show(
        '校园事务待跟进',
        value.title + (soon ? ' · 截止 ' + value.deadline : ' · 一周未更新'),
      );
      db()
        .prepare('INSERT OR REPLACE INTO campus_assistant_reminders VALUES(?,?)')
        .run(value.id, key);
    }
  };
  const timer = setInterval(run, 60_000);
  return () => clearInterval(timer);
}
