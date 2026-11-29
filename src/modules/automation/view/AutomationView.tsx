import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  CalendarClock,
  Clock,
  History,
  Pause,
  Pencil,
  Play,
  Plus,
  Square,
  Trash2,
} from 'lucide-react';
import { createClient, errorMessage } from '../../../core/protocol/contract';
import { Alert } from '../../../ui/alert';
import { Badge } from '../../../ui/badge';
import { Button } from '../../../ui/button';
import { Card } from '../../../ui/card';
import { ConfirmDialog } from '../../../ui/dialog';
import { EmptyState } from '../../../ui/empty-state';
import { ErrorText } from '../../../ui/error-text';
import {
  automationContract,
  type AutomationJob,
  type AutomationSchedule,
  type RunStatus,
} from '../contract';
import { AutomationEditor } from './AutomationEditor';

const automation = createClient(automationContract, window.dela?.bridge);
const dateTime = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });
const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const outcomes = {
  running: { label: '运行中', tone: 'accent' },
  succeeded: { label: '已完成', tone: 'success' },
  failed: { label: '失败', tone: 'danger' },
  stopped: { label: '已停止', tone: 'neutral' },
  interrupted: { label: '已中断', tone: 'warning' },
} as const satisfies Record<RunStatus, { label: string; tone: string }>;

function scheduleLabel(schedule: AutomationSchedule) {
  if (schedule.kind === 'once') return '仅一次 · ' + dateTime.format(new Date(schedule.at));
  const time = [schedule.hour, schedule.minute]
    .map((value) => String(value).padStart(2, '0'))
    .join(':');
  return (schedule.kind === 'daily' ? '每天' : '每' + weekdays[schedule.weekday]) + ' ' + time;
}

function RunHistory({ id }: { id: string }) {
  const history = useQuery({
    queryKey: ['automation', 'history', id],
    queryFn: () => automation.history(id),
  });
  if (history.isPending)
    return (
      <p className="text-xs text-ink-3" role="status">
        正在读取运行记录…
      </p>
    );
  if (history.isError)
    return (
      <Alert
        action={
          <Button variant="ghost" size="sm" onClick={() => void history.refetch()}>
            重试
          </Button>
        }
      >
        运行记录读取失败。
      </Alert>
    );
  if (!history.data.length) return <p className="text-xs text-ink-3">这个任务还没有运行过。</p>;
  return (
    <ul className="grid gap-2">
      {history.data.map((run, index) => (
        <li key={run.id}>
          <details
            className="rounded-control bg-inset px-3 py-2"
            open={index === 0 ? true : undefined}
          >
            <summary className="cursor-pointer wrap-anywhere text-xs text-ink-2">
              {dateTime.format(run.startedAt)} ·{' '}
              {run.trigger === 'manual' ? '手动运行' : '定时运行'} · {outcomes[run.status].label}
            </summary>
            {run.result && (
              <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm leading-relaxed text-ink">
                {run.result}
              </p>
            )}
          </details>
        </li>
      ))}
    </ul>
  );
}

type Action =
  { id: string; kind: 'run' | 'stop' | 'remove' } | { id: string; kind: 'pause'; paused: boolean };

