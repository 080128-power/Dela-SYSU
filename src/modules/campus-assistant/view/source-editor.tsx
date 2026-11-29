import { useState, type FormEvent } from 'react';
import { extractPdfPages } from '../../preview/view';
import { Button } from '../../../ui/button';
import { Card } from '../../../ui/card';
import { Input } from '../../../ui/input';
import { Textarea } from '../../../ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../../../ui/dialog';
import { ErrorText } from '../../../ui/error-text';
import { SearchInput } from '../../../ui/search-input';
import { useQuery } from '@tanstack/react-query';
import {
  categories,
  fileLimit,
  sourceMetadata,
  type CampusProfile,
  type CampusSource,
  type SourceMetadata,
  type SourceSummary,
} from '../contract';
import { campus, effectiveStatus, selectClass, sourceGrades } from './client';

export async function importNotice(file: File): Promise<SourceSummary> {
  if (!file.size || file.size > fileLimit) throw new Error('请选择 16 MB 以内的文件');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!/\.pdf$/i.test(file.name)) return campus.addFile({ name: file.name, bytes });
  const pages = await extractPdfPages(bytes.slice());
  const pdfPages = pages.flatMap((page, index) =>
    Array.from(page.matchAll(/[\s\S]{1,1800}/g), ([part], chunk) => ({
      location: chunk ? `第 ${index + 1} 页，第 ${chunk + 1} 段` : `第 ${index + 1} 页`,
      text: part.trim(),
    })).filter(({ text }) => text),
  );
  if (!pdfPages.length) throw new Error('PDF 没有文字层。请导入通知截图，或粘贴正文。');
  if (pdfPages.length > 100) throw new Error('通知文字较长，请将 PDF 拆分后导入。');
  return campus.addFile({ name: file.name, bytes, pdfPages });
}

export function SourceUpload({
  busy,
  upload,
  paste,
}: {
  busy: boolean;
  upload: (file: File) => void;
  paste: () => void;
}) {
  return (
    <div className="grid gap-2">
      <label className="grid gap-1 text-sm">
        导入通知文件
        <Input
          type="file"
          accept=".pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp"
          disabled={busy}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file) upload(file);
          }}
        />
        <span className="text-xs text-ink-2">
          PDF、DOCX、TXT、Markdown 或图片，最大 16 MB。导入图片会调用默认视觉模型转录。
        </span>
      </label>
      <div>
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={paste}>
          粘贴通知正文
        </Button>
      </div>
    </div>
  );
}

