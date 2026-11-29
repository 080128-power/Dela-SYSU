import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GraduationCap } from 'lucide-react';
import { defineView, type Navigate } from '../../../app/module';
import { createClient, errorMessage, subscribe } from '../../../core/protocol/contract';
import { Button } from '../../../ui/button';
import { Card } from '../../../ui/card';
import { Badge } from '../../../ui/badge';
import { ErrorText } from '../../../ui/error-text';
import { Textarea } from '../../../ui/textarea';
import { ProfileInterview } from './ProfileInterview';
import {
  levels,
  plannerContract,
  planningFiles,
  type PlanProposal,
  type PlannerState,
} from '../contract';

const planner = createClient(plannerContract, window.dela?.bridge);
const key = ['learning-planner', 'state'] as const;
const date = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });

function Proposal({
  value,
  busy,
  navigate,
  update,
}: {
  value: PlanProposal;
  busy: boolean;
  navigate: Navigate;
  update: (operation: () => Promise<PlannerState>) => void;
}) {
  const priorities = { high: '高', normal: '中', low: '低' };
  const completed = value.completedTaskTitles ?? [];
  return (
    <Card variant="surface" className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">学习计划提案</h2>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate({ page: 'chat', projectId: null, sessionId: value.sessionId })}
        >
          查看执行对话
        </Button>
      </div>
      <p className="whitespace-pre-wrap wrap-anywhere text-sm text-ink-2">{value.reason}</p>
      <ul className="grid gap-2">
        {value.files.map((file) => (
          <li key={file.name} className="min-w-0 rounded-control bg-inset px-3 py-2">
            <details>
              <summary className="cursor-pointer text-sm font-medium">
                {planningFiles[file.name]}
              </summary>
              <p className="my-2 max-h-56 overflow-auto whitespace-pre-wrap wrap-anywhere text-sm text-ink-2">
                {file.markdown}
              </p>
              <Button
                size="sm"
                disabled={busy || value.appliedFiles.includes(file.name)}
                onClick={() => update(() => planner.applyFile({ id: value.id, name: file.name }))}
              >
                {value.appliedFiles.includes(file.name) ? '已保存' : '批准写入此文件'}
              </Button>
            </details>
          </li>
        ))}
      </ul>
      {(value.tasks.length > 0 || completed.length > 0) && (
        <details className="min-w-0 rounded-control bg-inset px-3 py-2" open>
          <summary className="cursor-pointer text-sm font-medium">
            学习待办 · {value.tasks.length + completed.length} 项
          </summary>
          <ul className="grid gap-3 py-2">
            {value.tasks.map((task, index) => (
              <li key={index} className="grid gap-1 wrap-anywhere text-sm">
                <h3 className="font-medium">
                  {task.existingTaskId ? '调整 · ' : ''}
                  {task.title}
                </h3>
                <p className="text-ink-2">
                  {task.course} · {task.minutes} 分钟 · 优先级 {priorities[task.priority]} · 截止{' '}
                  {date.format(new Date(task.due))}
                </p>
                <p className="text-ink-2">
                  {task.goal}
                  <br />
                  完成标准：{task.criterion}
                </p>
                {task.slot && (
                  <p className="text-ink-2">
                    学习时段 {date.format(new Date(task.slot.start))} 至{' '}
                    {date.format(new Date(task.slot.end))}
                  </p>
                )}
              </li>
            ))}
            {completed.map((title, index) => (
              <li className="wrap-anywhere text-sm" key={index}>
                标为完成 · {title}
              </li>
            ))}
          </ul>
          <Button
            size="sm"
            disabled={busy || value.tasksApplied}
            onClick={() => update(() => planner.applyTasks(value.id))}
          >
            {value.tasksApplied ? '已加入待办' : '批准加入待办与日程'}
          </Button>
        </details>
      )}
      <div>
        <Button
          size="sm"
          variant="ghost"
          disabled={busy}
          onClick={() => update(() => planner.dismiss(value.id))}
        >
          关闭这份提案
        </Button>
      </div>
    </Card>
  );
}

