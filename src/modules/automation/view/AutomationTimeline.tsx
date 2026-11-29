import { useQuery } from '@tanstack/react-query';
import { History } from 'lucide-react';
import type { Navigate } from '../../../app/module';
import { createClient } from '../../../core/protocol/contract';
import { Badge } from '../../../ui/badge';
import { Button } from '../../../ui/button';
import { automationContract } from '../contract';

const automation = createClient(automationContract, window.dela?.bridge);
const labels = {
  running: '运行中',
  succeeded: '已完成',
  failed: '失败',
  stopped: '已停止',
  interrupted: '已中断',
};
const date = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short' });

export function AutomationTimeline({ navigate }: { navigate: Navigate }) {
  const {
    data = [],
    isError,
    isPending,
    refetch,
  } = useQuery({
    queryKey: ['automation', 'timeline'],
    queryFn: () => automation.timeline(),
    enabled: Boolean(window.dela),
  });

  return (
    <details className="mx-4 mt-2 min-w-0 shrink-0 rounded-card border border-line sm:mx-6">
      <summary className="cursor-pointer rounded-card px-3 py-2 text-sm font-medium text-ink">
        <History aria-hidden="true" className="mr-1.5 inline size-4" />
        任务执行记录{' '}
        {data.length > 0 && (
          <Badge dot={false} size="2xs">
            {data.length}
          </Badge>
        )}
      </summary>
      <div className="max-h-52 overflow-y-auto border-t border-line px-3 py-2">
        {isError ? (
          <Button variant="ghost" size="sm" onClick={() => void refetch()}>
            读取失败，点击重试
          </Button>
        ) : !data.length ? (
          <p className="py-1 text-xs text-ink-2">
            {isPending ? '正在读取…' : '定时任务执行后会显示在这里。'}
          </p>
        ) : (
          <ul className="space-y-1">
            {data.map((run) => (
              <li
                key={run.id}
                className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 py-1 text-sm"
              >
                {run.sessionId ? (
                  <button
                    type="button"
                    className="wrap-anywhere text-left font-medium text-ink hover:underline"
                    onClick={() =>
                      navigate({ page: 'chat', projectId: null, sessionId: run.sessionId! })
                    }
                  >
                    {run.name}
                  </button>
                ) : (
                  <span className="wrap-anywhere">{run.name}</span>
                )}
                <span className="text-xs text-ink-2">
                  {date.format(run.startedAt)} · {run.trigger === 'scheduled' ? '定时' : '手动'}
                </span>
                <Badge dot={false} size="2xs" tone={run.status === 'failed' ? 'danger' : 'neutral'}>
                  {labels[run.status]}
                </Badge>
              </li>
            ))}
          </ul>
        )}
        <Button
          className="mt-1"
          variant="ghost"
          size="sm"
          onClick={() => navigate({ page: 'automation' })}
        >
          管理定时任务
        </Button>
      </div>
    </details>
  );
}
