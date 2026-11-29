import { isAgentWorkTerminal } from '../../../core/protocol/agent-work';
import type { CompanionSnapshot, ReminderKind } from '../contract';
import type { CareState } from '../care-contract';
import type { PetCue, PetScene } from './pet-animation';

const speech: Record<ReminderKind, string> = {
  course: '下一节课快开始啦',
  rest: '起来伸个懒腰吧',
  todo: '有件待办快到期啦',
  water: '喝口水再继续吧',
};

export function petScene(
  value: CompanionSnapshot,
  now: number,
  reward?: PetCue,
  care?: CareState | null,
): PetScene {
  const active = value.work.find((task) => !isAgentWorkTerminal(task));
  const notice = value.notices.find(
    ({ timestamp, expires }) => expires > now && now - timestamp < 12_000,
  );
  const finish = value.work.find(
    ({ status, timestamp }) =>
      (status === 'completed' || status === 'failed') && now - timestamp < 10_000,
  );
  const noticeCue: PetCue | undefined = notice && {
    id: notice.key,
    kind: notice.kind,
    text: speech[notice.kind],
    page: 'today',
  };
  const workCue: PetCue | undefined = finish && {
    id: finish.taskId + ':' + finish.status,
    kind: finish.status === 'completed' ? 'complete' : 'failure',
    text: finish.status === 'completed' ? '太棒啦，做完了！' : '刚才的任务停住了',
    page: 'work',
  };
  const startCue: PetCue | undefined =
    active &&
    (active.status === 'started' || active.status === 'thinking') &&
    now - active.timestamp < 4_000
      ? {
          id: 'start:' + active.taskId,
          kind: 'work-start',
          text: active.agentName + '开始工作啦',
          page: 'work',
        }
      : undefined;
  const mode =
    care && (value.mode === 'idle' || value.mode === 'hungry')
      ? care.hunger < 35
        ? 'hungry'
        : care.mood >= 84
          ? 'happy'
          : 'idle'
      : value.mode;
  return {
    quiet: value.prefs.quiet,
    feeling:
      mode === 'happy' || mode === 'hungry' || mode === 'sleepy' || mode === 'resting'
        ? mode
        : undefined,
    work: active
      ? {
          id: active.taskId,
          motion:
            active.status === 'thinking' || active.status === 'waiting' ? 'thinking' : 'working',
        }
      : undefined,
    cue: value.visible ? (noticeCue ?? reward ?? workCue ?? startCue) : undefined,
  };
}
