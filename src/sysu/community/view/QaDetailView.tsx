import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Flag } from 'lucide-react';
import type { QaAnswer, QaDetail, QaNote, QaTarget, QaWrite } from '../qa-contract';
import { Alert } from '../../../ui/alert';
import { Button } from '../../../ui/button';
import { Card } from '../../../ui/card';
import {
  ConfirmDialog,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../../ui/dialog';
import {
  Select as ReasonSelect,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../../ui/select';
import { Textarea } from '../../../ui/textarea';
import { errorMessage } from '../../../core/protocol/contract';
import { showToast } from '../../../ui/toast';
import { communityClient } from './client';
import { AuthorLine } from './Achievement';
import { QaImagePicker, qaImagePayload } from './QaImagePicker';
import { QaImages } from './QaImages';

export const qaDate = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });
type Compose =
  | { kind: 'answer' }
  | { kind: 'edit'; answer: QaAnswer }
  | { kind: 'note'; answerId?: string; reply?: QaNote }
  | { kind: 'report'; type: QaTarget; id: string };
const composeLabels = {
  answer: '写回答',
  edit: '编辑回答',
  note: '追问或补充',
  report: '举报内容',
};
const contentLabels = { question: '问题', answer: '回答', note: '补充' };
const reportOptions = [
  ['spam', '垃圾或重复内容'],
  ['abuse', '骚扰或不当内容'],
  ['privacy', '泄露个人信息'],
  ['other', '其他原因'],
] as const;
type ReportReason = (typeof reportOptions)[number][0];

