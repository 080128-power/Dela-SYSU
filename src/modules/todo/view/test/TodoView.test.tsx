// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TodoItem, TodoSaveInput, TodoState } from '../../contract';
import { useTodoPreferences } from '../preferences';

// 契约客户端在模块加载时取 bridge，须先于导入视图装好。
const api = vi.hoisted(() => {
  const handlers: Record<string, (input: unknown) => Promise<unknown>> = {};
  window.dela = {
    bridge: {
      invoke: (channel: string, input: unknown) => handlers[channel.slice('todo:'.length)]!(input),
      subscribe: () => () => {},
    },
  } as unknown as NonNullable<typeof window.dela>;
  return handlers;
});
import { TodoView } from '../TodoView';

const dueAt = new Date(2026, 9, 21, 23, 59).toISOString();
const items: TodoItem[] = [
  {
    id: 'personal:1',
    source: 'personal',
    title: '有截止日期待办',
    notes: '',
    time: { kind: 'due', at: dueAt },
    status: 'open',
    completedAt: null,
    readAt: null,
    createdAt: dueAt,
  },
];
const state: TodoState = { items, sources: [], syncing: false };

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  // Radix 的 Checkbox、Switch 要量尺寸；jsdom 没有 ResizeObserver。
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  localStorage.clear();
  useTodoPreferences.setState({ showCompleted: true });
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  for (const name of ['state', 'markRead', 'refresh', 'save', 'remove'])
    api[name] = vi.fn(async () => state);
});

const view = () => (
  <QueryClientProvider client={new QueryClient()}>
    <TodoView target={{}} />
  </QueryClientProvider>
);

async function renderView() {
  await act(async () => root.render(view()));
  await vi.waitFor(() => expect(host.textContent).not.toContain('正在加载'));
}

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('TODO 视图', () => {
  it.each([
    ['12:00:00', 12, 0, 0, 28],
    ['23:59:30', 23, 59, 30, 29],
  ])('在 %s 新建待办时默认截止时间仍在未来', async (_clock, hour, minute, second, day) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 28, hour, minute, second));
    const save = vi.fn(async (_input: unknown) => state);
    api.save = save;
    await renderView();
    await act(async () => {
      [...host.querySelectorAll('button')]
        .find((button) => button.textContent?.includes('新建待办'))!
        .click();
    });

    const titleInput = host.querySelector<HTMLInputElement>(
      'input[placeholder="例如：准备小组展示"]',
    )!;
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setValue.call(titleInput, '测试待办');
      titleInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      [...host.querySelectorAll('button')]
        .find((button) => button.textContent?.trim() === '保存')!
        .click();
    });

    expect(save).toHaveBeenCalled();
    const saved = save.mock.calls[0]![0] as TodoSaveInput;
    expect(saved.time).toMatchObject({ kind: 'due' });
    expect(saved.time).toEqual({ kind: 'due', at: new Date(2026, 10, day, 23, 59).toISOString() });
  });
});
