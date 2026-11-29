import { EventEmitter } from 'node:events';
import type { AgentWork } from '../protocol/agent-work';

const workEvents = new EventEmitter<{ work: [AgentWork] }>();

export function onAgentWork(listener: (work: AgentWork) => void): () => void {
  const receive = (work: AgentWork) => {
    try {
      listener(work);
    } catch (error) {
      console.error('桌面伙伴无法读取工作状态', error);
    }
  };
  workEvents.on('work', receive);
  return () => workEvents.off('work', receive);
}

export function publishAgentWork(work: AgentWork): void {
  workEvents.emit('work', work);
}
