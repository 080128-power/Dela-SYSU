import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { School, ChevronLeft } from 'lucide-react';
import { defineView, type Navigate } from '../../../app/module';
import { errorMessage } from '../../../core/protocol/contract';
import { Button } from '../../../ui/button';
import { Card } from '../../../ui/card';
import { Badge } from '../../../ui/badge';
import {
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
import { campusTabs, runInput, type CampusRunInput, type CampusSource } from '../contract';
import { campus, formatCampusDate, selectClass } from './client';
import { CaseBook } from './case-book';
import { ProfileDialog } from './profile-dialog';
import { Results, SourceLabel } from './results';
import { importNotice, KnowledgeLibrary, SourceDialog, SourceUpload } from './source-editor';

type Tab = (typeof campusTabs)[number];
const titles: Record<Tab, string> = {
  guide: '校园办事',
  notice: '通知解析',
  cases: '我的校园事务',
  materials: '材料准备',
  library: '校园知识库',
};
const prompts = {
  guide: '例如：我的学生证丢了，需要准备哪些材料？',
  notice: '例如：请核对这份通知是否适用，并列出材料和截止日期。',
  cases: '例如：奖学金材料已经提交，正在等待学院审核。',
  materials: '例如：按照通知要求拟写申请书草稿，缺少的信息留待我填写。',
};
const key = ['campus-assistant'] as const;

function SourcePreview({
  value,
  close,
  edit,
}: {
  value: CampusSource | undefined;
  close: () => void;
  edit: () => void;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>{value?.title ?? '查看资料'}</DialogTitle>
          <DialogDescription>
            {value ? <SourceLabel value={value} /> : '正在读取资料…'}
          </DialogDescription>
        </DialogHeader>
        {value && (
          <>
            <div className="grid gap-1 text-xs text-ink-2">
              <p>
                {[
                  value.institution,
                  value.department,
                  value.category,
                  '导入 ' + formatCampusDate(value.imported),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {value.originalUrl && (
                <p className="wrap-anywhere">
                  原始网址{' '}
                  <a
                    className="underline"
                    href={value.originalUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {value.originalUrl}
                  </a>
                </p>
              )}
              {value.url && value.url !== value.originalUrl && (
                <p className="wrap-anywhere">
                  实际读取{' '}
                  <a className="underline" href={value.url} target="_blank" rel="noreferrer">
                    {value.url}
                  </a>
                </p>
              )}
              {value.fileName && <p>原文件 {value.fileName}</p>}
            </div>
            <div className="max-h-80 space-y-3 overflow-y-auto rounded-card border border-line p-3">
              {value.paragraphs.map((part, index) => (
                <section key={index} className="grid gap-1">
                  <h3 className="text-xs font-medium text-ink-2">{part.location}</h3>
                  <p className="whitespace-pre-wrap wrap-anywhere text-sm">{part.text}</p>
                </section>
              ))}
            </div>
            <div>
              <Button size="sm" variant="outline" onClick={edit}>
                编辑资料信息
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function CampusAssistantView({ navigate }: { navigate: Navigate }) {
  const queryClient = useQueryClient();
  const profile = useQuery({ queryKey: [...key, 'profile'], queryFn: () => campus.profile() });
  const cases = useQuery({ queryKey: [...key, 'cases'], queryFn: () => campus.cases() });
  const sources = useQuery({
    queryKey: [...key, 'sources', 'recent'],
    queryFn: () => campus.sources({ query: '', sort: 'recent' }),
  });
  const [tab, setTab] = useState<Tab>('guide');
  const [request, setRequest] = useState('');
  const [url, setUrl] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [caseId, setCaseId] = useState<string | null>(null);
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'profile' | 'paste' | 'source' | 'edit' | null>(null);
  const [problem, setProblem] = useState('');
  const source = useQuery({
    queryKey: [...key, 'source', sourceId],
    enabled: !!sourceId,
    queryFn: () => campus.source(sourceId!),
  });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: key });
  const run = useMutation({
    mutationFn: (value: CampusRunInput) => campus.run(value),
    onSuccess: refresh,
  });
  const stop = useMutation({ mutationFn: () => campus.cancel() });
  const apply = useMutation({
    mutationFn: (id: string) => campus.apply(id),
    onSuccess: (data) => {
      refresh();
      setCaseId(data.id);
      showToast({ variant: 'success', title: '已保存校园事务' });
    },
  });
  const update = useMutation({
    mutationFn: (operation: () => Promise<unknown>) => operation(),
    onSuccess: refresh,
    onError: (error) =>
      showToast({ variant: 'error', title: '校园助手操作失败', description: errorMessage(error) }),
  });
  const busy = run.isPending || update.isPending || apply.isPending;
  const sourceList = sources.data ?? [];
  const activeCase = cases.data?.find((item) => item.id === caseId);
  const openSource = (id: string) => {
    setSourceId(id);
    setDialog('source');
  };
  const closeDialog = () => {
    setDialog(null);
    update.reset();
  };
  const saveSource = async (operation: () => Promise<{ id: string }>) => {
    const saved = await operation();
    setSelected((previous) => [...new Set([...previous, saved.id])].slice(-6));
    setDialog(null);
    showToast({ variant: 'success', title: '资料已导入' });
  };
  const upload = (file: File) => update.mutate(() => saveSource(() => importNotice(file)));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (tab === 'library') return;
    const value = runInput.safeParse({
      mode: tab,
      request,
      sourceIds: selected,
      url: url.trim() || undefined,
      caseId: tab === 'materials' || tab === 'cases' ? (caseId ?? undefined) : undefined,
    });
    if (!value.success) {
      setProblem('请检查通知网址，需填写 http 或 https 开头的地址。');
      return;
    }
    setProblem('');
    apply.reset();
    run.mutate(value.data);
  };
  const switchTab = (next: Tab) => {
    setTab(next);
    setProblem('');
  };
  const issue =
    run.error ??
    stop.error ??
    apply.error ??
    (!dialog ? (update.error ?? (sourceId ? source.error : null)) : null) ??
    profile.error ??
    cases.error ??
    sources.error;
  return (
    <section
      className="h-full min-h-0 overflow-y-auto px-4 py-5 sm:px-6"
      aria-labelledby="campus-assistant-title"
    >
      <div className="mx-auto grid max-w-4xl min-w-0 gap-4">
        <header className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1
              id="campus-assistant-title"
              className="flex items-center gap-2 text-lg font-semibold"
            >
              <School size={20} /> 校园服务与办事
            </h1>
            <p className="mt-1 text-sm text-ink-2">
              {profile.data?.institution
                ? [profile.data.institution, profile.data.department, profile.data.level]
                    .filter(Boolean)
                    .join(' · ')
                : '填写学校和学段，核对适用的办事要求。'}
            </p>
          </div>
          <div className="flex flex-wrap gap-1">
            <Button size="sm" variant="ghost" onClick={() => navigate({ page: 'learningPlanner' })}>
              <ChevronLeft aria-hidden="true" /> 助手中心
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!profile.data}
              onClick={() => {
                update.reset();
                setDialog('profile');
              }}
            >
              校园档案
            </Button>
          </div>
        </header>
        <nav className="flex flex-wrap gap-1 border-b border-line pb-2" aria-label="校园助手功能">
          {campusTabs.map((item) => (
            <Button
              key={item}
              type="button"
              size="sm"
              aria-pressed={item === tab}
              variant={item === tab ? 'default' : 'ghost'}
              onClick={() => switchTab(item)}
            >
              {titles[item]}
            </Button>
          ))}
        </nav>
        {(problem || issue) && <ErrorText>{problem || errorMessage(issue)}</ErrorText>}
        {(profile.isPending || cases.isPending || sources.isPending) && (
          <p className="text-sm text-ink-2" role="status">
            正在读取校园资料与事务…
          </p>
        )}
        {tab === 'library' ? (
          <KnowledgeLibrary
            busy={busy}
            open={openSource}
            upload={upload}
            paste={() => {
              update.reset();
              setDialog('paste');
            }}
            addUrl={(address) =>
              update.mutate(() => saveSource(() => campus.addUrl({ url: address })))
            }
          />
        ) : (
          <>
            {(tab === 'cases' || tab === 'materials') && (
              <CaseBook
                cases={cases.data ?? []}
                value={activeCase}
                library={sourceList}
                choose={setCaseId}
                navigate={navigate}
                openSource={openSource}
                busy={busy}
                materials={tab === 'materials'}
                change={(item, status, note) =>
                  update.mutate(() =>
                    campus.update({ caseId: item.id, revision: item.revision, status, note }),
                  )
                }
                check={(item, name, checked) =>
                  update.mutate(() =>
                    campus.check({ id: item.id, item: name, checked, revision: item.revision }),
                  )
                }
                attach={(item, id) =>
                  update.mutate(() => campus.attach({ caseId: item.id, sourceId: id }))
                }
              />
            )}
            <Card variant="surface" className="grid gap-3">
              <h2 className="font-semibold">
                {tab === 'cases' ? '询问进度或更新事务' : titles[tab]}
              </h2>
              {tab === 'notice' && (
                <SourceUpload
                  busy={busy}
                  upload={upload}
                  paste={() => {
                    update.reset();
                    setDialog('paste');
                  }}
                />
              )}
              <form noValidate className="grid gap-3" onSubmit={submit} aria-busy={run.isPending}>
                <label className="grid gap-1 text-sm">
                  告诉助手你需要什么
                  <Textarea
                    className="resize-none"
                    rows={4}
                    value={request}
                    onChange={(event) => setRequest(event.target.value)}
                    placeholder={prompts[tab]}
                    maxLength={5000}
                  />
                </label>
                {(tab === 'notice' || tab === 'guide') && (
                  <label className="grid gap-1 text-sm">
                    通知或办事网页（可选）
                    <Input
                      type="url"
                      placeholder="https://"
                      value={url}
                      maxLength={2000}
                      onChange={(event) => setUrl(event.target.value)}
                    />
                  </label>
                )}
                {sourceList.length > 0 && (
                  <label className="grid gap-1 text-sm">
                    引用知识库资料
                    <select
                      className={selectClass}
                      value=""
                      disabled={selected.length >= 6}
                      onChange={(event) => {
                        const id = event.target.value;
                        if (id) setSelected((items) => [...new Set([...items, id])].slice(0, 6));
                      }}
                    >
                      <option value="">
                        {selected.length >= 6 ? '已选 6 份资料' : '选一份资料'}
                      </option>
                      {sourceList
                        .filter((entry) => !selected.includes(entry.id))
                        .map((entry) => (
                          <option key={entry.id} value={entry.id}>
                            {entry.title}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                {selected.length > 0 && (
                  <ul className="flex flex-wrap gap-1" aria-label="已选资料">
                    {selected.map((id) => (
                      <li key={id}>
                        <Button
                          variant="outline"
                          size="sm"
                          type="button"
                          onClick={() =>
                            setSelected((items) => items.filter((item) => item !== id))
                          }
                        >
                          移除 · {sourceList.find((item) => item.id === id)?.title ?? '资料'}
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-xs text-ink-2">
                  运行时使用你配置的模型分析请求和选中资料。文件、待办与进度先生成提案供你审核。
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="submit"
                    disabled={
                      busy ||
                      (!request.trim() &&
                        !url.trim() &&
                        !selected.length &&
                        !activeCase &&
                        tab !== 'cases')
                    }
                  >
                    {run.isPending ? '正在处理…' : tab === 'notice' ? '分析通知' : '交给校园助手'}
                  </Button>
                  {run.isPending && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={stop.isPending}
                      onClick={() => stop.mutate()}
                    >
                      停止处理
                    </Button>
                  )}
                </div>
              </form>
            </Card>
            {run.data && (
              <Results
                result={run.data}
                busy={busy}
                applied={apply.data}
                approve={(id) => apply.mutate(id)}
                openSource={openSource}
                navigate={navigate}
              />
            )}
            {!run.data && !run.isPending && tab === 'guide' && sourceList.length > 0 && (
              <Card variant="surface" className="grid gap-2">
                <h2 className="font-semibold">最近导入的通知</h2>
                {sourceList.slice(0, 3).map((item) => (
                  <div key={item.id} className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className="wrap-anywhere text-left text-sm hover:underline"
                      onClick={() => openSource(item.id)}
                    >
                      {item.title}
                    </button>
                    {item.expired && <Badge tone="warning">已过期</Badge>}
                  </div>
                ))}
              </Card>
            )}
          </>
        )}
      </div>
      {dialog === 'profile' && profile.data && (
        <ProfileDialog
          profile={profile.data}
          close={closeDialog}
          busy={update.isPending}
          error={update.error ? errorMessage(update.error) : null}
          save={(value) =>
            update.mutate(async () => {
              await campus.saveProfile(value);
              setDialog(null);
            })
          }
        />
      )}
      {dialog === 'source' && (
        <SourcePreview
          value={source.data}
          close={closeDialog}
          edit={() => {
            update.reset();
            setDialog('edit');
          }}
        />
      )}
      {(dialog === 'paste' || dialog === 'edit') && profile.data && (
        <SourceDialog
          profile={profile.data}
          value={dialog === 'edit' ? source.data : undefined}
          close={closeDialog}
          busy={update.isPending}
          remoteError={update.error ? errorMessage(update.error) : undefined}
          paste={(value) => update.mutate(() => saveSource(() => campus.addText(value)))}
          save={(value) =>
            update.mutate(async () => {
              await campus.reviseSource(value);
              setDialog('source');
            })
          }
        />
      )}
    </section>
  );
}

export const campusAssistantView = defineView({
  pages: {
    campusAssistant: { component: CampusAssistantView, nav: { label: '校园办事', icon: School } },
  },
});
