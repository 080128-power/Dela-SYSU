// 模型服务存在 ~/.dela/config.json 的 providers 里，键是服务 id；magpie 连接 Dela 时会往里加自己的一项。
// id 新建后不再变（会话按它记住用哪个服务），显示名另存，可以随便改。
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import type { LlmModelSettings } from '../protocol/llm';
import { providerIdSchema } from '../protocol/agent';
import { hostPorts } from '../ports';
import {
  isJsonObject,
  readConfigFile,
  sectionOf,
  uniqueKey,
  updateConfigFile,
  type JsonObject,
} from '../config-files';

/** 主进程里的模型服务配置；apiKey 不进 renderer 或 SQLite。 */
export interface StoredLlmProvider {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  credentialUnavailable?: boolean;
  models: string[];
  modelConfigs?: Record<string, LlmModelSettings>;
  piProvider: string | null;
  /** 停用的提供商不进入会话的模型候选；用它的会话保留选择，但不能发送。 */
  enabled: boolean;
}

export interface StoredLlmConfig {
  providers: StoredLlmProvider[];
}

const modelEntrySchema = z.object({
  contextWindow: z.number().int().positive().optional(),
  maxOutputTokens: z.number().int().positive().optional(),
  vision: z.boolean().optional(),
  effortLevels: z.array(z.string()).optional(),
  effort: z.string().optional(),
});

const providerEntrySchema = z.object({
  name: z.string().min(1),
  /** Pi 内置厂商的 id；不写就是 OpenAI 兼容的自定义服务。 */
  vendor: z.string().min(1).optional(),
  baseUrl: z.string(),
  apiKey: z.string().optional(),
  credential: z.uuid().optional(),
  enabled: z.boolean().default(true),
  models: z.record(z.string(), modelEntrySchema).default({}),
});

const PROVIDERS_KEY = 'providers';
const credentialNamespace = (id: string) => 'llm-key-' + id;

function discardCredential(id: string): void {
  try {
    hostPorts().secrets.remove(credentialNamespace(id));
  } catch {
    // An obsolete encrypted file must not invalidate an already saved configuration.
  }
}

function readCredential(id: string): string {
  try {
    return hostPorts().secrets.read(credentialNamespace(id)) ?? '';
  } catch {
    return '';
  }
}

function migrateCredential(id: string, apiKey: string): string {
  const next = randomUUID();
  try {
    hostPorts().secrets.write(credentialNamespace(next), apiKey);
    updateConfigFile('config.json', (config) => {
      const entry = sectionOf(config, PROVIDERS_KEY)[id];
      if (!isJsonObject(entry) || entry.apiKey !== apiKey || entry.credential)
        throw new Error('模型配置已变化，请重试');
      entry.credential = next;
      delete entry.apiKey;
    });
    return apiKey;
  } catch {
    discardCredential(next);
    return '';
  }
}

/** 写错的那一项跳过，其余照常可用；改哪项只写哪项，所以跳过的内容也不会被覆盖。 */
export function loadLlmConfig(): StoredLlmConfig {
  const section = readConfigFile('config.json')[PROVIDERS_KEY];
  if (!isJsonObject(section)) return { providers: [] };
  return {
    providers: Object.entries(section).flatMap(([id, value]) => {
      const entry = providerEntrySchema.safeParse(value);
      if (!entry.success || !providerIdSchema.safeParse(id).success) return [];
      const { vendor, models, apiKey: legacyKey, credential, ...rest } = entry.data;
      const apiKey = credential
        ? readCredential(credential)
        : legacyKey
          ? migrateCredential(id, legacyKey)
          : '';
      return [
        {
          id,
          ...rest,
          apiKey,
          ...((credential || legacyKey) && !apiKey ? { credentialUnavailable: true } : {}),
          piProvider: vendor ?? null,
          models: Object.keys(models),
          modelConfigs: models,
        },
      ];
    }),
  };
}

/** 自定义服务的 id 取域名里的品牌名：api.siliconflow.cn → siliconflow；取不出时叫 custom。 */
function brandOf(baseUrl: string): string {
  const labels = new URL(baseUrl).hostname
    .split('.')
    .filter((label) => label !== 'api' && label !== 'www');
  const brand = (labels.length > 1 ? labels.at(-2) : labels[0]) ?? '';
  return /^[a-z][a-z0-9-]{0,47}$/i.test(brand) ? brand.toLowerCase() : 'custom';
}

/** 保留这一项里 Dela 不认识的字段（magpie 或用户自己加的）。 */
function putProvider(
  section: JsonObject,
  provider: StoredLlmProvider,
  credential: string | undefined,
): void {
  const previous = section[provider.id];
  const kept = isJsonObject(previous) ? { ...previous } : {};
  delete kept.vendor;
  delete kept.apiKey;
  delete kept.credential;
  section[provider.id] = {
    ...kept,
    name: provider.name,
    ...(provider.piProvider ? { vendor: provider.piProvider } : {}),
    baseUrl: provider.baseUrl,
    ...(credential ? { credential } : {}),
    enabled: provider.enabled,
    models: Object.fromEntries(
      provider.models.map((id) => [id, provider.modelConfigs?.[id] ?? {}]),
    ),
  };
}

export function writeLlmProvider(provider: StoredLlmProvider, replaceKey = false): void {
  saveProvider(() => provider, replaceKey);
}

export function addLlmProvider(provider: Omit<StoredLlmProvider, 'id'>): StoredLlmProvider {
  return saveProvider(
    (section) => ({
      ...provider,
      id: uniqueKey(section, provider.piProvider ?? brandOf(provider.baseUrl)),
    }),
    true,
  );
}

function saveProvider(
  select: (section: JsonObject) => StoredLlmProvider,
  replaceKey: boolean,
): StoredLlmProvider {
  let saved: StoredLlmProvider | undefined;
  let previous: string | undefined;
  let next: string | undefined;
  try {
    updateConfigFile('config.json', (config) => {
      const section = sectionOf(config, PROVIDERS_KEY);
      saved = select(section);
      const old = providerEntrySchema.safeParse(section[saved.id]);
      previous = old.data?.credential;
      if (!replaceKey && old.data?.apiKey && !previous)
        throw new Error('旧密钥未能迁移，请检查系统凭据存储或重新填写 API Key');
      if (replaceKey || (!old.success && saved.apiKey)) {
        next = randomUUID();
        hostPorts().secrets.write(credentialNamespace(next), saved.apiKey);
      }
      putProvider(section, saved, next ?? previous);
    });
  } catch (error) {
    if (next) discardCredential(next);
    throw error;
  }
  if (previous && next) discardCredential(previous);
  return saved!;
}

export function deleteLlmProvider(id: string): void {
  let credential: string | undefined;
  updateConfigFile('config.json', (config) => {
    const providers = sectionOf(config, PROVIDERS_KEY);
    credential = providerEntrySchema.safeParse(providers[id]).data?.credential;
    delete providers[id];
  });
  if (credential) discardCredential(credential);
}
