import { useState, type FormEvent } from 'react';
import type { Navigate } from '../../../app/module';
import { Badge } from '../../../ui/badge';
import { Button } from '../../../ui/button';
import { Card } from '../../../ui/card';
import { Input } from '../../../ui/input';
import {
  caseStatus,
  statuses,
  type CampusCase,
  type CaseStatus,
  type SourceSummary,
} from '../contract';
import { formatCampusDate, selectClass } from './client';

export function CaseBook({
  cases,
  value,
  library,
  choose,
  navigate,
  openSource,
  change,
  check,
  attach,
  busy,
  materials,
}: {
  cases: CampusCase[];
  value?: CampusCase;
  library: SourceSummary[];
  choose: (id: string | null) => void;
  navigate: Navigate;
  openSource: (id: string) => void;
  busy: boolean;
  materials: boolean;
  change: (item: CampusCase, status: CaseStatus, note: string) => void;
  check: (item: CampusCase, name: string, checked: boolean) => void;
  attach: (item: CampusCase, id: string) => void;
}) {
  const open = cases.filter((item) => item.status !== 'completed' && item.status !== 'cancelled');
  const finished = cases.filter((item) => !open.includes(item));
  const due = open
    .filter(({ deadline }) => deadline)
    .sort(
      (a, b) =>
        a.deadline!.localeCompare(b.deadline!) ||
        (a.deadlineAt ?? '').localeCompare(b.deadlineAt ?? ''),
    );
  return (
    <>
      <Card variant="surface" className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">{materials ? '选择要准备材料的事务' : '我的校园事务'}</h2>
          <p className="text-xs text-ink-2">
            {open.length} 项进行中 · {finished.length} 项已归档
          </p>
        </div>
        {due[0] && (
          <p className="wrap-anywhere text-sm text-ink-2">
            近期截止 · {due[0].title} ·{' '}
            {due[0].deadlineAt ? formatCampusDate(due[0].deadlineAt) : due[0].deadline}
          </p>
        )}
        {cases.length === 0 ? (
          <p className="text-sm text-ink-2">
            暂无事务。从办事问答或一份通知生成提案，批准后就会出现在这里。
          </p>
        ) : (
          <label className="grid gap-1 text-sm">
            查看事务
            <select
              className={selectClass}
              value={value?.id ?? ''}
              onChange={(event) => choose(event.target.value || null)}
            >
              <option value="">选择事务</option>
              {open.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title} · {statuses[item.status]}
                </option>
              ))}
              {finished.length > 0 && (
                <optgroup label="已归档">
                  {finished.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title} · {statuses[item.status]}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
        )}
      </Card>
      {value && (
        <CaseDetails
          key={value.id + ':' + value.revision}
          value={value}
          library={library}
          navigate={navigate}
          openSource={openSource}
          change={change}
          check={check}
          attach={attach}
          busy={busy}
        />
      )}
    </>
  );
}

function CaseDetails({
  value,
  library,
  navigate,
  openSource,
  change,
  check,
  attach,
  busy,
}: Pick<
  React.ComponentProps<typeof CaseBook>,
  'library' | 'navigate' | 'openSource' | 'change' | 'check' | 'attach' | 'busy'
> & { value: CampusCase }) {
  const [status, setStatus] = useState(value.status);
  const [note, setNote] = useState('');
  const [attachment, setAttachment] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (note.trim()) change(value, status, note);
  };
  return (
    <Card variant="surface" className="grid gap-3">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="wrap-anywhere font-semibold">{value.title}</h2>
          <p className="mt-1 text-sm text-ink-2">
            {[
              value.institution,
              value.category,
              value.deadline
                ? '截止 ' + (value.deadlineAt ? formatCampusDate(value.deadlineAt) : value.deadline)
                : '期限待核对',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <Badge>{statuses[value.status]}</Badge>
      </header>
      <div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => navigate({ page: 'projects', entryId: value.projectId })}
        >
          打开事务工作区
        </Button>
      </div>
      {value.materials.length > 0 && (
        <fieldset className="grid gap-1">
          <legend className="mb-1 text-sm font-medium">
            准备材料 · {value.checked.length}/{value.materials.length}
          </legend>
          {value.materials.map((item) => (
            <label key={item} className="flex gap-2 text-sm">
              <input
                type="checkbox"
                checked={value.checked.includes(item)}
                disabled={busy}
                onChange={(event) => check(value, item, event.target.checked)}
              />
              <span className="wrap-anywhere">{item}</span>
            </label>
          ))}
        </fieldset>
      )}
      {value.sourceIds.length > 0 && (
        <div className="grid gap-1 text-sm">
          <h3 className="font-medium">相关资料</h3>
          {value.sourceIds.map((id) => (
            <button
              key={id}
              type="button"
              className="wrap-anywhere text-left text-ink-2 hover:underline"
              onClick={() => openSource(id)}
            >
              {library.find((item) => item.id === id)?.title ?? '查看来源资料'}
            </button>
          ))}
        </div>
      )}
      {library.some((entry) => !value.sourceIds.includes(entry.id)) && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid flex-1 gap-1 text-sm">
            添加相关资料
            <select
              className={selectClass}
              value={attachment}
              onChange={(event) => setAttachment(event.target.value)}
            >
              <option value="">选择资料</option>
              {library
                .filter((entry) => !value.sourceIds.includes(entry.id))
                .map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.title}
                  </option>
                ))}
            </select>
          </label>
          <Button
            size="sm"
            variant="outline"
            disabled={!attachment || busy}
            onClick={() => attach(value, attachment)}
          >
            添加到事务
          </Button>
        </div>
      )}
      <form noValidate className="grid gap-2 border-t border-line pt-3" onSubmit={submit}>
        <h3 className="text-sm font-medium">记录办理进度</h3>
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-sm">
            状态
            <select
              className={selectClass}
              value={status}
              onChange={(event) => setStatus(caseStatus.parse(event.target.value))}
            >
              {caseStatus.options.map((item) => (
                <option key={item} value={item}>
                  {statuses[item]}
                </option>
              ))}
            </select>
          </label>
          <label className="grid flex-1 gap-1 text-sm">
            进度说明
            <Input
              maxLength={600}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="例如材料已交学院审核"
            />
          </label>
          <Button type="submit" size="sm" disabled={busy || !note.trim()}>
            保存进度
          </Button>
        </div>
      </form>
      <ol className="grid gap-2 border-t border-line pt-3" aria-label="办理历史">
        {[...value.history].reverse().map((item, index) => (
          <li key={index} className="grid gap-1 text-sm">
            <p className="text-xs text-ink-2">
              {formatCampusDate(item.time)} · {statuses[item.status]}
            </p>
            <p className="wrap-anywhere">{item.note}</p>
          </li>
        ))}
      </ol>
    </Card>
  );
}