function LearningPlannerView({ navigate }: { navigate: Navigate }) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: key, queryFn: () => planner.state() });
  const agents = useQuery({
    queryKey: ['learning-planner', 'agents'],
    queryFn: () => planner.agents(),
  });
  useEffect(
    () =>
      subscribe(plannerContract, window.dela?.bridge, 'changed', (next) =>
        client.setQueryData(key, next),
      ),
    [client],
  );
  const update = useMutation({
    mutationFn: (operation: () => Promise<PlannerState>) => operation(),
    onSuccess: (state) => {
      client.setQueryData(key, state);
      setEditing(false);
    },
  });
  const cancel = useMutation({ mutationFn: () => planner.cancel() });
  const [editing, setEditing] = useState(false);
  const [request, setRequest] = useState('');
  const data = query.data;
  const agent = agents.data?.find(({ id }) => id === 'learning-planner');
  const campus = agents.data?.find(({ id }) => id === 'campus-assistant');
  const busy = update.isPending || Boolean(data?.running);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (request.trim()) update.mutate(() => planner.run({ request }));
  };
  return (
    <section
      className="h-full min-h-0 overflow-y-auto px-4 py-5 sm:px-6"
      aria-labelledby="planner-title"
    >
      <div className="mx-auto grid max-w-4xl min-w-0 gap-4">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 id="planner-title" className="flex items-center gap-2 text-lg font-semibold">
              <GraduationCap size={20} /> 助手中心
            </h1>
            <p className="mt-1 text-sm text-ink-2">
              {agent?.description ?? '管理专业助手和它们的工作区。'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {campus && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => navigate({ page: 'campusAssistant' })}
              >
                {campus.name}
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => navigate({ page: 'memory' })}>
              记忆中心
            </Button>
          </div>
        </header>
        {query.isPending && (
          <p role="status" className="text-sm text-ink-2">
            正在读取学习工作区…
          </p>
        )}
        {(query.error || agents.error || update.error || cancel.error) && (
          <ErrorText>
            {errorMessage(query.error ?? agents.error ?? update.error ?? cancel.error)}
          </ErrorText>
        )}
        {data?.error && <ErrorText>{data.error}</ErrorText>}
        {data && (
          <>
            <Card variant="surface" className="grid gap-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-semibold">{agent?.name ?? '学习规划与备考'}</h2>
                  <p className="mt-1 text-sm text-ink-2">
                    {data.profile
                      ? levels[data.profile.level] +
                        ' · ' +
                        data.profile.school +
                        ' · ' +
                        data.profile.program
                      : '开始填写学习档案后建立可编辑的课程工作区。'}
                  </p>
                </div>
                <Badge tone={data.running ? 'accent' : 'neutral'}>
                  {data.running ? '正在规划' : data.profile ? '已建档' : '待建档'}
                </Badge>
              </div>
              {data.profile && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => setEditing(!editing)}
                  >
                    编辑学习档案
                  </Button>
                  {data.projectId && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => navigate({ page: 'projects', entryId: data.projectId! })}
                    >
                      打开课程工作区
                    </Button>
                  )}
                </div>
              )}
            </Card>
            {(!data.profile || editing) && (
              <ProfileInterview
                value={data.profile}
                remembered={data.remembered}
                busy={busy}
                save={(profile) => update.mutate(() => planner.profile(profile))}
                cancel={data.profile ? () => setEditing(false) : undefined}
              />
            )}
            {data.profile && !editing && (
              <Card variant="surface">
                <form className="grid gap-3" onSubmit={submit}>
                  <label className="grid gap-2 text-sm font-medium">
                    这次想规划什么？
                    <Textarea
                      value={request}
                      onChange={(event) => setRequest(event.target.value)}
                      maxLength={2000}
                      placeholder="例如：最近实验占用晚上，帮我重新安排高数复习。"
                    />
                  </label>
                  <p className="text-xs text-ink-2">
                    运行时，学习档案、相关课表和你授权的记忆会交给当前模型。计划和待办由你审核后保存。
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button disabled={busy || !request.trim()} type="submit">
                      {busy ? '正在处理…' : '生成调整建议'}
                    </Button>
                    <Button
                      disabled={busy}
                      type="button"
                      variant="outline"
                      onClick={() =>
                        update.mutate(() =>
                          planner.run({
                            request:
                              '结合我的学习档案、当前课程和可用时间制定一份可执行的学习与备考计划。',
                          }),
                        )
                      }
                    >
                      生成学习计划
                    </Button>
                    {data.running && (
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => cancel.mutate()}
                        disabled={cancel.isPending}
                      >
                        取消运行
                      </Button>
                    )}
                  </div>
                </form>
              </Card>
            )}
            {data.proposal && !data.proposal.rejected && (
              <Proposal
                value={data.proposal}
                busy={busy}
                navigate={navigate}
                update={(operation) => update.mutate(operation)}
              />
            )}
            {data.profile && (
              <Card variant="surface" className="grid gap-2">
                <h2 className="font-semibold">持续跟进</h2>
                <p className="text-sm text-ink-2">
                  Dela
                  运行期间提醒即将截止的学习待办，并可每周自动生成复盘提案。启用后会使用已配置的模型。
                </p>
                {data.nextCheck && (
                  <p className="text-sm text-ink-2">
                    下次复盘 {date.format(new Date(data.nextCheck))}
                  </p>
                )}
                <div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => update.mutate(() => planner.followUp(!data.followUp))}
                  >
                    {data.followUp ? '关闭持续跟进' : '启用持续跟进'}
                  </Button>
                </div>
              </Card>
            )}
          </>
        )}
      </div>
    </section>
  );
}

export const learningPlannerView = defineView({
  pages: {
    learningPlanner: {
      component: LearningPlannerView,
      nav: { label: '助手中心', icon: GraduationCap },
    },
  },
});
