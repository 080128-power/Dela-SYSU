import type { ImageContent } from '@earendil-works/pi-ai';
import { hostPorts } from '../ports';
import { openBackgroundSession, type SessionModel } from './pi';

export async function runModelTask(
  selection: SessionModel,
  instructions: string,
  text: string,
  signal: AbortSignal,
  images: ImageContent[] = [],
): Promise<string> {
  signal.throwIfAborted();
  const session = await openBackgroundSession(
    hostPorts().paths.userData(),
    selection,
    [],
    instructions,
    true,
  );
  const stop = () => void session.abort();
  signal.addEventListener('abort', stop, { once: true });
  try {
    signal.throwIfAborted();
    await session.prompt(text, { expandPromptTemplates: false, images });
    signal.throwIfAborted();
    const answer = session.messages.findLast((message) => message.role === 'assistant');
    const result = answer?.content
      .flatMap((item) => (item.type === 'text' ? [item.text] : []))
      .join('\n')
      .trim();
    if (!result || answer?.stopReason === 'error' || answer?.stopReason === 'aborted')
      throw new Error('模型处理未完成，请检查模型与网络');
    return result;
  } finally {
    signal.removeEventListener('abort', stop);
    session.dispose();
  }
}