export function SourceDialog({
  profile,
  value,
  busy,
  remoteError,
  close,
  save,
  paste,
}: {
  profile: CampusProfile;
  value?: CampusSource;
  busy: boolean;
  remoteError?: string;
  close: () => void;
  save: (meta: SourceMetadata & { id: string }) => void;
  paste: (meta: SourceMetadata & { content: string }) => void;
}) {
  const [problem, setProblem] = useState('');
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (key: string) => String(data.get(key) ?? '').trim();
    const meta = sourceMetadata.safeParse({
      title: text('title'),
      institution: text('institution'),
      department: text('department'),
      category: text('category'),
      published: text('published') || null,
      effective: text('effective') || null,
      expires: text('expires') || null,
    });
    if (!meta.success || (!value && !text('content'))) {
      setProblem('请填写标题和正文，并检查日期格式。');
      return;
    }
    setProblem('');
    if (value) save({ ...meta.data, id: value.id });
    else paste({ ...meta.data, content: text('content') });
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{value ? '编辑资料信息' : '粘贴通知正文'}</DialogTitle>
          <DialogDescription>来源和日期用于核对通知的适用范围与时效。</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={submit} className="grid gap-2">
          <label className="grid gap-1 text-sm">
            资料标题
            <Input name="title" defaultValue={value?.title} maxLength={160} required />
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">
              学校
              <Input
                name="institution"
                defaultValue={value?.institution ?? profile.institution}
                maxLength={180}
              />
            </label>
            <label className="grid gap-1 text-sm">
              发布部门
              <Input
                name="department"
                defaultValue={value?.department ?? profile.department}
                maxLength={180}
              />
            </label>
          </div>
          <label className="grid gap-1 text-sm">
            事务分类
            <select
              name="category"
              className={selectClass}
              defaultValue={value?.category ?? categories[0]}
            >
              {categories.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <div className="grid gap-2 sm:grid-cols-3">
            {(
              [
                ['published', '发布日期'],
                ['effective', '生效日期'],
                ['expires', '失效日期'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="grid gap-1 text-sm">
                {label}
                <Input type="date" name={key} defaultValue={value?.[key] ?? ''} />
              </label>
            ))}
          </div>
          {value ? (
            <p className="wrap-anywhere text-xs text-ink-2">
              {sourceGrades[value.trust]}
              {value.originalUrl ? ' · ' + value.originalUrl : ''}
            </p>
          ) : (
            <label className="grid gap-1 text-sm">
              通知正文
              <Textarea
                className="resize-none"
                name="content"
                required
                maxLength={80000}
                rows={7}
              />
            </label>
          )}
          {(problem || remoteError) && <ErrorText>{problem || remoteError}</ErrorText>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={close} disabled={busy}>
              取消
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? '保存中…' : '保存资料'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function KnowledgeLibrary({
  open,
  upload,
  paste,
  addUrl,
  busy,
}: {
  open: (id: string) => void;
  upload: (file: File) => void;
  paste: () => void;
  addUrl: (url: string) => void;
  busy: boolean;
}) {
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('');
  const [category, setCategory] = useState<SourceMetadata['category'] | ''>('');
  const [sort, setSort] = useState<'recent' | 'published'>('published');
  const [url, setUrl] = useState('');
  const filters = {
    query,
    department: department || undefined,
    category: category || undefined,
    sort,
  };
  const search = useQuery({
    queryKey: ['campus-assistant', 'sources', filters],
    queryFn: () => campus.sources(filters),
  });
  return (
    <div className="grid gap-3">
      <Card variant="surface" className="grid gap-3">
        <h2 className="font-semibold">加入校园资料</h2>
        <SourceUpload busy={busy} upload={upload} paste={paste} />
        <form
          noValidate
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (url.trim()) addUrl(url.trim());
          }}
        >
          <label className="grid flex-1 gap-1 text-sm">
            公开网页网址
            <Input
              type="url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              maxLength={2000}
              placeholder="https://"
            />
          </label>
          <Button type="submit" size="sm" variant="outline" disabled={busy || !url.trim()}>
            导入网页
          </Button>
        </form>
      </Card>
      <Card variant="surface" className="grid gap-3">
        <h2 className="font-semibold">已保存的资料</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="flex min-w-0 gap-1">
            <SearchInput
              aria-label="搜索资料"
              placeholder="搜索标题或正文"
              className="flex-1"
              value={query}
              maxLength={160}
              onChange={(event) => setQuery(event.target.value)}
            />
            {query && (
              <Button size="sm" variant="ghost" onClick={() => setQuery('')}>
                清除
              </Button>
            )}
          </div>
          <Input
            aria-label="筛选发布部门"
            placeholder="筛选发布部门"
            value={department}
            maxLength={180}
            onChange={(event) => setDepartment(event.target.value)}
          />
          <select
            aria-label="按事务类型筛选"
            className={selectClass}
            value={category}
            onChange={(event) => setCategory(event.target.value as typeof category)}
          >
            <option value="">全部分类</option>
            {categories.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <select
            aria-label="排序方式"
            className={selectClass}
            value={sort}
            onChange={(event) => setSort(event.target.value === 'recent' ? 'recent' : 'published')}
          >
            <option value="published">按发布时间</option>
            <option value="recent">按导入时间</option>
          </select>
        </div>
        {search.isPending && (
          <p role="status" className="text-sm text-ink-2">
            正在读取资料…
          </p>
        )}
        {search.isError && (
          <div className="flex items-center gap-2">
            <ErrorText>资料读取失败。</ErrorText>
            <Button size="sm" variant="outline" onClick={() => void search.refetch()}>
              重试
            </Button>
          </div>
        )}
        {search.data?.length === 0 && (
          <p className="text-sm text-ink-2">
            {query || department || category
              ? '没有匹配的资料。'
              : '还没有资料，先导入一份通知或网页。'}
          </p>
        )}
        {search.data?.map((item) => (
          <div key={item.id} className="grid gap-1 border-t border-line py-2">
            <button
              type="button"
              className="wrap-anywhere text-left text-sm font-medium hover:underline"
              onClick={() => open(item.id)}
            >
              {item.title}
            </button>
            <p className="wrap-anywhere text-xs text-ink-2">
              {[
                sourceGrades[item.trust],
                item.department,
                item.category,
                item.published,
                effectiveStatus(item),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        ))}
      </Card>
    </div>
  );
}