export function AutomationView() {
  const [editor, setEditor] = useState<{ job: AutomationJob | null; opener: HTMLElement } | null>(
    null,
  );
  const [removing, setRemoving] = useState<AutomationJob | null>(null);
  const [selectedHistory, setSelectedHistory] = useState<string | null>(null);
  const query = useQuery({ queryKey: ['automation', 'state'], queryFn: () => automation.state() });
  const action = useMutation({
    mutationFn: (input: Action) =>
      input.kind === 'pause'
        ? automation.pause({ id: input.id, paused: input.paused })
        : automation[input.kind](input.id),
    onSuccess: (_, input) => {
      if (input.kind === 'remove') {
        setRemoving(null);
        setSelectedHistory((previous) => (previous === input.id ? null : previous));
      }
    },
  });
  const jobs = query.data ?? [];
  const runningId = jobs.find((job) => job.lastRun?.status === 'running')?.id;

  return (
    <section
      className="h-full min-h-0 overflow-y-auto px-4 py-5 sm:px-6"
      aria-labelledby="automation-title"
    >
      <div className="mx-auto flex max-w-4xl flex-col gap-4">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1
              id="automation-title"
              className="flex items-center gap-2 text-lg font-semibold text-ink"
            >
              <CalendarClock size={19} strokeWidth={1.75} />
              定时任务
            </h1>
            <p className="mt-1 text-sm text-ink-2">安排 Agent 自动运行，回来查看结果。</p>
          </div>
          <Button onClick={(event) => setEditor({ job: null, opener: event.currentTarget })}>
            <Plus />
            新建任务
          </Button>
        </header>
        <Alert tone="neutral">
          每次运行会开启一个对话，结果可从首页打开。联网任务使用设置里已启用的搜索和公开网页读取。关机或退出后错过的计划，下次打开时每项补跑一次。
        </Alert>
        {action.isError && !removing && <ErrorText>{errorMessage(action.error)}</ErrorText>}
        {query.isPending ? (
          <p className="text-sm text-ink-3" role="status">
            正在读取任务…
          </p>
        ) : query.isError ? (
          <Alert
            action={
              <Button variant="ghost" size="sm" onClick={() => void query.refetch()}>
                重试
              </Button>
            }
          >
            定时任务读取失败。
          </Alert>
        ) : jobs.length === 0 ? (
          <Card variant="surface" className="py-8">
            <EmptyState
              icon={CalendarClock}
              title="还没有定时任务"
              description="例如每天早上整理个人待办，或每周生成一份复习提纲。"
            />
          </Card>
        ) : (
          <ul className="grid gap-3" aria-label="定时任务列表">
            {jobs.map((job) => {
              const isRunning = runningId === job.id;
              const pending = action.isPending && action.variables?.id === job.id;
              const historyOpen = selectedHistory === job.id;
              return (
                <Card asChild variant="surface" key={job.id}>
                  <li className="min-w-0 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                      <div className="min-w-0 flex-1">
                        <h2 className="wrap-anywhere text-sm font-semibold text-ink">{job.name}</h2>
                        <p className="mt-1 flex items-start gap-1.5 text-xs text-ink-2">
                          <Clock aria-hidden="true" className="size-3.5 shrink-0" />
                          {scheduleLabel(job.schedule)}
                        </p>
                      </div>
                      {isRunning ? (
                        <Badge size="2xs" tone="accent">
                          运行中
                        </Badge>
                      ) : job.paused ? (
                        <Badge size="2xs">已暂停</Badge>
                      ) : job.nextAt === null ? (
                        <Badge size="2xs">已结束</Badge>
                      ) : (
                        <Badge size="2xs" tone="success">
                          已启用
                        </Badge>
                      )}
                    </div>
                    <p className="line-clamp-2 wrap-anywhere text-sm text-ink-2">
                      {job.instruction}
                    </p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-3">
                      {job.nextAt !== null && <span>下次运行 {dateTime.format(job.nextAt)}</span>}
                      {job.lastRun && (
                        <span>
                          最近运行 {dateTime.format(job.lastRun.startedAt)} ·{' '}
                          {outcomes[job.lastRun.status].label}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {isRunning ? (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={pending}
                          onClick={() => action.mutate({ kind: 'stop', id: job.id })}
                        >
                          <Square />
                          停止运行
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={Boolean(runningId) || action.isPending}
                          onClick={() => action.mutate({ kind: 'run', id: job.id })}
                        >
                          <Play />
                          立即运行
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-expanded={historyOpen}
                        onClick={() => setSelectedHistory(historyOpen ? null : job.id)}
                      >
                        <History />
                        运行记录
                      </Button>
                      {job.nextAt !== null || job.paused ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={pending}
                          onClick={() =>
                            action.mutate({ kind: 'pause', id: job.id, paused: !job.paused })
                          }
                        >
                          {job.paused ? <Play /> : <Pause />}
                          {job.paused ? '恢复计划' : '暂停计划'}
                        </Button>
                      ) : null}
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={isRunning || pending}
                        onClick={(event) => setEditor({ job, opener: event.currentTarget })}
                      >
                        <Pencil />
                        编辑
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={isRunning || pending}
                        onClick={() => {
                          action.reset();
                          setRemoving(job);
                        }}
                      >
                        <Trash2 />
                        删除
                      </Button>
                    </div>
                    {historyOpen && <RunHistory id={job.id} />}
                  </li>
                </Card>
              );
            })}
          </ul>
        )}
      </div>
      {editor && (
        <AutomationEditor
          job={editor.job}
          onClose={() => setEditor(null)}
          returnFocus={editor.opener}
        />
      )}
      {removing && (
        <ConfirmDialog
          open
          title="删除定时任务？"
          description={'将删除「' + removing.name + '」及其运行记录。'}
          confirmLabel="删除"
          destructive
          busy={action.isPending}
          onOpenChange={(open) => {
            if (!open && !action.isPending) setRemoving(null);
          }}
          onConfirm={() =>
            action.mutate({ kind: 'remove', id: removing.id }, { onError: () => setRemoving(null) })
          }
        />
      )}
    </section>
  );
}
