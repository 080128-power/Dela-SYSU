import { useId, useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { createClient, errorMessage } from '../../../core/protocol/contract';
import { llmContract } from '../../../core/protocol/llm';
import { Button } from '../../../ui/button';
import { DatePicker } from '../../../ui/date-picker';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '../../../ui/dialog';
import { ErrorText } from '../../../ui/error-text';
import { Input } from '../../../ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../ui/select';
import { Switch } from '../../../ui/switch';
import { Textarea } from '../../../ui/textarea';
import { TimePicker } from '../../../ui/time-picker';
import {
  automationContract,
  automationSpec,
  type AutomationJob,
  type AutomationSchedule,
} from '../contract';

const automation = createClient(automationContract, window.dela?.bridge);
const llm = createClient(llmContract, window.dela?.bridge);
const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const kinds = { once: '仅一次', daily: '每天', weekly: '每周' };
const modelKey = (providerId: string, model: string) => JSON.stringify([providerId, model]);

export function AutomationEditor({
  job,
  onClose,
  returnFocus,
}: {
  job: AutomationJob | null;
  onClose: () => void;
  returnFocus: HTMLElement;
}) {
  const nameId = useId();
  const instructionId = useId();
  const hintId = useId();
  const [name, setName] = useState(job?.name ?? '');
  const [instruction, setInstruction] = useState(job?.instruction ?? '');
  const [includeTodos, setIncludeTodos] = useState(job?.includeTodos ?? false);
  const [kind, setKind] = useState(job?.schedule.kind ?? 'daily');
  const [weekday, setWeekday] = useState(
    job?.schedule.kind === 'weekly' ? job.schedule.weekday : new Date().getDay(),
  );
  const [when, setWhen] = useState(() => {
    const saved = job?.schedule;
    if (saved?.kind === 'once') return new Date(saved.at);
    const date = new Date(Date.now() + 15 * 60_000);
    if (saved) date.setHours(saved.hour, saved.minute);
    date.setSeconds(0, 0);
    return date;
  });
  const [model, setModel] = useState(job ? modelKey(job.providerId, job.model) : '');
  const [validation, setValidation] = useState('');
  const {
    data = [],
    isPending,
    isError,
  } = useQuery({ queryKey: ['llm', 'list'], queryFn: () => llm.list() });
  const options = data
    .filter((provider) => provider.enabled)
    .flatMap((provider) =>
      provider.models.map((id) => ({ id, provider, value: modelKey(provider.id, id) })),
    );
  const save = useMutation({ mutationFn: automation.save, onSuccess: onClose });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const selected = options.find((option) => option.value === model);
    if (!selected) {
      setValidation('请选择一个已启用的模型。');
      return;
    }
    const time = { hour: when.getHours(), minute: when.getMinutes() };
    const schedule: AutomationSchedule =
      kind === 'once'
        ? { kind, at: when.toISOString() }
        : kind === 'weekly'
          ? { kind, weekday, ...time }
          : { kind, ...time };
    const input = automationSpec.safeParse({
      name,
      instruction,
      includeTodos,
      schedule,
      providerId: selected.provider.id,
      model: selected.id,
    });
    if (!input.success) {
      setValidation('请填写任务名称和要执行的指令。');
      return;
    }
    setValidation('');
    save.mutate({ id: job?.id, ...input.data });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent
        scroll
        size="lg"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocus.focus();
        }}
      >
        <DialogTitle>{job ? '编辑定时任务' : '新建定时任务'}</DialogTitle>
        <DialogDescription>
          任务按电脑的本地时间运行。可关闭窗口并让 Dela 留在后台。
        </DialogDescription>
        <form className="mt-4 grid gap-4" noValidate onSubmit={submit}>
          <div className="grid gap-1.5">
            <label className="text-sm font-medium" htmlFor={nameId}>
              任务名称
            </label>
            <Input
              id={nameId}
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={80}
              required
            />
          </div>
          <div className="grid gap-1.5">
            <label className="text-sm font-medium" htmlFor={instructionId}>
              执行指令
            </label>
            <Textarea
              className="resize-y"
              id={instructionId}
              rows={4}
              value={instruction}
              onChange={(event) => setInstruction(event.target.value)}
              maxLength={8000}
              placeholder="例如：列出临近截止日的个人待办，给出今天的处理顺序。"
              required
            />
          </div>
          <div className="grid gap-1.5">
            <span className="text-sm font-medium">模型</span>
            <Select
              value={model}
              onValueChange={(value) => {
                setModel(value);
                setValidation('');
              }}
            >
              <SelectTrigger aria-label="模型" className="w-full min-w-0">
                <SelectValue placeholder="选择模型" />
              </SelectTrigger>
              <SelectContent>
                {model && !options.some(({ value }) => value === model) && (
                  <SelectItem value={model} disabled>
                    原模型不可用
                  </SelectItem>
                )}
                {options.map((option) => (
                  <SelectItem value={option.value} key={option.value}>
                    {option.provider.name} · {option.id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {isPending ? (
              <p className="text-xs text-ink-3">正在读取模型…</p>
            ) : isError ? (
              <ErrorText>模型列表读取失败。</ErrorText>
            ) : (
              options.length === 0 && (
                <ErrorText>请先在「设置 → 模型服务」中启用一个模型。</ErrorText>
              )
            )}
          </div>
          <div className="grid gap-1.5">
            <span className="text-sm font-medium">运行时间</span>
            <div className="flex flex-wrap gap-2">
              <Select
                value={kind}
                onValueChange={(value) => setKind(value as AutomationSchedule['kind'])}
              >
                <SelectTrigger aria-label="运行频率">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(kinds).map(([value, label]) => (
                    <SelectItem value={value} key={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {kind === 'once' && (
                <DatePicker aria-label="运行日期" value={when} onValueChange={setWhen} />
              )}
              {kind === 'weekly' && (
                <Select
                  value={String(weekday)}
                  onValueChange={(value) => setWeekday(Number(value))}
                >
                  <SelectTrigger aria-label="星期">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {weekdays.map((label, index) => (
                      <SelectItem value={String(index)} key={label}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <TimePicker aria-label="运行时刻" value={when} onValueChange={setWhen} />
            </div>
          </div>
          <div className="flex items-start justify-between gap-4 rounded-card bg-inset px-3 py-2.5">
            <div className="grid gap-1">
              <p className="text-sm font-medium">附上个人待办</p>
              <p className="text-xs text-ink-2" id={hintId}>
                开启后，模型会收到最多 50 条未完成个人待办的标题和时间。
              </p>
            </div>
            <Switch
              aria-label="附上个人待办"
              aria-describedby={hintId}
              checked={includeTodos}
              onCheckedChange={setIncludeTodos}
            />
          </div>
          {(validation || save.isError) && (
            <ErrorText>{validation || errorMessage(save.error)}</ErrorText>
          )}
          <DialogFooter className="mt-0">
            <Button variant="ghost" onClick={onClose} disabled={save.isPending}>
              取消
            </Button>
            <Button type="submit" disabled={save.isPending || options.length === 0}>
              {save.isPending ? '正在保存…' : '保存任务'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
