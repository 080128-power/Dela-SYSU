import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../../../ui/button';
import { Input } from '../../../../ui/input';
import { Field } from '../../../../ui/field';
import { ErrorText } from '../../../../ui/error-text';
import { showToast } from '../../../../ui/toast';
import { errorMessage } from '../../../../core/protocol/contract';
import type { LlmProviderView, ModelGatewaySettings } from '../../../../core/protocol/llm';
import { llmClient } from '../../../chat/view';
import { SettingsGroup } from '../SettingsGroup';

const values = [
  { key: 'temperature', label: '温度', min: 0, max: 2, step: 0.1 },
  { key: 'timeoutSeconds', label: '超时（秒）', min: 5, max: 600, step: 1 },
  { key: 'retries', label: '重试次数', min: 0, max: 3, step: 1 },
] as const;
const queryKey = ['llm', 'gateway'] as const;

export function ModelGatewaySettingsForm({ providers }: { providers: LlmProviderView[] }) {
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey, queryFn: () => llmClient.gateway() });
  const save = useMutation({
    mutationFn: (value: ModelGatewaySettings) => llmClient.saveGateway(value),
    onSuccess: (value) => {
      queryClient.setQueryData(queryKey, value);
      showToast({ variant: 'success', title: '已保存默认模型' });
    },
  });
  return (
    <SettingsGroup>
      <div className="grid gap-3 py-4">
        <div className="grid gap-1">
          <h3 className="font-medium text-ink">全局默认模型</h3>
          <p className="text-sm text-ink-2">
            新对话和专业助手会使用这里的默认模型。已有会话保留各自的选择。
          </p>
        </div>
        {settings.data && (
          <GatewayFields
            key={JSON.stringify(settings.data)}
            settings={settings.data}
            providers={providers}
            busy={save.isPending}
            onSave={(value) => save.mutate(value)}
          />
        )}
        {(settings.error || save.error) && (
          <ErrorText>{errorMessage(settings.error ?? save.error)}</ErrorText>
        )}
        {settings.isPending && <p className="text-sm text-ink-3">正在读取模型配置…</p>}
      </div>
    </SettingsGroup>
  );
}

function GatewayFields({
  settings,
  providers,
  busy,
  onSave,
}: {
  settings: ModelGatewaySettings;
  providers: LlmProviderView[];
  busy: boolean;
  onSave: (value: ModelGatewaySettings) => void;
}) {
  const options = providers
    .filter(({ enabled, credentialUnavailable }) => enabled && !credentialUnavailable)
    .flatMap(({ name, id: providerId, models }) =>
      models.map((model) => ({ name, selection: { providerId, model } })),
    );
  const current = settings.selection ? JSON.stringify(settings.selection) : '';
  const [selection, setSelection] = useState(current);
  const unavailable =
    selection !== '' && !options.some((option) => JSON.stringify(option.selection) === selection);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const selected = options.find((option) => JSON.stringify(option.selection) === selection);
    onSave({
      selection: selected?.selection ?? null,
      ...Object.fromEntries(
        values.flatMap(({ key }) => {
          const value = form.get(key);
          return value ? [[key, Number(value)]] : [];
        }),
      ),
    });
  };
  return (
    <form onSubmit={submit} className="grid gap-3">
      <label className="grid gap-1.5 text-sm text-ink">
        默认提供商与模型
        <select
          value={selection}
          onChange={(event) => setSelection(event.currentTarget.value)}
          className="min-h-9 w-full min-w-0 rounded-control border border-line bg-surface px-2.5 text-sm text-ink"
        >
          <option value="">自动选择</option>
          {unavailable && (
            <option value={selection} disabled>
              原默认模型已不可用
            </option>
          )}
          {options.map(({ name, selection }) => (
            <option key={JSON.stringify(selection)} value={JSON.stringify(selection)}>
              {name} · {selection.model}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        {values.map(({ key, label, min, max, step }) => (
          <Field key={key} label={label}>
            <Input
              type="number"
              name={key}
              aria-label={label}
              min={min}
              max={max}
              step={step}
              defaultValue={settings[key]}
              placeholder="服务默认值"
            />
          </Field>
        ))}
      </div>
      <Button className="justify-self-start" type="submit" size="sm" disabled={busy || unavailable}>
        {busy ? '正在保存…' : '保存默认模型'}
      </Button>
    </form>
  );
}
