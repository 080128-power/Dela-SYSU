import type { Navigate } from '../../../app/module';
import { Alert } from '../../../ui/alert';
import { Badge } from '../../../ui/badge';
import { Button } from '../../../ui/button';
import { Card } from '../../../ui/card';
import { statuses, type CampusCase, type CampusResult, type SourceSummary } from '../contract';
import { effectiveStatus, formatCampusDate, sourceGrades } from './client';

const eligibility = {
  applicable: '初步适用',
  inapplicable: '可能不适用',
  unclear: '需要补充信息',
} as const;

export function SourceLabel({ value }: { value: SourceSummary }) {
  return (
    <span>
      {sourceGrades[value.trust]} · {effectiveStatus(value)}
      {value.published ? ' · 发布 ' + value.published : ''}
    </span>
  );
}

export function Results({
  result,
  busy,
  applied,
  approve,
  openSource,
  navigate,
}: {
  result: CampusResult;
  busy: boolean;
  applied?: CampusCase;
  approve: (id: string) => void;
  openSource: (id: string) => void;
  navigate: Navigate;
}) {
  const { analysis, sources, proposal } = result;
  const plan = proposal?.plan;
  const update = proposal?.update;
  return (
    <div className="grid min-w-0 gap-3" aria-label="校园助手结果">
      <Card variant="surface" className="grid min-w-0 gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="wrap-anywhere font-semibold">{analysis.title}</h2>
          {result.sessionId && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                navigate({ page: 'chat', projectId: null, sessionId: result.sessionId! })
              }
            >
              查看执行对话
            </Button>
          )}
        </div>
        <p className="whitespace-pre-wrap wrap-anywhere text-sm text-ink">{analysis.overview}</p>
        {analysis.applicability && (
          <div>
            <Badge tone={analysis.applicability === 'unclear' ? 'warning' : 'neutral'}>
              {eligibility[analysis.applicability]}
            </Badge>
          </div>
        )}
        {analysis.missing.length > 0 && (
          <div className="rounded-card bg-inset p-3 text-sm">
            <h3 className="font-medium">待补充或核对</h3>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-ink-2">
              {analysis.missing.map((value, index) => (
                <li key={index}>{value}</li>
              ))}
            </ul>
          </div>
        )}
        {result.notes.length > 0 && (
          <Alert tone="neutral">
            <ul className="space-y-1">
              {result.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </Alert>
        )}
        {analysis.facts.map((fact, index) => {
          const source = sources.find(({ id }) => id === fact.citation?.sourceId);
          return (
            <div key={index} className="grid gap-1.5 border-t border-line pt-2">
              <h3 className="text-sm font-medium">{fact.kind}</h3>
              <p className="whitespace-pre-wrap wrap-anywhere text-sm">{fact.text}</p>
              {source && fact.citation ? (
                <details className="rounded-control bg-inset px-3 py-2 text-xs">
                  <summary className="cursor-pointer wrap-anywhere">
                    <SourceLabel value={source} /> · {fact.citation.location}
                  </summary>
                  <blockquote className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm text-ink-2">
                    {fact.citation.quote}
                  </blockquote>
                  <Button size="sm" variant="ghost" onClick={() => openSource(source.id)}>
                    查看原资料
                  </Button>
                </details>
              ) : (
                <p className="text-xs text-ink-3">
                  {fact.basis === 'guidance' ? '一般建议' : '尚未核实'}
                </p>
              )}
            </div>
          );
        })}
        {!!sources.length && (
          <details className="text-sm">
            <summary className="cursor-pointer font-medium">本轮资料与来源</summary>
            <ul className="mt-2 grid gap-1">
              {sources.map((source) => (
                <li className="wrap-anywhere text-ink-2" key={source.id}>
                  <button
                    type="button"
                    className="font-medium text-ink hover:underline"
                    onClick={() => openSource(source.id)}
                  >
                    {source.title}
                  </button>
                  {' · '}
                  <SourceLabel value={source} />
                </li>
              ))}
            </ul>
          </details>
        )}
      </Card>
      {proposal && (
        <Card variant="surface" className="grid gap-3">
          <h2 className="font-semibold">{update ? '办理进度提案' : '事务与安排提案'}</h2>
          {update && (
            <p className="wrap-anywhere text-sm">
              {statuses[update.status]} · {update.note}
            </p>
          )}
          {plan && (
            <>
              <div>
                <h3 className="wrap-anywhere font-medium">{plan.title}</h3>
                <p className="text-sm text-ink-2">
                  {plan.category}
                  {plan.deadline ? ' · 截止 ' + plan.deadline.date : ' · 官方期限待核对'}
                </p>
              </div>
              {(
                [
                  ['申请条件', plan.requirements],
                  ['材料清单', plan.materials],
                  ['办理步骤', plan.steps],
                ] as const
              ).map(([label, items]) =>
                items.length ? (
                  <details key={label} className="rounded-control bg-inset p-2 text-sm">
                    <summary className="cursor-pointer">
                      {label} · {items.length} 项
                    </summary>
                    <ul className="mt-2 list-disc space-y-1 pl-5">
                      {items.map((item, index) => (
                        <li key={index}>{item}</li>
                      ))}
                    </ul>
                  </details>
                ) : null,
              )}
              {plan.tasks.map((task, index) => (
                <div key={index} className="grid gap-1 border-t border-line pt-2 text-sm">
                  <h3 className="wrap-anywhere font-medium">
                    {task.existingTaskId ? '调整 · ' : ''}
                    {task.title}
                  </h3>
                  {task.description && (
                    <p className="wrap-anywhere text-ink-2">{task.description}</p>
                  )}
                  {task.due && <p className="text-ink-2">待办截止 {formatCampusDate(task.due)}</p>}
                  {task.slot && (
                    <p className="text-ink-2">
                      办理时段 {formatCampusDate(task.slot.start)} 至{' '}
                      {formatCampusDate(task.slot.end)}
                    </p>
                  )}
                </div>
              ))}
              {!!plan.drafts.length && (
                <div className="grid gap-2">
                  <h3 className="text-sm font-medium">拟写入的文件</h3>
                  {plan.drafts.map((draft) => (
                    <details key={draft.name} className="rounded-control bg-inset p-2 text-sm">
                      <summary className="cursor-pointer">{draft.name}</summary>
                      <p className="mt-2 max-h-64 overflow-y-auto whitespace-pre-wrap wrap-anywhere text-ink-2">
                        {draft.markdown}
                      </p>
                    </details>
                  ))}
                </div>
              )}
              {!plan.caseId && (
                <p className="text-xs text-ink-2">
                  批准后会创建可编辑的事务工作区，并保存上面列出的待办和日程。
                </p>
              )}
            </>
          )}
          {!!proposal.conflicts.length && (
            <Alert tone="danger">
              <div className="grid gap-1">
                <p>请调整提议时间后重新生成。</p>
                {proposal.conflicts.map((message, index) => (
                  <p key={index}>{message}</p>
                ))}
              </div>
            </Alert>
          )}
          <div>
            {applied ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => navigate({ page: 'projects', entryId: applied.projectId })}
              >
                打开事务工作区
              </Button>
            ) : (
              <Button
                size="sm"
                disabled={busy || !!proposal.conflicts.length}
                onClick={() => approve(proposal.id)}
              >
                {update ? '批准更新进度' : '批准保存事务与安排'}
              </Button>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
