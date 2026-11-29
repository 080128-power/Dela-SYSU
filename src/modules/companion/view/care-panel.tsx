import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Apple, Check, Coins, Gamepad2, Lock, Shirt, Sparkles } from 'lucide-react';
import { errorMessage } from '../../../core/protocol/contract';
import { Button } from '../../../ui/button';
import { ConfirmDialog } from '../../../ui/dialog';
import { ErrorText } from '../../../ui/error-text';
import type { CareAction, CareItem, CareState } from '../care-contract';
import { dailyLearningGoal, type CompanionSnapshot } from '../contract';

type Shelf = 'store' | 'bag' | 'achievements';
const shelves = [
  ['store', '商店'],
  ['bag', '背包'],
  ['achievements', '成就'],
] as const;
const kinds: Record<CareItem['kind'], string> = {
  food: '食物',
  toy: '玩具',
  decor: '装饰',
  clothing: '服装',
  background: '背景',
  animation: '动画',
  skin: '皮肤',
};
const timeFormat = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit' });
type Pending = { input: CareAction; label: string; price?: number };

export function CarePanel({
  state,
  loadedAt,
  loading,
  problem,
  local,
  connect,
  retry,
  apply,
}: {
  state?: CareState | null;
  loadedAt: number;
  loading: boolean;
  problem?: Error | null;
  local: CompanionSnapshot;
  connect(): void;
  retry(): void;
  apply(input: CareAction): Promise<CareState>;
}) {
  const [shelf, setShelf] = useState<Shelf>('store');
  const [pending, setPending] = useState<Pending>();
  const action = useMutation({
    mutationFn: apply,
    onSuccess: () => setPending(undefined),
  });
  function start(input: CareAction, label: string, price?: number) {
    action.reset();
    setPending({ input, label, price });
    if (!price) action.mutate(input);
  }
  if (!state) {
    return (
      <section className="grid gap-3 py-2" aria-label="桌宠养成">
        <h2 className="font-semibold">桌宠养成</h2>
        {loading ? (
          <p role="status" className="text-xs text-ink-2">
            正在读取养成档案
          </p>
        ) : problem ? (
          <ErrorText>{errorMessage(problem)}</ErrorText>
        ) : (
          <p className="text-xs text-ink-2">
            连接已验证的逸友区账号后，可用校园答疑贡献值兑换道具。
          </p>
        )}
        {!loading && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={connect}>
              打开校园答疑
            </Button>
            {problem && (
              <Button size="sm" variant="outline" onClick={retry}>
                重试读取
              </Button>
            )}
          </div>
        )}
        <LocalLearning local={local} />
      </section>
    );
  }
  const food = state.catalog.find(({ id }) => id === 'grain-cracker');
  const immediate = food?.quantity ? 0 : (food?.price ?? 0);
  const eligibleAgain = state.playAfter !== null && state.playAfter > loadedAt;
  const choices =
    shelf === 'bag' ? state.catalog.filter(({ quantity }) => quantity > 0) : state.catalog;
  const available = !action.isPending && !pending;
  const error = action.error;
  return (
    <div className="grid gap-4">
      <section className="grid gap-3" aria-label="照顾桌宠">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">照顾伙伴</h2>
          <span className="inline-flex items-center gap-1 text-xs text-ink-2">
            <Coins size={14} /> {state.balance} 点
          </span>
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-2">
          {[
            ['饱食', state.hunger],
            ['心情', state.mood],
            ['精力', state.energy],
            ['亲密', state.affection],
          ].map(([name, score]) => (
            <div className="rounded-control bg-inset px-2 py-1.5 text-xs" key={name}>
              <div className="flex items-center justify-between gap-1">
                <span>{name}</span>
                <span>{score}</span>
              </div>
              <progress
                className="companion-care-progress"
                aria-label={String(name)}
                value={score}
                max={100}
              />
            </div>
          ))}
        </div>
        <p className="text-xs text-ink-2">
          经验 {state.experience}
          {state.nextLevelAt === null ? ' · 已达到最高等级' : ' / ' + state.nextLevelAt}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            disabled={!food || !available || state.hunger >= 100 || state.balance < immediate}
            onClick={() =>
              start(
                { action: 'quickFeed', requestId: crypto.randomUUID(), maxPrice: immediate },
                '喂食麦香饼',
                immediate,
              )
            }
          >
            <Apple />{' '}
            {state.hunger >= 100 ? '已经吃饱' : immediate ? `喂食 · ${immediate} 点` : '喂食'}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!available}
            onClick={() => start({ action: 'play', requestId: crypto.randomUUID() }, '玩耍')}
          >
            <Gamepad2 /> 玩耍
          </Button>
          <Button size="sm" variant="ghost" disabled={action.isPending} onClick={retry}>
            刷新
          </Button>
        </div>
        {eligibleAgain && (
          <p className="text-xs text-ink-2">
            下一次可在 {timeFormat.format(new Date(state.playAfter!))} 玩耍。
          </p>
        )}
        {problem && <ErrorText>{errorMessage(problem)}</ErrorText>}
        {error && !pending?.price && (
          <div className="grid gap-2">
            <ErrorText>{errorMessage(error)}</ErrorText>
            <div className="flex gap-2">
              {pending && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => action.mutate(pending.input)}
                  disabled={action.isPending}
                >
                  重试操作
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                disabled={action.isPending}
                onClick={() => {
                  setPending(undefined);
                  action.reset();
                }}
              >
                关闭提示
              </Button>
            </div>
          </div>
        )}
      </section>
      <section className="grid gap-3 border-t border-line pt-3">
        <nav className="flex gap-1" aria-label="养成内容">
          {shelves.map(([id, name]) => (
            <Button
              key={id}
              size="sm"
              variant={shelf === id ? 'secondary' : 'ghost'}
              aria-pressed={shelf === id}
              onClick={() => setShelf(id)}
            >
              {name}
            </Button>
          ))}
        </nav>
        {shelf === 'achievements' ? (
          <ul className="grid gap-2">
            {state.achievements.map((award) => (
              <li
                key={award.id}
                className="flex items-start gap-2 rounded-control border border-line p-2"
              >
                {award.achieved ? <Check size={15} /> : <Lock size={15} />}
                <div className="min-w-0">
                  <p className="text-xs font-semibold">
                    {award.name} · {award.achieved ? '已达成' : '待达成'}
                  </p>
                  <p className="text-xs text-ink-2">{award.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : choices.length ? (
          <ul className="grid gap-2">
            {choices.map((item) => (
              <CareItemRow
                key={item.id}
                item={item}
                shelf={shelf}
                state={state}
                active={available}
                start={start}
              />
            ))}
          </ul>
        ) : (
          <p className="text-xs text-ink-2">背包还没有道具。可以去商店看看。</p>
        )}
        {shelf === 'achievements' && <LocalLearning local={local} />}
      </section>
      {pending?.price ? (
        <ConfirmDialog
          open
          busy={action.isPending}
          onOpenChange={(open) => {
            if (!open && !action.isPending) {
              setPending(undefined);
              action.reset();
            }
          }}
          title={pending.label}
          description={
            error ? errorMessage(error) : `将从正式贡献值账户扣除最多 ${pending.price} 点。`
          }
          confirmLabel={error ? '重试操作' : '确认扣除'}
          onConfirm={() => action.mutate(pending.input)}
        />
      ) : null}
    </div>
  );
}

function CareItemRow({
  item,
  shelf,
  state,
  active,
  start,
}: {
  item: CareItem;
  shelf: 'store' | 'bag';
  state: CareState;
  active: boolean;
  start(input: CareAction, label: string, price?: number): void;
}) {
  const slot = item.kind === 'food' || item.kind === 'toy' ? undefined : item.kind;
  const on = !!slot && state.outfits[slot] === item.id;
  const locked = shelf === 'store' && state.level < item.level;
  const owned = item.kind !== 'food' && item.quantity > 0;
  const Icon =
    item.kind === 'food'
      ? Apple
      : item.kind === 'toy'
        ? Gamepad2
        : item.kind === 'clothing'
          ? Shirt
          : Sparkles;
  return (
    <li className="flex items-start justify-between gap-2 rounded-control border border-line p-2">
      <div className="flex min-w-0 items-start gap-2">
        <Icon size={15} aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-xs font-semibold wrap-anywhere">{item.name}</p>
          <p className="text-xs text-ink-2 wrap-anywhere">
            {kinds[item.kind]} · {item.detail}
          </p>
          <p className="text-xs text-ink-2">
            {shelf === 'store' ? `Lv.${item.level} · ${item.price} 点` : `在背包 ×${item.quantity}`}
            {on && ' · 已装备'}
          </p>
        </div>
      </div>
      {shelf === 'store' ? (
        <Button
          size="sm"
          variant="outline"
          disabled={!active || locked || owned || state.balance < item.price}
          aria-label={`兑换${item.name}`}
          onClick={() =>
            start(
              {
                action: 'buy',
                itemId: item.id,
                requestId: crypto.randomUUID(),
                maxPrice: item.price,
              },
              '兑换' + item.name,
              item.price,
            )
          }
        >
          {owned ? '已拥有' : locked ? '待解锁' : '兑换'}
        </Button>
      ) : item.kind === 'food' ? (
        <Button
          size="sm"
          variant="outline"
          disabled={!active || state.hunger >= 100}
          aria-label={`使用${item.name}`}
          onClick={() =>
            start(
              { action: 'feed', itemId: item.id, requestId: crypto.randomUUID() },
              '喂食' + item.name,
            )
          }
        >
          喂食
        </Button>
      ) : item.kind === 'toy' ? (
        <Button
          size="sm"
          variant="outline"
          disabled={!active}
          aria-label={`使用${item.name}`}
          onClick={() =>
            start(
              { action: 'play', itemId: item.id, requestId: crypto.randomUUID() },
              '玩' + item.name,
            )
          }
        >
          玩耍
        </Button>
      ) : (
        <Button
          size="sm"
          variant="outline"
          disabled={!active}
          aria-label={(on ? '卸下' : '装备') + item.name}
          onClick={() => {
            const requestId = crypto.randomUUID();
            if (on && slot) start({ action: 'unequip', slot, requestId }, '卸下' + item.name);
            else start({ action: 'equip', itemId: item.id, requestId }, '装备' + item.name);
          }}
        >
          {on ? '卸下' : '装备'}
        </Button>
      )}
    </li>
  );
}

function LocalLearning({ local }: { local: CompanionSnapshot }) {
  const { tasks, experience } = dailyLearningGoal;
  const completed = Math.min(tasks, local.todo.completed);
  return (
    <section
      className="grid gap-1 rounded-control bg-inset p-2 text-xs text-ink-2"
      aria-label="本机学习成就"
    >
      <h3 className="font-semibold text-ink">本机学习成就</h3>
      <p>
        本机经验 {local.growth.experience} · 今日完成 {completed} / {tasks} 件待办
      </p>
      {completed === tasks && <p>今日学习目标已达成，获得 {experience} 点本机经验。</p>}
    </section>
  );
}
