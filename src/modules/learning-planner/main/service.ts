import { lstatSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { emit, hostPorts } from '../../../core/ports';
import { createWorkspaceEntry, readWorkspaceEntry, saveWorkspaceNote } from '../../workspace';
import { plannerCourses } from '../course-source';
import { getTodoState, saveTodo } from '../../todo';
import { assertNoCredentials, profileFacts } from '../../memory';
import { createPlanProposal, taskVersion } from './agent';
import {
  learningAgent,
  learningProject,
  levels,
  plannerContract,
  planningFile,
  planningFiles,
  type LearningProfile,
  type PlanProposal,
  type PlannerState,
  type PlanningFile,
} from '../contract';

type StoredProposal = PlanProposal & {
  revisions: Partial<Record<PlanningFile, string>>;
  taskRevisions?: Record<string, string>;
};
type StateRow = {
  profile: string | null;
  project_id: string | null;
  proposal: string | null;
  follow_up: number;
  next_check: string | null;
  error: string | null;
};
const formatDate = () => new Date().toISOString();
const db = () => hostPorts().database();
let active: AbortController | null = null;
const week = 7 * 86400000;

function data() {
  db().prepare('INSERT OR IGNORE INTO learning_planner_state (id) VALUES (1)').run();
  return db().prepare('SELECT * FROM learning_planner_state WHERE id=1').get() as StateRow;
}

function profileMarkdown(profile: LearningProfile): string {
  return (
    [
      '# 学习档案',
      '',
      '- 学段：' + levels[profile.level],
      '- 学校：' + profile.school,
      '- 专业与年级：' + profile.program,
      '- 近期目标：' + profile.goal,
      '- 每周可用时间：' + profile.hours + ' 小时',
      '- 考核或关键日期：' + (profile.exam || '待补充'),
      '- 学习偏好与薄弱环节：' + (profile.preferences || '待补充'),
    ].join('\n') + '\n'
  );
}

function findFiles(projectId: string | null) {
  const project = projectId && hostPorts().projects.find(projectId);
  const path = project && project.path;
  if (!path || !lstatSync(path, { throwIfNoEntry: false })?.isDirectory()) return [];
  return planningFile.options.flatMap((name) => {
    const id = join(path, name);
    return lstatSync(id, { throwIfNoEntry: false })?.isFile() ? [{ id, name }] : [];
  });
}

function ensureWorkspace(profile: LearningProfile): string {
  const remembered = data().project_id;
  const source = plannerCourses();
  const courses = source.list();
  const registered =
    courses.items.find(({ projectId }) => projectId === remembered) ??
    courses.items.find(({ name }) => name === learningProject);
  const unregistered =
    courses.available.find(({ id }) => id === remembered) ??
    courses.available.find(({ name }) => name === learningProject);
  const id = registered?.projectId ?? source.ensure(learningProject, unregistered?.id);
  db().prepare('UPDATE learning_planner_state SET project_id=? WHERE id=1').run(id);
  const project = hostPorts().projects.find(id);
  if (!project?.path || !lstatSync(project.path, { throwIfNoEntry: false })?.isDirectory())
    throw new Error('学习工作区已移动，请在项目中修复该目录');
  for (const name of planningFile.options) {
    const path = join(project.path, name);
    if (lstatSync(path, { throwIfNoEntry: false })) continue;
    const text =
      name === 'learning_profile.md'
        ? profileMarkdown(profile)
        : '# ' + planningFiles[name] + '\n\n';
    createWorkspaceEntry({ parentId: id, name, kind: 'file', text });
  }
  return id;
}

function proposalFrom(row: StateRow): StoredProposal | null {
  return row.proposal ? (JSON.parse(row.proposal) as StoredProposal) : null;
}

function proposalView(proposal: StoredProposal): PlanProposal {
  const view: PlanProposal & Partial<Pick<StoredProposal, 'revisions' | 'taskRevisions'>> = {
    ...proposal,
  };
  delete view.revisions;
  delete view.taskRevisions;
  return view;
}

function rememberedProfile(): PlannerState['remembered'] {
  const facts = profileFacts(learningAgent, 'learning', ['学段', '学校', '专业与年级']);
  const level = (['undergraduate', 'masters', 'doctorate'] as const).find(
    (item) => levels[item] === facts['学段'],
  );
  return {
    ...(level ? { level } : {}),
    ...(facts['学校'] ? { school: facts['学校'].slice(0, 100) } : {}),
    ...(facts['专业与年级'] ? { program: facts['专业与年级'].slice(0, 150) } : {}),
  };
}

export function plannerState(): PlannerState {
  const row = data();
  const proposal = proposalFrom(row);
  return {
    profile: row.profile ? (JSON.parse(row.profile) as LearningProfile) : null,
    remembered: row.profile ? {} : rememberedProfile(),
    projectId: row.project_id,
    proposal: proposal ? proposalView(proposal) : null,
    files: findFiles(row.project_id),
    followUp: Boolean(row.follow_up),
    nextCheck: row.next_check,
    error: row.error,
    running: active !== null,
  };
}

function publish() {
  const state = plannerState();
  emit(plannerContract, 'changed', state);
  return state;
}

export async function saveLearningProfile(profile: LearningProfile) {
  if (active) throw new Error('请等待当前规划完成后再编辑档案');
  assertNoCredentials(JSON.stringify(profile));
  const previous = plannerState().profile;
  const projectId = ensureWorkspace(profile);
  if (previous) {
    const file = findFiles(projectId).find(({ name }) => name === 'learning_profile.md');
    if (file) {
      const document = await readWorkspaceEntry(file.id);
      if (document.text === profileMarkdown(previous) && document.revision && !document.readOnly)
        saveWorkspaceNote(file.id, profileMarkdown(profile), document.revision);
    }
  }
  db()
    .prepare('UPDATE learning_planner_state SET profile=?,error=NULL WHERE id=1')
    .run(JSON.stringify(profile));
  return publish();
}

function storeProposal(proposal: StoredProposal): void {
  db()
    .prepare('UPDATE learning_planner_state SET proposal=? WHERE id=1')
    .run(JSON.stringify(proposal));
}

function audit(session: string, tool: string, permission: string, status: string) {
  db()
    .prepare('INSERT INTO learning_planner_audit VALUES(?,?,?,?,?)')
    .run(session, tool, permission, status, formatDate());
}

export async function runPlanner(request: string) {
  const { profile } = plannerState();
  if (!profile) throw new Error('请先填写学习档案');
  if (active) throw new Error('学习规划正在运行');
  const projectId = ensureWorkspace(profile);
  const abort = new AbortController();
  active = abort;
  try {
    db().prepare('UPDATE learning_planner_state SET error=NULL WHERE id=1').run();
    publish();
    const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(10 * 60_000)]);
    const { draft, sessionId, revisions, taskRevisions } = await createPlanProposal(
      profile,
      projectId,
      findFiles(projectId),
      request,
      signal,
      audit,
    );
    signal.throwIfAborted();
    storeProposal({
      ...draft,
      sessionId,
      revisions,
      taskRevisions: Object.fromEntries(
        Object.entries(taskRevisions).map(([id, info]) => [id, info.revision]),
      ),
      completedTaskTitles: (draft.completedTaskIds ?? []).map((id) => taskRevisions[id]!.title),
      id: randomUUID(),
      receivedAt: formatDate(),
      appliedFiles: [],
      tasksApplied: false,
      rejected: false,
    });
  } catch (error) {
    const message = abort.signal.aborted
      ? '本次规划已取消'
      : error instanceof Error
        ? error.message
        : '规划未完成';
    db().prepare('UPDATE learning_planner_state SET error=? WHERE id=1').run(message.slice(0, 280));
  } finally {
    active = null;
  }
  return publish();
}