function ComposeDialog({
  selection,
  questionId,
  close,
  complete,
}: {
  selection: Compose;
  questionId: string;
  close(): void;
  complete(): void;
}) {
  const [body, setBody] = useState(selection.kind === 'edit' ? selection.answer.body : '');
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [reason, setReason] = useState<ReportReason>('spam');
  const [files, setFiles] = useState<File[]>([]);
  const mutation = useMutation({
    mutationFn: async () => {
      switch (selection.kind) {
        case 'answer':
          return communityClient.qaWrite({
            action: 'answer',
            id: questionId,
            requestId,
            body,
            attachments: await qaImagePayload(files),
          });
        case 'edit':
          return communityClient.qaWrite({ action: 'editAnswer', id: selection.answer.id, body });
        case 'note':
          return communityClient.qaWrite({
            action: 'note',
            id: questionId,
            answerId: selection.answerId,
            replyToId: selection.reply?.id,
            requestId,
            body,
          });
        case 'report':
          return communityClient.qaWrite({
            action: 'report',
            targetType: selection.type,
            targetId: selection.id,
            reason,
            details: body,
          });
      }
    },
    onSuccess: () => {
      if (selection.kind === 'report') showToast({ variant: 'success', title: '举报已提交' });
      complete();
    },
  });
  const report = selection.kind === 'report';
  const reply = selection.kind === 'note' ? selection.reply : undefined;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !mutation.isPending) close();
      }}
    >
      <DialogContent size="lg" scroll aria-busy={mutation.isPending}>
        <DialogHeader>
          <DialogTitle>{reply ? '回复追问或补充' : composeLabels[selection.kind]}</DialogTitle>
          <DialogClose disabled={mutation.isPending} />
        </DialogHeader>
        <DialogDescription>
          {report
            ? '举报说明仅供社区管理员审核。'
            : selection.kind === 'answer'
              ? '回答和附图将公开展示，请确保你有权分享。'
              : '内容将公开显示在这个问题下方。'}
        </DialogDescription>
        <form
          noValidate
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!mutation.isPending && (report || body.trim())) mutation.mutate();
          }}
        >
          {report && (
            <div className="grid gap-1 text-sm">
              <label htmlFor="qa-report-reason">举报原因</label>
              <ReasonSelect
                value={reason}
                onValueChange={(value: ReportReason) => setReason(value)}
                disabled={mutation.isPending}
              >
                <SelectTrigger id="qa-report-reason">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {reportOptions.map(([key, label]) => (
                    <SelectItem key={key} value={key}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </ReasonSelect>
            </div>
          )}
          {reply && (
            <blockquote className="grid gap-1 rounded-control border-l-2 border-line bg-inset p-3 text-sm wrap-anywhere">
              <span className="font-medium">回复 {reply.author.nickname}</span>
              <p className="line-clamp-3 whitespace-pre-wrap text-ink-3">{reply.body}</p>
            </blockquote>
          )}
          <label className="grid gap-1 text-sm">
            {report ? '说明（选填）' : '内容'}
            <Textarea
              className="resize-none"
              rows={5}
              value={body}
              maxLength={report ? 600 : selection.kind === 'note' ? 1500 : 8000}
              disabled={mutation.isPending}
              onChange={(e) => {
                setBody(e.target.value);
                setRequestId(crypto.randomUUID());
              }}
            />
          </label>
          {selection.kind === 'answer' && (
            <QaImagePicker
              label="回答附图（选填）"
              files={files}
              disabled={mutation.isPending}
              onChange={(chosen) => {
                setFiles(chosen);
                setRequestId(crypto.randomUUID());
              }}
            />
          )}
          {mutation.error && <Alert role="alert">{errorMessage(mutation.error)}</Alert>}
          <DialogFooter>
            <Button variant="ghost" disabled={mutation.isPending} onClick={close}>
              取消
            </Button>
            <Button type="submit" disabled={mutation.isPending || (!report && !body.trim())}>
              {report
                ? '提交举报'
                : selection.kind === 'edit'
                  ? '保存回答'
                  : reply
                    ? '发送回复'
                    : '发表'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Notes({
  notes,
  viewer,
  reply,
  remove,
  report,
}: {
  notes: QaNote[];
  viewer?: string;
  reply(note: QaNote): void;
  remove(note: QaNote): void;
  report(note: QaNote): void;
}) {
  if (!notes.length) return null;
  const authors = new Map(notes.map(({ id, author }) => [id, author.nickname]));
  return (
    <ul className="space-y-2 border-l border-line pl-3">
      {notes.map((note) => (
        <li key={note.id} className="grid gap-1">
          <div className="flex flex-wrap items-center gap-x-2 text-xs text-ink-3">
            <AuthorLine author={note.author} />
            <time dateTime={note.createdAt}>{qaDate.format(new Date(note.createdAt))}</time>
            <Button
              size="sm"
              variant="ghost"
              aria-label={'回复 ' + note.author.nickname + ' 的补充'}
              onClick={() => reply(note)}
            >
              回复
            </Button>
            {viewer === note.author.id ? (
              <Button size="sm" variant="ghost" onClick={() => remove(note)}>
                删除补充
              </Button>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => report(note)}>
                举报补充
              </Button>
            )}
          </div>
          <p className="text-sm whitespace-pre-wrap wrap-anywhere">
            {note.replyToId && (
              <span className="mr-2 font-medium text-ink-3">
                回复 {authors.get(note.replyToId) ?? '同学'}
              </span>
            )}
            {note.body}
          </p>
        </li>
      ))}
    </ul>
  );
}

export function QaDetailView({
  data,
  origin,
  answers,
  viewer,
  canWrite,
  connect,
  edit,
  deleted,
  refresh,
  more,
  loadingMore,
}: {
  data: QaDetail;
  origin: string;
  answers: QaAnswer[];
  viewer?: string;
  canWrite: boolean;
  connect(): void;
  edit(): void;
  deleted(): void;
  refresh(): void;
  more?: () => void;
  loadingMore: boolean;
}) {
  const [compose, setCompose] = useState<Compose>();
  const [confirm, setConfirm] = useState<Extract<QaWrite, { action: 'remove' | 'accept' }>>();
  const mutation = useMutation({
    mutationFn: communityClient.qaWrite,
    onSuccess: (_result, request) => {
      setConfirm(undefined);
      if (request.action === 'remove' && request.targetType === 'question') deleted();
      refresh();
    },
  });
  const download = useMutation({
    mutationFn: communityClient.download,
    onSuccess: (saved) => {
      if (saved) showToast({ variant: 'success', title: '图片已保存' });
    },
  });
  const complain = (type: QaTarget, id: string) => {
    if (canWrite) setCompose({ kind: 'report', type, id });
    else connect();
  };
  const begin = (selection: Compose) => {
    if (canWrite) setCompose(selection);
    else connect();
  };
  const remove = (targetType: QaTarget, id: string) => {
    mutation.reset();
    setConfirm({ action: 'remove', targetType, id });
  };
  const mark = (id: string | null) => {
    if (!canWrite) {
      connect();
      return;
    }
    const next = { action: 'accept', id: data.id, answerId: id } as const;
    if (data.acceptedAnswerId) {
      mutation.reset();
      setConfirm(next);
    } else mutation.mutate(next);
  };
  const notes = (list: QaNote[], answerId?: string) => (
    <Notes
      notes={list}
      viewer={viewer}
      reply={(note) => begin({ kind: 'note', answerId, reply: note })}
      remove={(note) => remove('note', note.id)}
      report={(note) => complain('note', note.id)}
    />
  );
  const images = { origin, saving: download.isPending, save: download.mutate };
  const error = mutation.error ?? download.error;
  return (
    <div className="grid gap-4">
      <Card variant="surface" className="grid gap-3">
        <p className="text-xs text-ink-3">
          {data.course.subject} / {data.course.name}
        </p>
        <h2 className="text-lg font-semibold wrap-anywhere">{data.title}</h2>
        <p className="text-sm whitespace-pre-wrap wrap-anywhere">{data.body}</p>
        <div className="flex flex-wrap items-center gap-2 text-xs text-ink-3">
          <AuthorLine author={data.author} />
          <time dateTime={data.createdAt}>{qaDate.format(new Date(data.createdAt))}</time>
          {data.tags.map((tag) => (
            <span key={tag} className="wrap-anywhere">
              #{tag}
            </span>
          ))}
        </div>
        <QaImages files={data.attachments} {...images} />
        {notes(data.notes)}
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => begin({ kind: 'answer' })}>写回答</Button>
          <Button variant="outline" onClick={() => begin({ kind: 'note' })}>
            追问或补充
          </Button>
          {viewer === data.author.id ? (
            <>
              <Button variant="ghost" onClick={canWrite ? edit : connect}>
                编辑问题
              </Button>
              <Button variant="ghost" onClick={() => remove('question', data.id)}>
                删除问题
              </Button>
            </>
          ) : (
            <Button variant="ghost" onClick={() => complain('question', data.id)}>
              <Flag />
              举报
            </Button>
          )}
        </div>
      </Card>
      {error && !confirm && <Alert role="alert">{errorMessage(error)}</Alert>}
      <h2 className="text-base font-semibold">
        回答 <span className="text-sm text-ink-3">{data.answers}</span>
      </h2>
      {!answers.length && <p className="text-sm text-ink-3">还没有回答。</p>}
      {answers.map((answer) => {
        const accepted = data.acceptedAnswerId === answer.id;
        const owned = answer.author.id === viewer;
        return (
          <Card key={answer.id} variant="surface" className="grid gap-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <AuthorLine author={answer.author} />
              <time className="text-xs text-ink-3" dateTime={answer.createdAt}>
                {qaDate.format(new Date(answer.createdAt))}
              </time>
              {accepted && (
                <span className="rounded-control bg-success-tint px-2 py-1 text-xs text-ink">
                  已采纳
                </span>
              )}
              {answer.featured && (
                <span className="rounded-control bg-inset px-2 py-1 text-xs text-ink">
                  优质回答
                </span>
              )}
            </div>
            <p className="text-sm whitespace-pre-wrap wrap-anywhere">{answer.body}</p>
            <QaImages files={answer.attachments} {...images} />
            <div className="flex flex-wrap gap-1.5">
              {(['helpful', 'like'] as const).map((kind) => (
                <Button
                  key={kind}
                  variant="outline"
                  size="sm"
                  disabled={owned || mutation.isPending}
                  aria-pressed={answer.voted.includes(kind)}
                  onClick={() => {
                    if (!canWrite) connect();
                    else
                      mutation.mutate({
                        action: 'vote',
                        id: answer.id,
                        kind,
                        active: !answer.voted.includes(kind),
                      });
                  }}
                >
                  {kind === 'helpful' ? '有帮助 ' + answer.helpful : '点赞 ' + answer.likes}
                </Button>
              ))}
              {viewer === data.author.id && !owned && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={mutation.isPending}
                  onClick={() => mark(accepted ? null : answer.id)}
                >
                  {accepted ? '取消采纳' : '采纳'}
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => begin({ kind: 'note', answerId: answer.id })}
              >
                追问或补充
              </Button>
              {owned ? (
                <>
                  <Button size="sm" variant="ghost" onClick={() => begin({ kind: 'edit', answer })}>
                    编辑回答
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => remove('answer', answer.id)}>
                    删除回答
                  </Button>
                </>
              ) : (
                <Button size="sm" variant="ghost" onClick={() => complain('answer', answer.id)}>
                  举报回答
                </Button>
              )}
            </div>
            {notes(answer.notes, answer.id)}
          </Card>
        );
      })}
      {more && (
        <Button variant="outline" disabled={loadingMore} onClick={more}>
          加载更多回答
        </Button>
      )}
      {compose && (
        <ComposeDialog
          selection={compose}
          questionId={data.id}
          close={() => setCompose(undefined)}
          complete={() => {
            setCompose(undefined);
            refresh();
          }}
        />
      )}
      {confirm && (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open && !mutation.isPending) {
              setConfirm(undefined);
            }
          }}
          title={
            confirm.action === 'remove'
              ? '删除' + contentLabels[confirm.targetType] + '？'
              : confirm.answerId
                ? '更换采纳的回答？'
                : '取消采纳？'
          }
          description={
            mutation.error
              ? errorMessage(mutation.error)
              : confirm.action === 'remove'
                ? '删除后内容将从答疑区移除，相关贡献值将撤回。'
                : '当前采纳产生的贡献值将撤回。'
          }
          confirmLabel={
            confirm.action === 'remove' ? '删除' : confirm.answerId ? '更换采纳' : '取消采纳'
          }
          onConfirm={() => mutation.mutate(confirm)}
          busy={mutation.isPending}
          destructive
        />
      )}
    </div>
  );
}
