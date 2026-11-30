import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Alert } from '../../../ui/alert';
import { Button } from '../../../ui/button';
import { Checkbox } from '../../../ui/checkbox';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../../ui/dialog';
import { Input } from '../../../ui/input';
import {
  Select as CourseSelect,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../../ui/select';
import { Textarea } from '../../../ui/textarea';
import { errorMessage } from '../../../core/protocol/contract';
import type { QaCategories, QaDetail } from '../qa-contract';
import { communityClient } from './client';
import { QaImagePicker, qaImagePayload } from './QaImagePicker';

export function QaQuestionDialog({
  editing,
  categories,
  close,
  saved,
}: {
  editing?: QaDetail;
  categories: QaCategories;
  close(): void;
  saved(id: string): void;
}) {
  const [fields, setFields] = useState({
    title: editing?.title ?? '',
    body: editing?.body ?? '',
    courseId: editing?.course.id ?? '',
    tags: editing?.tags.join('，') ?? '',
  });
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [files, setFiles] = useState<File[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const mutation = useMutation({
    mutationFn: async () => {
      const tags = fields.tags
        .split(/[,，]/)
        .map((tag) => tag.trim())
        .filter(Boolean);
      if (!fields.title.trim() || !fields.body.trim() || !fields.courseId)
        throw new Error('请填写标题、说明并选择课程');
      if (tags.length > 5 || tags.some((tag) => tag.length > 30))
        throw new Error('最多填写 5 个标签，每个不超过 30 字');
      const form = { ...fields, tags };
      if (editing) {
        await communityClient.qaWrite({ action: 'editQuestion', id: editing.id, ...form });
        return editing.id;
      }
      const attachments = await qaImagePayload(files);
      const result = await communityClient.qaWrite({
        action: 'publish',
        requestId,
        ...form,
        attachments,
        confirmedPublic: true,
      });
      if (!result.id) throw new Error('答疑服务未返回问题编号');
      return result.id;
    },
    onSuccess: saved,
  });
  const change = (patch: Partial<typeof fields>) => {
    setFields((current) => ({ ...current, ...patch }));
    setRequestId(crypto.randomUUID());
  };
  const available = categories.courses;
  const archived = editing && !available.some(({ id }) => id === editing.course.id);
  const busy = mutation.isPending;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent size="xl" scroll aria-busy={busy}>
        <DialogHeader>
          <DialogTitle>{editing ? '编辑问题' : '发布问题'}</DialogTitle>
          <DialogClose disabled={busy} />
        </DialogHeader>
        <DialogDescription>问题和附图公开展示。请说明你卡在哪一步。</DialogDescription>
        <form
          noValidate
          className="mt-4 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy && (editing || confirmed)) mutation.mutate();
          }}
        >
          {mutation.error && <Alert role="alert">{errorMessage(mutation.error)}</Alert>}
          <label className="grid gap-1 text-sm">
            标题
            <Input
              required
              maxLength={160}
              disabled={busy}
              value={fields.title}
              onChange={(e) => change({ title: e.target.value })}
            />
          </label>
          <div className="grid gap-1 text-sm">
            <label htmlFor="qa-edit-course">课程</label>
            <CourseSelect
              value={fields.courseId}
              disabled={busy}
              onValueChange={(courseId) => change({ courseId })}
            >
              <SelectTrigger id="qa-edit-course">
                <SelectValue placeholder="选择课程" />
              </SelectTrigger>
              <SelectContent>
                {archived && (
                  <SelectItem value={editing.course.id}>{editing.course.name}</SelectItem>
                )}
                {available.map(({ id, name }) => (
                  <SelectItem key={id} value={id}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </CourseSelect>
          </div>
          <label className="grid gap-1 text-sm">
            问题说明
            <Textarea
              className="resize-none"
              rows={7}
              required
              maxLength={12000}
              disabled={busy}
              value={fields.body}
              onChange={(e) => change({ body: e.target.value })}
            />
          </label>
          <label className="grid gap-1 text-sm">
            标签（逗号分隔，选填）
            <Input
              maxLength={154}
              disabled={busy}
              value={fields.tags}
              onChange={(e) => change({ tags: e.target.value })}
            />
          </label>
          {!editing && (
            <div className="space-y-2">
              <QaImagePicker
                label="问题附图（选填）"
                files={files}
                disabled={busy}
                onChange={(chosen) => {
                  setFiles(chosen);
                  setRequestId(crypto.randomUUID());
                  setConfirmed(false);
                }}
              />
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={confirmed}
                  disabled={busy}
                  onCheckedChange={(value) => setConfirmed(value === true)}
                />
                我有权公开这些内容
              </label>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" disabled={busy} onClick={close}>
              取消
            </Button>
            <Button type="submit" disabled={busy || (!editing && !confirmed)}>
              {editing ? '保存问题' : '发布问题'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