export function cancelPlanner() {
  active?.abort();
}

function approvedProposal(id: string) {
  if (active) throw new Error('请等待当前规划完成');
  const row = data();
  const proposal = proposalFrom(row);
  if (!proposal || proposal.id !== id || proposal.rejected || !row.project_id)
    throw new Error('这份提案已失效，请刷新后再操作');
  return { proposal, projectId: row.project_id };
}

export async function applyPlanningFile({ id, name }: { id: string; name: PlanningFile }) {
  const { proposal, projectId } = approvedProposal(id);
  if (proposal.appliedFiles.includes(name)) return publish();
  const revision = proposal.revisions[name];
  const requested = proposal.files.find((file) => file.name === name);
  const target = findFiles(projectId).find((file) => file.name === name);
  if (!requested || !target || !revision) throw new Error('规划文件已移除或发生变化');
  const markdown = requested.markdown + '\n';
  const current = await readWorkspaceEntry(target.id);
  // A successful write followed by an interrupted database update may be retried.
  const latest = approvedProposal(id);
  if (!current.revision || current.readOnly) throw new Error('规划文件无法写入');
  if (current.text !== markdown) saveWorkspaceNote(target.id, markdown, revision);
  latest.proposal.appliedFiles = [...new Set([...latest.proposal.appliedFiles, name])];
  storeProposal(latest.proposal);
  audit(proposal.sessionId, 'apply_planning_file', 'approved', 'ok');
  return publish();
}

const priority = { high: '高', normal: '中', low: '低' };

