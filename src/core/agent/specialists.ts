import type { ToolDefinition } from '@earendil-works/pi-coding-agent';
import { z } from 'zod';
import { requireDefaultModel } from './model-gateway';
import { runScopedSession } from './session/run';

export type SpecialistToolPermission = 'read' | 'proposal';
export interface SpecialistDefinition {
  id: string;
  name: string;
  description: string;
  domain: string;
  version: number;
  tools: readonly string[];
  memoryScope: readonly string[];
  systemPrompt: string;
  capabilities: readonly string[];
}

interface RegisteredTool {
  name: string;
  description: string;
  schema: ToolDefinition['parameters'];
  permission: SpecialistToolPermission;
  timeoutMs: number;
  execute: (input: unknown, signal: AbortSignal) => unknown | Promise<unknown>;
}

const agents = new Map<string, SpecialistDefinition>();
export const listSpecialists = () =>
  [...agents.values()].map(
    ({ id, name, description, domain, version, tools, memoryScope, capabilities }) => ({
      id,
      name,
      description,
      domain,
      version,
      tools,
      memoryScope,
      capabilities,
    }),
  );

export function registerSpecialist(definition: SpecialistDefinition): void {
  if (agents.has(definition.id)) throw new Error('专业助手已注册');
  agents.set(definition.id, definition);
}

export function specialistTool<Input extends z.ZodType, Output extends z.ZodType>({
  name,
  description,
  permission,
  input,
  output,
  handle,
  timeoutMs = 5000,
}: {
  name: string;
  description: string;
  permission: SpecialistToolPermission;
  input: Input;
  output: Output;
  handle: (
    value: z.output<Input>,
    signal: AbortSignal,
  ) => z.input<Output> | Promise<z.input<Output>>;
  timeoutMs?: number;
}): RegisteredTool {
  return {
    name,
    description,
    permission,
    timeoutMs,
    schema: z.toJSONSchema(input, { io: 'input' }) as unknown as ToolDefinition['parameters'],
    execute: async (value, signal) => {
      signal.throwIfAborted();
      const result = await handle(input.parse(value), signal);
      signal.throwIfAborted();
      return output.parse(result);
    },
  };
}

function abortable<T>(result: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const aborted = () => reject(signal.reason);
    if (signal.aborted) aborted();
    else signal.addEventListener('abort', aborted, { once: true });
    void result.then(resolve, reject).finally(() => signal.removeEventListener('abort', aborted));
  });
}

export function runSpecialist(
  agent: string,
  signal: AbortSignal,
  prepare: (sessionId: string) => {
    text: string;
    tools: RegisteredTool[];
    audit: (tool: RegisteredTool, status: 'ok' | 'failed' | 'denied') => void;
  },
) {
  const definition = agents.get(agent);
  if (!definition) throw new Error('该专业助手当前不可用');
  return runScopedSession(
    definition.name,
    requireDefaultModel(),
    signal,
    (id) => {
      const { text, tools, audit } = prepare(id);
      const definitions = tools.map((tool): ToolDefinition => {
        if (!definition.tools.includes(tool.name)) {
          audit(tool, 'denied');
          throw new Error('专业助手未获工具权限');
        }
        return {
          name: tool.name,
          label: tool.name,
          description: tool.description,
          parameters: tool.schema,
          execute: async (_id, input, toolSignal) => {
            const timeout = AbortSignal.timeout(tool.timeoutMs);
            const scoped = AbortSignal.any(
              toolSignal ? [signal, toolSignal, timeout] : [signal, timeout],
            );
            try {
              const value = await abortable(Promise.resolve(tool.execute(input, scoped)), scoped);
              audit(tool, 'ok');
              return {
                content: [{ type: 'text', text: JSON.stringify(value) }],
                details: undefined,
              };
            } catch {
              audit(tool, 'failed');
              throw new Error(scoped.aborted ? '工具执行已超时或取消' : '工具输入不合法或操作失败');
            }
          },
        };
      });
      return { text, tools: definitions, systemPrompt: definition.systemPrompt };
    },
    { agentId: definition.id, agentName: definition.name, taskTitle: definition.name },
  );
}
