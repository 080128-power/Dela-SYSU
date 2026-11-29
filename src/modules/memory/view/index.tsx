import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Brain } from 'lucide-react';
import { defineView, type Navigate } from '../../../app/module';
import { createClient, errorMessage, subscribe } from '../../../core/protocol/contract';
import { Badge } from '../../../ui/badge';
import { Button } from '../../../ui/button';
import { Card } from '../../../ui/card';
import {
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../../../ui/dialog';
import { ErrorText } from '../../../ui/error-text';
import { Input } from '../../../ui/input';
import { Textarea } from '../../../ui/textarea';
import { showToast } from '../../../ui/toast';
import {
  domainLabels,
  memoryContract,
  memoryDomain,
  memoryType,
  memoryStatus,
  type MemoryDomain,
  type MemoryDraft,
  type MemoryRecord,
  type MemoryStatus,
} from '../contract';

const memory = createClient(memoryContract, window.dela?.bridge);
const dates = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short' });
const agentLabels: Record<string, string> = {
  'learning-planner': '学习规划与备考',
  'campus-assistant': '校园服务与办事',
};
const types = { domain: '领域', profile: '长期', episode: '经历' } as const;
const statuses = {
  pending: '待确认',
  confirmed: '已确认',
  rejected: '已拒绝',
  archived: '已归档',
} as const;
const selectClass =
  'min-h-9 min-w-0 rounded-control border border-line bg-surface px-2 text-sm text-ink';
const blank: MemoryDraft = { content: '', domain: 'learning', type: 'domain' };

function Editor({
  record,
  close,
  busy,
  onSave,
}: {
  record: MemoryRecord | null;
  close: () => void;
  busy: boolean;
  onSave: (draft: MemoryDraft & { id?: string; revision?: number }) => void;
}) {
  const [draft, setDraft] = useState<MemoryDraft>(
    record
      ? {
          domain: record.domain,
          type: record.type,
          content: record.content,
          topic: record.topic,
          expiresAt: record.expiresAt ?? undefined,
        }
      : blank,
  );
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (draft.content.trim()) onSave({ ...draft, id: record?.id, revision: record?.revision });
  };
  return (
    <Dialog
      open
      onOpenChange={(value) => {
        if (!value && !busy) close();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{record ? '编辑记忆' : '添加记忆'}</DialogTitle>
          <DialogDescription>
            记忆保存在本机。只有你允许助手读取的相关内容才会进入模型请求。
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-3" onSubmit={submit}>
          <label className="grid gap-1 text-sm">
            领域
            <select
              className={selectClass}
              value={draft.domain}
              onChange={(event) =>
                setDraft({ ...draft, domain: memoryDomain.parse(event.target.value) })
              }
            >
              {memoryDomain.options.map((domain) => (
                <option key={domain} value={domain}>
                  {domainLabels[domain]}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            类型
            <select
              className={selectClass}
              value={draft.type}
              onChange={(event) =>
                setDraft({ ...draft, type: memoryType.parse(event.target.value) })
              }
            >
              {memoryType.options.map((type) => (
                <option key={type} value={type}>
                  {types[type]}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            主题（可选）
            <Input
              maxLength={100}
              value={draft.topic ?? ''}
              onChange={(event) => setDraft({ ...draft, topic: event.target.value || undefined })}
            />
          </label>
          <label className="grid gap-1 text-sm">
            内容
            <Textarea
              required
              maxLength={1000}
              value={draft.content}
              onChange={(event) => setDraft({ ...draft, content: event.target.value })}
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={close} disabled={busy}>
              取消
            </Button>
            <Button type="submit" disabled={busy || !draft.content.trim()}>
              {busy ? '正在保存…' : '保存记忆'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Details({ id, navigate }: { id: string; navigate: Navigate }) {
  const query = useQuery({
    queryKey: ['memory', 'details', id],
    queryFn: () => memory.details(id),
  });
  if (query.isPending)
    return (
      <p role="status" className="text-sm text-ink-2">
        正在读取记录…
      </p>
    );
  if (query.error) return <ErrorText>{errorMessage(query.error)}</ErrorText>;
  return (
    <div className="grid gap-3 text-sm">
      <div>
        <h3 className="font-medium">历史版本</h3>
        {query.data?.history.length ? (
          <ul className="grid gap-1 text-ink-2">
            {query.data.history.map((version) => (
              <li key={version.revision} className="wrap-anywhere">
                {dates.format(new Date(version.updatedAt))} · {statuses[version.status]} ·{' '}
                {version.content}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-3">暂无旧版本。</p>
        )}
      </div>
      <div>
        <h3 className="font-medium">调用记录</h3>
        {query.data?.uses.length ? (
          <ul className="grid gap-1 text-ink-2">
            {query.data.uses.map((usage, index) => (
              <li key={index} className="flex flex-wrap items-center gap-1">
                <span>
                  {dates.format(new Date(usage.time))} · {agentLabels[usage.agent] ?? usage.agent}
                </span>
                {usage.conversation && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      navigate({ page: 'chat', projectId: null, sessionId: usage.conversation! })
                    }
                  >
                    打开对话
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-3">暂无调用记录。</p>
        )}
      </div>
    </div>
  );
}

function MemoryView({ navigate }: { navigate: Navigate }) {
  const client = useQueryClient();
  const [domain, setDomain] = useState<MemoryDomain | ''>('');
  const [status, setStatus] = useState<MemoryStatus | ''>('');
  const [query, setQuery] = useState('');
  const [offset, setOffset] = useState(0);
  const filters = { domain: domain || undefined, status: status || undefined, query, offset };
  const [agent, setAgent] = useState('learning-planner');
  const listing = useQuery({
    queryKey: ['memory', 'list', filters],
    queryFn: () => memory.list(filters),
  });
  const access = useQuery({
    queryKey: ['memory', 'access', agent],
    queryFn: () => memory.getAccess(agent),
  });
  const [editor, setEditor] = useState<MemoryRecord | null | undefined>(undefined);
  const [removing, setRemoving] = useState<MemoryRecord | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const [permissions, setPermissions] = useState(false);
  useEffect(
    () =>
      subscribe(memoryContract, window.dela?.bridge, 'changed', () => {
        void client.invalidateQueries({ queryKey: ['memory'] });
      }),
    [client],
  );
  const action = useMutation({
    mutationFn: (operation: () => Promise<unknown>) => operation(),
    onSuccess: () => {
      setEditor(undefined);
      setRemoving(null);
      void client.invalidateQueries({ queryKey: ['memory'] });
    },
    onError: (error) =>
      showToast({ variant: 'error', title: '无法完成操作', description: errorMessage(error) }),
  });
  return (
    <section
      className="h-full min-h-0 overflow-y-auto px-4 py-5 sm:px-6"
      aria-labelledby="memory-title"
    >
      <div className="mx-auto grid max-w-4xl min-w-0 gap-4">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 id="memory-title" className="flex items-center gap-2 text-lg font-semibold">
              <Brain size={20} /> 记忆中心
            </h1>
            <p className="mt-1 text-sm text-ink-2">
              查看和审核助手记住的信息，设置每个领域的读取权限。
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setPermissions(!permissions)}>
              记忆权限
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={action.isPending}
              onClick={() =>
                action.mutate(async () => {
                  if (await memory.exportData())
                    showToast({ variant: 'success', title: '记忆已导出' });
                })
              }
            >
              导出
            </Button>
            <Button size="sm" onClick={() => setEditor(null)}>
              添加记忆
            </Button>
          </div>
        </header>
        {permissions && access.data && (
          <Card variant="surface" className="grid gap-3">
            <div>
              <h2 className="font-semibold">记忆提取与读取</h2>
              <label className="mt-2 grid gap-1 text-sm">
                使用场景
                <select
                  className={selectClass}
                  value={agent}
                  onChange={(event) => setAgent(event.target.value)}
                >
                  {Object.entries(agentLabels).map(([id, label]) => (
                    <option value={id} key={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <p className="mt-1 text-sm text-ink-2">
                助手只读取已确认且与当前问题相关的授权记忆。助手提出的记忆进入待确认。
              </p>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={access.data.automatic}
                disabled={action.isPending}
                onChange={(event) => {
                  const automatic = event.target.checked;
                  action.mutate(() =>
                    memory.setAccess({ agent, access: { ...access.data!, automatic } }),
                  );
                }}
              />{' '}
              允许助手提出候选记忆
            </label>
            <fieldset className="flex flex-wrap gap-3 text-sm">
              <legend className="mb-2 font-medium">可读取的领域</legend>
              {memoryDomain.options.map((item) => (
                <label key={item} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={access.data!.domains.includes(item)}
                    disabled={action.isPending}
                    onChange={(event) => {
                      const domains = event.target.checked
                        ? [...access.data!.domains, item]
                        : access.data!.domains.filter((value) => value !== item);
                      action.mutate(() =>
                        memory.setAccess({ agent, access: { ...access.data!, domains } }),
                      );
                    }}
                  />
                  {domainLabels[item]}
                </label>
              ))}
            </fieldset>
          </Card>
        )}
        {(listing.error || access.error) && (
          <ErrorText>{errorMessage(listing.error ?? access.error)}</ErrorText>
        )}
        <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
          <Input
            aria-label="搜索记忆"
            placeholder="搜索内容或主题"
            maxLength={120}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setOffset(0);
            }}
          />
          <select
            aria-label="筛选领域"
            className={selectClass}
            value={domain}
            onChange={(event) => {
              setDomain(event.target.value as MemoryDomain | '');
              setOffset(0);
            }}
          >
            <option value="">全部领域</option>
            {memoryDomain.options.map((entry) => (
              <option key={entry} value={entry}>
                {domainLabels[entry]}
              </option>
            ))}
          </select>
          <select
            aria-label="筛选状态"
            className={selectClass}
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as MemoryStatus | '');
              setOffset(0);
            }}
          >
            <option value="">全部状态</option>
            {memoryStatus.options.map((entry) => (
              <option key={entry} value={entry}>
                {statuses[entry]}
              </option>
            ))}
          </select>
        </div>
        {listing.isPending && (
          <p role="status" className="text-sm text-ink-2">
            正在读取记忆…
          </p>
        )}
        {listing.data?.records.length === 0 && (
          <Card variant="surface">
            <p className="text-sm text-ink-2">暂无符合条件的记忆。</p>
          </Card>
        )}
        {listing.data?.records.map((record) => (
          <Card variant="surface" key={record.id} className="grid gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={record.status === 'pending' ? 'warning' : 'neutral'}>
                {statuses[record.status]}
              </Badge>
              <span className="text-xs text-ink-2">
                {domainLabels[record.domain]} · {types[record.type]} ·{' '}
                {dates.format(new Date(record.updatedAt))}
              </span>
            </div>
            {record.topic && (
              <h2 className="wrap-anywhere text-sm font-semibold">{record.topic}</h2>
            )}
            <p className="whitespace-pre-wrap wrap-anywhere text-sm">{record.content}</p>
            {record.supersedes && record.status === 'pending' && (
              <p className="text-sm text-ink-2">
                确认后会归档同主题的上一条记忆。旧内容仍可以从归档查看。
              </p>
            )}
            <div className="flex flex-wrap gap-1">
              {record.status === 'pending' &&
                (['confirm', 'reject'] as const).map((value) => (
                  <Button
                    key={value}
                    size="sm"
                    variant={value === 'confirm' ? 'default' : 'ghost'}
                    disabled={action.isPending}
                    onClick={() =>
                      action.mutate(() =>
                        memory.review({ id: record.id, revision: record.revision, action: value }),
                      )
                    }
                  >
                    {value === 'confirm' ? '确认记忆' : '拒绝'}
                  </Button>
                ))}
              <Button
                size="sm"
                variant="ghost"
                disabled={action.isPending}
                onClick={() => setEditor(record)}
              >
                编辑
              </Button>
              {record.status === 'confirmed' && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={action.isPending}
                  onClick={() =>
                    action.mutate(() =>
                      memory.review({
                        id: record.id,
                        revision: record.revision,
                        action: 'archive',
                      }),
                    )
                  }
                >
                  归档
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setDetail(detail === record.id ? null : record.id)}
              >
                历史和来源
              </Button>
              {record.sourceConversation && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    navigate({
                      page: 'chat',
                      projectId: null,
                      sessionId: record.sourceConversation!,
                    })
                  }
                >
                  来源对话
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                disabled={action.isPending}
                onClick={() => setRemoving(record)}
              >
                删除
              </Button>
            </div>
            {detail === record.id && <Details id={record.id} navigate={navigate} />}
          </Card>
        ))}
        {(offset > 0 || listing.data?.more) && (
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={!offset}
              onClick={() => setOffset(offset - 40)}
            >
              上一页
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!listing.data?.more}
              onClick={() => setOffset(offset + 40)}
            >
              下一页
            </Button>
          </div>
        )}
      </div>
      {editor !== undefined && (
        <Editor
          record={editor}
          busy={action.isPending}
          close={() => setEditor(undefined)}
          onSave={(value) => action.mutate(() => memory.save(value))}
        />
      )}
      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        title="删除这条记忆？"
        description="这会一并移除这条记忆的修改历史和调用记录。"
        confirmLabel="删除"
        destructive
        busy={action.isPending}
        onConfirm={() => {
          if (removing) action.mutate(() => memory.remove(removing.id));
        }}
      />
    </section>
  );
}

export const memoryView = defineView({
  pages: { memory: { component: MemoryView, nav: { label: '记忆中心', icon: Brain } } },
});
