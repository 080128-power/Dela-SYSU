import { readConfigFile, updateConfigFile } from '../config-files';
import { modelGatewaySchema, type ModelGatewaySettings } from '../protocol/llm';
import { llmModelSettings } from '../protocol/llm-models';
import { loadLlmConfig, type StoredLlmProvider } from './llm-config';
import type { SessionModel } from './pi';

export function modelGatewaySettings(): ModelGatewaySettings {
  const saved = readConfigFile('config.json').modelGateway;
  return saved === undefined ? { selection: null } : modelGatewaySchema.parse(saved);
}

export function saveModelGateway(settings: ModelGatewaySettings): ModelGatewaySettings {
  const validated = modelGatewaySchema.parse(settings);
  if (validated.selection && !matchSelection(validated.selection, loadLlmConfig().providers))
    throw new Error('请选择已启用且可用的模型');
  updateConfigFile('config.json', (config) => {
    config.modelGateway = validated;
  });
  return validated;
}

function matchSelection(
  { providerId, model }: NonNullable<ModelGatewaySettings['selection']>,
  providers: StoredLlmProvider[],
): SessionModel | null {
  const provider = providers.find(
    (item) => item.id === providerId && item.enabled && item.apiKey && item.models.includes(model),
  );
  return provider
    ? { provider, model, effort: llmModelSettings(provider, model).effort ?? null }
    : null;
}

export function configuredModel(providers = loadLlmConfig().providers): SessionModel | null {
  const { selection } = modelGatewaySettings();
  return selection ? matchSelection(selection, providers) : null;
}

/** 专业 Agent 使用全局配置，未指定时取第一个有可用密钥和模型的提供商。 */
export function requireDefaultModel(): SessionModel {
  const { providers } = loadLlmConfig();
  const { selection } = modelGatewaySettings();
  if (selection) {
    const result = matchSelection(selection, providers);
    if (!result) throw new Error('全局默认模型已不可用，请在模型服务设置中重新选择');
    return result;
  }
  const provider = providers.find((item) => item.enabled && item.apiKey && item.models.length);
  if (!provider) throw new Error('请先在模型服务设置中添加可用模型');
  const model = provider.models[0]!;
  return { provider, model, effort: llmModelSettings(provider, model).effort ?? null };
}

export function gatewayRetryOptions({ timeoutSeconds, retries }: ModelGatewaySettings) {
  return {
    retry: {
      ...(retries !== undefined ? { maxRetries: retries, enabled: retries > 0 } : {}),
      provider: {
        ...(timeoutSeconds !== undefined ? { timeoutMs: timeoutSeconds * 1000 } : {}),
        ...(retries !== undefined ? { maxRetries: 0 } : {}),
      },
    },
  };
}
