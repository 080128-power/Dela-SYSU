import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { provideTestHostPorts } from '../../test/host-mock';
import { reply, startMockModel, stopMockModel } from '../../test/mock-model';
import { openSession } from '../session/commands';
import { runScheduledSession } from '../session/run';
import { writeLlmProvider } from '../llm-config';
import { saveModelGateway } from '../model-gateway';
import { mockFrames } from './mock-openai-server';

const fetchPage = vi.hoisted(() => vi.fn(async () => ({ text: '课程会议将于周五举行' })));
vi.mock('../../capabilities/web-fetch', () => ({ fetchWebPage: fetchPage }));

afterEach(() => vi.unstubAllEnvs());

it('executes a read-only tool, continues the model turn and persists the scheduled conversation', async () => {
  vi.stubEnv('PI_OFFLINE', '1');
  const root = mkdtempSync(join(tmpdir(), 'dela-background-prompt-'));
  const agentDir = join(root, 'pi');
  mkdirSync(agentDir);
  writeFileSync(join(agentDir, 'AGENTS.md'), 'local-context-must-not-be-sent');
  const fixture = await startMockModel();
  provideTestHostPorts({
    paths: { userData: () => root, home: () => root, storage: () => root },
    database: () => fixture.db,
  });
  writeLlmProvider(fixture.provider);
  saveModelGateway({ selection: null, temperature: 0.4, timeoutSeconds: 30, retries: 0 });
  try {
    fixture.server.enqueue({
      kind: 'sse',
      frames: [
        mockFrames.toolCallDelta({
          index: 0,
          id: 'page',
          name: 'web_fetch',
          arguments: '{"url":"https://example.com/meeting"}',
        }),
        mockFrames.finishFrame('tool_calls'),
      ],
    });
    fixture.server.enqueue(reply('根据公告，课程会议将在周五举行。'));
    let sessionId = '';
    const result = await runScheduledSession(
      '查询课程会议',
      { provider: fixture.provider, model: fixture.provider.models[0]!, effort: null },
      '读取公告并列出会议日期',
      new AbortController().signal,
      (id) => {
        sessionId = id;
      },
    );
    expect(result).toBe('根据公告，课程会议将在周五举行。');
    expect(fixture.server.requests).toHaveLength(2);
    const body = fixture.server.requests[0]!.body as {
      messages: unknown;
      tools: { function: { name: string } }[];
      temperature: number;
    };
    expect(body.tools.map(({ function: tool }) => tool.name)).toEqual(['web_fetch']);
    expect(body.temperature).toBe(0.4);
    expect(JSON.stringify(body.messages)).toContain('读取公告并列出会议日期');
    expect(JSON.stringify(body.messages)).not.toContain('local-context-must-not-be-sent');
    expect(fetchPage).toHaveBeenCalledWith(
      'https://example.com/meeting',
      undefined,
      undefined,
      true,
    );
    expect(JSON.stringify(fixture.server.requests[1]!.body)).toContain('课程会议将于周五举行');
    const history = openSession(sessionId);
    expect(
      history.messages.some(
        (message) => message.role === 'assistant' && message.content.includes(result),
      ),
    ).toBe(true);

    fixture.server.enqueue(reply('<tool_call>{"name":"bash"}</tool_call>'));
    await expect(
      runScheduledSession(
        '检查未执行的工具',
        { provider: fixture.provider, model: fixture.provider.models[0]!, effort: null },
        '查看任务进展',
        new AbortController().signal,
        () => {},
      ),
    ).rejects.toThrow('实际查询未完成');
  } finally {
    await stopMockModel(fixture, root);
  }
});
