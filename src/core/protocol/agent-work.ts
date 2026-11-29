export const agentWorkPhases = [
  'started',
  'thinking',
  'progress',
  'waiting',
  'completed',
  'failed',
  'cancelled',
] as const;
export type AgentWorkPhase = (typeof agentWorkPhases)[number];

export interface AgentWorkIdentity {
  agentId: string;
  agentName: string;
  taskTitle: string;
}

export interface AgentWork extends AgentWorkIdentity {
  taskId: string;
  sessionId: string;
  projectId: string | null;
  status: AgentWorkPhase;
  progress?: number;
  message: string;
  timestamp: number;
}

export const isAgentWorkTerminal = ({ status }: Pick<AgentWork, 'status'>) =>
  status === 'completed' || status === 'failed' || status === 'cancelled';