export function applyPlanningTasks(id: string) {
  const { proposal, projectId } = approvedProposal(id);
  if (proposal.tasksApplied) return publish();
  if (
    proposal.tasks.some(
      ({ due, slot }) =>
        Date.parse(due) <= Date.now() || (slot && Date.parse(slot.start) <= Date.now()),
    )
  )
    throw new Error('提案中的时间已过，请先生成调整建议');
  db().transaction(() => {
    const current = getTodoState().items.filter(
      ({ projectId: project, source }) => project === projectId && source === 'personal',
    );
    for (const [taskId, revision] of Object.entries(proposal.taskRevisions ?? {})) {
      const item = current.find(({ id }) => id === taskId);
      if (!item || taskVersion(item) !== revision)
        throw new Error('待办已发生变化，请重新生成提案');
    }
    for (const task of proposal.tasks) {
      const notes = [
        '课程或方向：' + task.course,
        '目标：' + task.goal,
        '完成标准：' + task.criterion,
        '预计 ' + task.minutes + ' 分钟 · 优先级 ' + priority[task.priority],
      ].join('\n');
      if (
        task.existingTaskId ||
        !current.some(
          (item) =>
            item.title === task.title && item.time?.kind === 'due' && item.time.at === task.due,
        )
      )
        saveTodo({
          id: task.existingTaskId,
          projectId,
          title: task.title,
          notes,
          time: { kind: 'due', at: task.due },
        });
      if (task.slot)
        saveTodo({
          projectId,
          title: '学习时段 · ' + task.title,
          notes,
          time: { kind: 'span', start: task.slot.start, end: task.slot.end },
        });
    }
    for (const taskId of proposal.completedTaskIds ?? []) {
      const item = current.find(({ id }) => id === taskId);
      if (!item || !proposal.taskRevisions?.[taskId])
        throw new Error('待办已发生变化，请重新生成提案');
      saveTodo({ id: taskId, title: item.title, completed: true });
    }
    storeProposal({ ...proposal, tasksApplied: true });
    audit(proposal.sessionId, 'apply_learning_tasks', 'approved', 'ok');
  })();
  return publish();
}

export function dismissProposal(id: string) {
  const { proposal } = approvedProposal(id);
  storeProposal({ ...proposal, rejected: true });
  audit(proposal.sessionId, 'dismiss_plan_proposal', 'approved', 'ok');
  return publish();
}

export function setFollowUp(enabled: boolean) {
  const { profile } = plannerState();
  if (enabled && !profile) throw new Error('请先填写学习档案');
  db()
    .prepare('UPDATE learning_planner_state SET follow_up=?,next_check=? WHERE id=1')
    .run(Number(enabled), enabled ? new Date(Date.now() + week).toISOString() : null);
  return publish();
}

async function followUp() {
  const row = data();
  if (!row.follow_up || !row.profile || active) return;
  const instant = formatDate();
  const now = Date.now();
  for (const item of getTodoState().items) {
    if (item.projectId !== row.project_id || item.status !== 'open' || item.time?.kind !== 'due')
      continue;
    const due = Date.parse(item.time.at);
    if (due > now + 86400000) continue;
    const recorded = db()
      .prepare('SELECT due FROM learning_planner_reminders WHERE todo_id=?')
      .get(item.id) as { due: string } | undefined;
    if (recorded?.due === item.time.at) continue;
    hostPorts().notifier.show(
      '学习规划与备考',
      (due < now ? '待办已逾期：' : '待办即将截止：') + item.title,
    );
    db()
      .prepare('INSERT OR REPLACE INTO learning_planner_reminders VALUES(?,?)')
      .run(item.id, item.time.at);
  }
  if (!row.next_check || row.next_check > instant) return;
  db()
    .prepare('UPDATE learning_planner_state SET next_check=? WHERE id=1')
    .run(new Date(now + week).toISOString());
  const prior = proposalFrom(row);
  if (
    prior &&
    !prior.rejected &&
    (prior.appliedFiles.length < prior.files.length ||
      (!prior.tasksApplied && (prior.tasks.length || prior.completedTaskIds?.length)))
  ) {
    hostPorts().notifier.show('学习规划与备考', '有一份学习计划等待审核');
    publish();
    return;
  }
  const result = await runPlanner(
    '请按最新课表、考试信息和待办完成情况复盘本周，识别逾期和计划偏差，提交下周的调整建议。',
  );
  if (result.proposal && !result.error)
    hostPorts().notifier.show('学习规划与备考', '本周复盘和调整建议已生成');
}

export function startFollowUp() {
  const tick = () => void followUp().catch(() => undefined);
  const timer = setInterval(tick, 60000);
  tick();
  return () => {
    clearInterval(timer);
    cancelPlanner();
  };
}
