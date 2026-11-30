import { useState } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Coins, MessageSquare, Plus, Search, Settings, X } from 'lucide-react';
import type { Navigate } from '../../../app/module';
import { errorMessage } from '../../../core/protocol/contract';
import { Alert } from '../../../ui/alert';
import { Button } from '../../../ui/button';
import { Card } from '../../../ui/card';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../../../ui/dialog';
import { EmptyState } from '../../../ui/empty-state';
import { Input } from '../../../ui/input';
import {
  Select as FilterSelect,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../../ui/select';
import { showToast } from '../../../ui/toast';
import type { CommunityState } from '../contract';
import type { QaFilters } from '../qa-contract';
import { communityClient } from './client';
import { ConnectionDialog } from './ConnectionDialog';
import { AuthorLine } from './Achievement';
import { QaDetailView, qaDate } from './QaDetailView';
import { QaQuestionDialog } from './QaQuestionDialog';

const identityKey = ['sysu-community', 'state'];
const qaKey = ['sysu-community', 'qa'];
const orders = [
  ['new', '最新问题'],
  ['unanswered', '待回答'],
  ['quality', '有优质回答'],
] as const;
type Order = (typeof orders)[number][0];

export function QaView({
  target,
  navigate,
}: {
  target: { questionId?: string };
  navigate: Navigate;
}) {
  const [search, setSearch] = useState('');
  const [tag, setTag] = useState('');
  const [filters, setFilters] = useState<QaFilters>({ order: 'new' });
  const [modal, setModal] = useState<'connection' | 'publish' | 'edit' | 'wallet'>();
  const client = useQueryClient();
  const identity = useQuery({
    queryKey: identityKey,
    queryFn: () => communityClient.state(),
    retry: false,
  });
  const state = identity.data;
  const origin = state?.serverUrl;
  const viewer = state?.identity?.id;
  const canWrite = !!viewer && state?.identity?.email === state?.localMailAddress;
  const catalog = useQuery({
    queryKey: [...qaKey, 'categories', origin],
    queryFn: () => communityClient.qaCategories(),
    enabled: !!origin,
    retry: false,
  });
  const list = useInfiniteQuery({
    queryKey: [...qaKey, 'list', origin, filters],
    queryFn: ({ pageParam }) => communityClient.qaList({ ...filters, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (page) => page.nextOffset ?? undefined,
    enabled: !!catalog.data && !target.questionId,
    retry: false,
  });
  const thread = useInfiniteQuery({
    queryKey: [...qaKey, 'question', origin, viewer, target.questionId],
    queryFn: ({ pageParam }) =>
      communityClient.qaRead({ id: target.questionId!, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (page) => page.nextOffset ?? undefined,
    enabled: !!catalog.data && !!target.questionId,
    retry: false,
  });
  const wallet = useInfiniteQuery({
    queryKey: [...qaKey, 'wallet', origin, viewer],
    queryFn: ({ pageParam }) => communityClient.qaWallet(pageParam),
    initialPageParam: 0,
    getNextPageParam: (page) => page.nextOffset ?? undefined,
    enabled: !!catalog.data && !!viewer,
    retry: false,
  });
  const refresh = () => {
    void client.invalidateQueries({ queryKey: ['sysu-community'] });
  };
  const stateChanged = (next: CommunityState) => {
    client.setQueryData(identityKey, next);
    refresh();
  };
  const connect = () => setModal('connection');
  const first = target.questionId ? thread.data?.pages[0] : list.data?.pages[0];
  const question = thread.data?.pages[0];
  const items = list.data?.pages.flatMap((page) => page.items) ?? [];
  const answers = thread.data?.pages.flatMap((page) => page.items) ?? [];
  const account = wallet.data?.pages[0];
  const transactions = wallet.data?.pages.flatMap((page) => page.transactions) ?? [];
  const error =
    identity.error ??
    state?.connectionError ??
    catalog.error ??
    (target.questionId ? thread.error : list.error);
  const loading =
    identity.isPending ||
    (!!origin && catalog.isPending) ||
    (!!catalog.data && (target.questionId ? thread.isPending : list.isPending));
  const courses =
    catalog.data?.courses.filter(
      (course) => !filters.subjectId || course.subjectId === filters.subjectId,
    ) ?? [];
  return (
    <main className="mx-auto h-full w-full max-w-5xl space-y-5 overflow-y-auto p-6 max-md:p-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold">校园答疑</h1>
          <p className="text-sm text-ink-3">找同学讨论课程问题，分享你的解题思路。</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {viewer && (
            <Button variant="outline" onClick={() => setModal('wallet')}>
              <Coins />
              {account ? '贡献值 ' + account.balance : '贡献值账本'}
            </Button>
          )}
          <Button variant="secondary" disabled={!state} onClick={connect}>
            <Settings />
            连接与身份
          </Button>
          <Button
            disabled={!state || (!!canWrite && !catalog.data?.courses.length)}
            onClick={() => setModal(canWrite ? 'publish' : 'connection')}
          >
            <Plus />
            提问
          </Button>
        </div>
      </header>
      {target.questionId ? (
        <Button variant="ghost" onClick={() => navigate({ page: 'qa' })}>
          <ArrowLeft />
          返回问题列表
        </Button>
      ) : (
        !!catalog.data && (
          <div className="grid gap-3 border-b border-line pb-4">
            <nav className="flex flex-wrap gap-2" aria-label="问题排序">
              {orders.map(([order, label]) => (
                <Button
                  key={order}
                  size="sm"
                  variant={(filters.order ?? 'new') === order ? 'secondary' : 'ghost'}
                  aria-pressed={(filters.order ?? 'new') === order}
                  onClick={() => setFilters({ ...filters, order: order as Order })}
                >
                  {label}
                </Button>
              ))}
            </nav>
            <form
              noValidate
              className="grid gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setFilters({ ...filters, query: search.trim(), tag: tag.trim() || undefined });
              }}
            >
              <div className="flex gap-2">
                <div className="relative min-w-0 grow">
                  <Input
                    aria-label="搜索问题和回答"
                    placeholder="搜索问题和回答"
                    value={search}
                    maxLength={160}
                    className="pr-9"
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  {!!search && (
                    <Button
                      size="icon-sm"
                      aria-label="清除搜索"
                      variant="ghost"
                      className="absolute inset-y-0 right-1 my-auto"
                      onClick={(event) => {
                        setSearch('');
                        setFilters({ ...filters, query: undefined });
                        event.currentTarget.parentElement?.querySelector('input')?.focus();
                      }}
                    >
                      <X />
                    </Button>
                  )}
                </div>
                <Button variant="secondary" type="submit">
                  <Search />
                  搜索
                </Button>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <FilterSelect
                  value={filters.subjectId ?? 'all'}
                  onValueChange={(id) =>
                    setFilters({
                      ...filters,
                      subjectId: id === 'all' ? undefined : id,
                      courseId: undefined,
                    })
                  }
                >
                  <SelectTrigger aria-label="按学科筛选">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部学科</SelectItem>
                    {catalog.data.subjects.map(({ id, name }) => (
                      <SelectItem key={id} value={id}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </FilterSelect>
                <FilterSelect
                  value={filters.courseId ?? 'all'}
                  onValueChange={(id) =>
                    setFilters({ ...filters, courseId: id === 'all' ? undefined : id })
                  }
                >
                  <SelectTrigger aria-label="按课程筛选">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部课程</SelectItem>
                    {courses.map(({ id, name }) => (
                      <SelectItem key={id} value={id}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </FilterSelect>
                <Input
                  aria-label="按标签筛选"
                  placeholder="标签"
                  value={tag}
                  maxLength={30}
                  onChange={(e) => setTag(e.target.value)}
                />
              </div>
            </form>
          </div>
        )
      )}
      {error && (
        <Alert role="alert">
          <span>
            {catalog.error && errorMessage(catalog.error) === '接口不存在'
              ? '当前逸友区服务器尚未启用校园答疑。'
              : errorMessage(error)}
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              void identity.refetch();
              refresh();
            }}
          >
            重试
          </Button>
        </Alert>
      )}
      {loading && (
        <p role="status" className="text-sm text-ink-3">
          正在加载校园答疑
        </p>
      )}
      {state && !origin && <EmptyState icon={MessageSquare} title="校园答疑连接已停用" />}
      {first && !target.questionId && (
        <>
          {!items.length && <EmptyState icon={MessageSquare} title="没有符合条件的问题" />}
          {items.map((item) => (
            <Card key={item.id} variant="surface" className="grid gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-ink-3">
                <span>
                  {item.course.subject} / {item.course.name}
                </span>
                {(item.acceptedAnswerId || item.featured) && (
                  <span className="rounded-control bg-success-tint px-2 py-1 text-ink">
                    {item.acceptedAnswerId ? '已采纳' : '优质回答'}
                  </span>
                )}
              </div>
              <h2 className="text-base font-semibold">
                <button
                  type="button"
                  className="text-left wrap-anywhere hover:underline focus-visible:underline"
                  onClick={() => navigate({ page: 'qa', questionId: item.id })}
                >
                  {item.title}
                </button>
              </h2>
              <p className="text-sm text-ink-2 wrap-anywhere">{item.excerpt}</p>
              <div className="flex flex-wrap items-center gap-2 text-xs text-ink-3">
                <AuthorLine author={item.author} />
                <span>{item.answers} 个回答</span>
                <time dateTime={item.createdAt}>{qaDate.format(new Date(item.createdAt))}</time>
                {item.tags.map((value) => (
                  <Button
                    size="sm"
                    variant="ghost"
                    key={value}
                    onClick={() => {
                      setTag(value);
                      setFilters({ ...filters, tag: value });
                    }}
                  >
                    #{value}
                  </Button>
                ))}
              </div>
            </Card>
          ))}
          {list.hasNextPage && (
            <Button
              variant="outline"
              disabled={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}
            >
              加载更多问题
            </Button>
          )}
        </>
      )}
      {origin && target.questionId && question && (
        <QaDetailView
          key={question.id}
          data={question}
          origin={origin}
          answers={answers}
          viewer={viewer}
          canWrite={canWrite}
          connect={connect}
          edit={() => setModal('edit')}
          deleted={() => navigate({ page: 'qa' })}
          refresh={refresh}
          loadingMore={thread.isFetchingNextPage}
          more={thread.hasNextPage ? () => void thread.fetchNextPage() : undefined}
        />
      )}
      {modal === 'connection' && state && (
        <ConnectionDialog
          state={state}
          navigate={navigate}
          changed={stateChanged}
          close={() => setModal(undefined)}
        />
      )}
      {(modal === 'publish' || modal === 'edit') && catalog.data && (
        <QaQuestionDialog
          categories={catalog.data}
          editing={modal === 'edit' ? question : undefined}
          close={() => setModal(undefined)}
          saved={(questionId) => {
            showToast({
              variant: 'success',
              title: modal === 'edit' ? '问题已保存' : '问题已发布',
            });
            setModal(undefined);
            refresh();
            navigate({ page: 'qa', questionId });
          }}
        />
      )}
      {modal === 'wallet' && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setModal(undefined);
          }}
        >
          <DialogContent size="lg" scroll>
            <DialogHeader>
              <DialogTitle>贡献值账本</DialogTitle>
              <DialogClose />
            </DialogHeader>
            <DialogDescription>来自校园答疑的积分和撤回记录。</DialogDescription>
            <div className="mt-4 grid gap-3">
              {wallet.error && (
                <Alert role="alert">
                  {errorMessage(wallet.error)}{' '}
                  <Button variant="ghost" size="sm" onClick={() => void wallet.refetch()}>
                    重试
                  </Button>
                </Alert>
              )}
              {wallet.isPending && (
                <p role="status" className="text-sm text-ink-3">
                  正在读取贡献值
                </p>
              )}
              {account && (
                <>
                  <p className="text-xl font-semibold">余额 {account.balance}</p>
                  {!transactions.length ? (
                    <p className="text-sm text-ink-3">暂无流水。</p>
                  ) : (
                    <ul className="grid gap-2">
                      {transactions.map((entry) => (
                        <li
                          key={entry.id}
                          className="flex justify-between gap-3 border-b border-line pb-2"
                        >
                          <div className="min-w-0">
                            <p className="text-sm wrap-anywhere">{entry.description}</p>
                            <time className="text-xs text-ink-3">
                              {qaDate.format(new Date(entry.createdAt))}
                            </time>
                          </div>
                          <span className="text-sm font-medium">
                            {entry.amount > 0 ? '+' : ''}
                            {entry.amount}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
              {wallet.hasNextPage && (
                <Button
                  variant="outline"
                  disabled={wallet.isFetchingNextPage}
                  onClick={() => void wallet.fetchNextPage()}
                >
                  加载更多记录
                </Button>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </main>
  );
}
