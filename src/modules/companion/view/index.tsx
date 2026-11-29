import { useState } from 'react';
import { useMutation, useQuery, type QueryClient } from '@tanstack/react-query';
import {
  BellOff,
  CalendarDays,
  Check,
  ChevronDown,
  Droplet,
  EyeOff,
  ListTodo,
  Settings,
  Sparkles,
} from 'lucide-react';
import {
  createClient,
  errorMessage,
  subscribe,
  type Bridge,
} from '../../../core/protocol/contract';
import { isAgentWorkTerminal, type AgentWork } from '../../../core/protocol/agent-work';
import { Button } from '../../../ui/button';
import { ErrorText } from '../../../ui/error-text';
import { todoTimeLabel } from '../../todo/contract';
import { companionContract, type CompanionSnapshot, type CompanionTarget } from '../contract';
import { CompanionSettings } from './settings';
import { CarePanel } from './care-panel';
import type { CareAction } from '../care-contract';
import { petNames } from './pet-art';
import { PetStage } from './pet-stage';
import { petScene } from './pet-scene';
import type { PetCue } from './pet-animation';

declare global {
  interface Window {
    delaCompanion?: Bridge;
  }
}

const client = createClient(companionContract, window.delaCompanion);
const key = ['companion', 'state'] as const;
const beijingClock = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});
const recentClock = new Intl.DateTimeFormat('zh-CN', {
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function connectCompanion(clientCache: QueryClient): void {
  subscribe(companionContract, window.delaCompanion, 'update', (state) =>
    clientCache.setQueryData(key, state),
  );
}

export function CompanionView({ client: clientCache }: { client: QueryClient }) {
  const query = useQuery({ queryKey: key, queryFn: () => client.state() });
  const scope = query.data?.contributionScope;
  const careKey = ['companion', 'care', scope] as const;
  const care = useQuery({
    queryKey: careKey,
    queryFn: () => client.care(),
    enabled: !!scope && !!query.data?.visible,
    retry: false,
    refetchInterval: (result) =>
      result.state.status === 'success' && query.data?.expanded ? 30_000 : false,
  });
  const balance = useQuery({
    queryKey: ['companion', 'contribution', scope],
    queryFn: () => client.contribution(),
    enabled: !!scope && !!query.data?.expanded && care.isError,
    retry: false,
  });
  const [tab, setTab] = useState<'today' | 'work' | 'care' | 'settings'>('today');
  const [reward, setReward] = useState<PetCue>();
  const action = useMutation({
    mutationFn: (operation: () => Promise<CompanionSnapshot | undefined>) => operation(),
    onSuccess: (result) => {
      if (result) clientCache.setQueryData(key, result);
    },
  });
  const value = query.data;
  const run = action.mutate;
  const error = action.error ?? query.error;
  if (!value)
    return (
      <main aria-label="桌面伙伴">
        {error ? <ErrorText>{errorMessage(error)}</ErrorText> : <p role="status">正在打开伙伴…</p>}
      </main>
    );
  const navigate = (target: CompanionTarget) => run(() => client.navigate(target));
  const setPanel = (expanded: boolean) => run(() => client.panel(expanded));
  const expanded = value.expanded;
  const points = care.data?.balance ?? balance.data;
  const refreshCare = () => {
    if (scope) void care.refetch();
  };
  const openCare = () => {
    setTab('care');
    refreshCare();
  };
  const applyCare = async (input: CareAction) => {
    const result = await client.careAction(input);
    clientCache.setQueryData(careKey, { ...result, cue: null });
    if (result.cue)
      setReward({
        id: input.requestId,
        kind: result.cue,
        page: 'care',
        text:
          result.cue === 'feed'
            ? '谢谢这份点心'
            : result.cue === 'toy'
              ? '纸鸢飞起来啦'
              : '玩得好开心',
      });
    return result;
  };
  const sections = [
    { id: 'today', label: '今天' },
    { id: 'work', label: 'AI 工作' },
    { id: 'care', label: '养成' },
    { id: 'settings', label: '设置' },
  ] as const;
  return (
    <main
      className={expanded ? 'companion-panel' : 'companion-compact'}
      aria-label="Dela 桌面伙伴"
      onKeyDown={(event) => {
        if (
          expanded &&
          event.key === 'Escape' &&
          !event.defaultPrevented &&
          !(event.target instanceof Element && event.target.closest('[role=alertdialog]'))
        )
          setPanel(false);
      }}
    >
      <header className="companion-masthead">
        <PetStage
          pet={value.prefs.pet}
          outfit={care.data?.outfits}
          expanded={expanded}
          visible={value.visible}
          scene={petScene(value, query.dataUpdatedAt, reward, care.data)}
          onOpen={(page) => {
            setTab(page);
            if (!expanded) setPanel(true);
          }}
          onDrag={(phase) =>
            void client
              .drag(phase)
              .catch((error: unknown) => console.error('无法移动桌面伙伴', error))
          }
        />
        {expanded && (
          <div className="companion-identity">
            <div className="companion-drag" title="拖动面板" />
            <div className="flex gap-0.5">
              <Button
                size="icon-sm"
                variant="ghost"
                aria-pressed={value.prefs.quiet}
                aria-label="免打扰"
                title={value.prefs.quiet ? '关闭免打扰' : '开启免打扰'}
                disabled={action.isPending}
                onClick={() => run(() => client.prefs({ quiet: !value.prefs.quiet }))}
              >
                <BellOff size={15} />
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="收起面板"
                onClick={() => setPanel(false)}
              >
                <ChevronDown size={15} />
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="隐藏桌面伙伴"
                onClick={() => run(() => client.hide())}
              >
                <EyeOff size={15} />
              </Button>
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-semibold">{petNames[value.prefs.pet]}</h1>
              <p className="text-xs text-ink-2">
                Lv.{care.data?.level ?? value.growth.level} {care.data?.rank ?? '初见'}
              </p>
              <Button size="sm" variant="ghost" onClick={() => navigate({ page: 'qa' })}>
                {typeof points === 'number' ? '贡献值 ' + points : '校园答疑'}
              </Button>
            </div>
          </div>
        )}
      </header>
      {expanded && (
        <>
          <nav className="flex gap-1 border-b border-line px-3 py-1.5" aria-label="伙伴面板">
            {sections.map(({ id, label }) => (
              <Button
                key={id}
                size="sm"
                aria-pressed={tab === id}
                variant={tab === id ? 'outline' : 'ghost'}
                onClick={() => (id === 'care' ? openCare() : setTab(id))}
              >
                {id === 'settings' && <Settings size={13} />}
                {label}
              </Button>
            ))}
          </nav>
          <div className="companion-scroll min-h-0 grow overflow-y-auto px-3 py-3 text-sm">
            <div className="grid gap-4">
              {error && <ErrorText>{errorMessage(error)}</ErrorText>}
              {tab === 'today' && (
                <Today
                  value={value}
                  pending={action.isPending}
                  navigate={navigate}
                  respond={(key, action) => run(() => client.notice({ key, action }))}
                  done={(id) => run(() => client.done(id))}
                  care={openCare}
                />
              )}
              {tab === 'work' && <Work work={value.work} navigate={navigate} />}
              {tab === 'care' && (
                <CarePanel
                  key={scope ?? 'local'}
                  state={care.data}
                  loadedAt={care.dataUpdatedAt}
                  loading={!!scope && care.isPending}
                  problem={care.error}
                  local={value}
                  connect={() => navigate({ page: 'qa' })}
                  retry={refreshCare}
                  apply={applyCare}
                />
              )}
              {tab === 'settings' && (
                <>
                  <CompanionSettings
                    prefs={value.prefs}
                    openAtLogin={value.openAtLogin}
                    pending={action.isPending}
                    save={(prefs) => run(() => client.prefs(prefs))}
                    login={(enabled) => run(() => client.login(enabled))}
                    recenter={() => run(() => client.resetPosition())}
                  />
                  <section className="grid gap-2 border-t border-line pt-3">
                    <h2 className="font-semibold">养成试用</h2>
                    <p className="text-xs text-ink-2">
                      经验 {value.growth.experience} · 心情 {value.growth.mood} · 饱食{' '}
                      {value.growth.hunger} · 精力 {value.growth.energy} · 亲密{' '}
                      {value.growth.affection}
                    </p>
                    <p className="text-xs text-ink-2">本机试用贡献值 {value.trialBalance}</p>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={value.trialClaimed || action.isPending}
                      onClick={() =>
                        run(async () => {
                          const result = await client.trial();
                          setReward({
                            id: 'trial:' + Date.now(),
                            kind: 'reward',
                            text: '我们又成长啦',
                            page: 'settings',
                          });
                          return result;
                        })
                      }
                    >
                      {value.trialClaimed ? '已领取试用贡献值' : '领取 30 试用贡献值'}
                    </Button>
                  </section>
                </>
              )}
            </div>
          </div>
        </>
      )}
      {!expanded && error && (
        <span className="sr-only" role="alert">
          {errorMessage(error)}
        </span>
      )}
    </main>
  );
}

function Today({
  value,
  pending,
  navigate,
  respond,
  done,
  care,
}: {
  value: CompanionSnapshot;
  pending: boolean;
  navigate: (target: CompanionTarget) => void;
  respond: (key: string, action: 'done' | 'later' | 'dismiss') => void;
  done: (id: string) => void;
  care: () => void;
}) {
  const { next, notices, todo, today } = value;
  return (
    <>
      {!!notices.length && (
        <section className="grid gap-2" aria-label="提醒">
          {notices.map(({ key, kind, title, targetId, detail }) => (
            <div key={key} className="grid gap-2 rounded-control border border-line bg-inset p-2.5">
              <p className="font-semibold">{title}</p>
              <p className="wrap-anywhere text-xs text-ink-2">{detail}</p>
              <div className="flex flex-wrap gap-1">
                {kind === 'course' && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate({ page: 'sysuTimetable' })}
                  >
                    查看课表
                  </Button>
                )}
                {kind === 'todo' && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate({ page: 'todo', todoId: targetId })}
                  >
                    打开待办
                  </Button>
                )}
                {(kind === 'rest' || kind === 'water') && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={pending}
                      onClick={() => respond(key, 'done')}
                    >
                      {kind === 'rest' ? '开始休息' : '喝过水了'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={pending}
                      onClick={() => respond(key, 'later')}
                    >
                      10 分钟后再提醒
                    </Button>
                  </>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={pending}
                  onClick={() => respond(key, 'dismiss')}
                >
                  关闭提醒
                </Button>
              </div>
            </div>
          ))}
        </section>
      )}
      <section className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-semibold">
            <CalendarDays size={15} /> 下一节课
          </h2>
          <Button variant="ghost" size="sm" onClick={() => navigate({ page: 'sysuTimetable' })}>
            打开课表
          </Button>
        </div>
        {next ? (
          <p className="wrap-anywhere">
            {next.title}{' '}
            <span className="text-xs text-ink-2">
              {new Date(next.startAt).toLocaleDateString('zh-CN', {
                timeZone: 'Asia/Shanghai',
                month: 'numeric',
                day: 'numeric',
              })}{' '}
              {beijingClock.format(new Date(next.startAt))}
              {'–' + beijingClock.format(new Date(next.endAt))}
              {next.location && ' · ' + next.location}
            </span>
          </p>
        ) : (
          <p className="text-xs text-ink-2">未来两周暂无已导入课程。</p>
        )}
        {!!today.length && (
          <details className="text-xs">
            <summary className="cursor-pointer">今天 {today.length} 节课（北京时间）</summary>
            <ul className="grid gap-1 pt-1">
              {today.map((item) => (
                <li key={item.id} className="wrap-anywhere">
                  {beijingClock.format(new Date(item.startAt))}–
                  {beijingClock.format(new Date(item.endAt))} · {item.title}
                  {item.location && ' · ' + item.location}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>
      <section className="grid gap-2 border-t border-line pt-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-semibold">
            <ListTodo size={15} /> 待办
          </h2>
          <Button variant="ghost" size="sm" onClick={() => navigate({ page: 'todo' })}>
            打开待办
          </Button>
        </div>
        <p className="text-xs text-ink-2">
          今日 {todo.today} · 已逾期 {todo.overdue} · 今日已完成 {todo.completed}
        </p>
        {!!todo.items.length && (
          <ul className="grid gap-1">
            {todo.items.map((item) => (
              <li key={item.id} className="flex min-w-0 items-center gap-1">
                <button
                  type="button"
                  className="min-w-0 grow rounded-control py-1 text-left hover:bg-hover"
                  onClick={() => navigate({ page: 'todo', todoId: item.id })}
                >
                  <span className="block truncate">{item.title}</span>
                  <span className="block text-xs text-ink-2">{todoTimeLabel(item.time)}</span>
                </button>
                {item.source === 'personal' && (
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={'完成 ' + item.title}
                    title="标记为完成"
                    disabled={pending}
                    onClick={() => done(item.id)}
                  >
                    <Check size={16} />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="flex flex-wrap gap-x-3 gap-y-1 border-t border-line pt-3 text-xs text-ink-2">
        <span>连续活跃 {value.activeMinutes} 分钟</span>
        {value.prefs.waterEnabled && (
          <span className="inline-flex items-center gap-1">
            <Droplet size={13} />
            {value.waterMinutesLeft
              ? `喝水提醒还有 ${value.waterMinutesLeft} 分钟`
              : '喝水时间到了'}
          </span>
        )}
        {value.prefs.quiet && <span>免打扰已开启</span>}
      </section>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={() => navigate({ page: 'chat', projectId: null })}
        >
          打开 AI 对话
        </Button>
        <Button size="sm" variant="outline" onClick={() => navigate({ page: 'community' })}>
          打开逸友区
        </Button>
        <Button size="sm" variant="outline" onClick={care}>
          喂食与玩耍
        </Button>
      </div>
    </>
  );
}

function Work({
  work,
  navigate,
}: {
  work: AgentWork[];
  navigate: (target: CompanionTarget) => void;
}) {
  const active = work.filter((item) => !isAgentWorkTerminal(item));
  const completed = work.filter(({ status }) => status === 'completed').slice(0, 6);
  const failed = work
    .filter(({ status }) => status === 'failed' || status === 'cancelled')
    .slice(0, 6);
  const groups = [
    { name: '正在处理', rows: active, empty: '没有正在工作的助手。' },
    { name: '最近完成', rows: completed, empty: '暂无已完成的工作。' },
    { name: '失败与中断', rows: failed, empty: '暂无失败或中断的工作。' },
  ];
  return groups.map(({ name, rows, empty }) => (
    <section key={name} className="grid gap-2">
      <h2 className="flex items-center gap-2 font-semibold">
        <Sparkles size={14} /> {name}
      </h2>
      {rows.length ? (
        <ul className="grid gap-1">
          {rows.map((row) => (
            <li key={row.taskId}>
              <button
                type="button"
                className="grid w-full gap-1 rounded-control border border-line p-2 text-left hover:bg-hover"
                onClick={() =>
                  navigate({ page: 'chat', projectId: row.projectId, sessionId: row.sessionId })
                }
              >
                <span className="wrap-anywhere font-medium">{row.taskTitle}</span>
                <span className="text-xs text-ink-2">
                  {row.agentName} · {row.message} · {recentClock.format(new Date(row.timestamp))}
                </span>
                {row.progress !== undefined && (
                  <progress value={row.progress} max={100} aria-label="实际工作进度" />
                )}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-ink-2">{empty}</p>
      )}
    </section>
  ));
}
