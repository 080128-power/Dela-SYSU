import type { SqlDatabase } from '../../../core/ports';
import { onAgentWork } from '../../../core/agent/work-events';
import { isAgentWorkTerminal, type AgentWork } from '../../../core/protocol/agent-work';
import type { TodoItem } from '../../todo/contract';
import {
  dailyLearningGoal,
  type CompanionLesson,
  type CompanionNotice,
  type CompanionPrefs,
  type CompanionSnapshot,
} from '../contract';
import {
  beijingStart,
  breakLength,
  companionMode,
  day,
  minute,
  sampleActivity,
  summarizeTodos,
} from './rules';
import { createCompanionStore } from './store';

type Sources = {
  db: SqlDatabase;
  now: () => number;
  idleSeconds: () => number;
  lessons: (start: string, end: string) => CompanionLesson[];
  todos: () => TodoItem[];
  publish: () => void;
};

const iso = (time: number) => new Date(time).toISOString();

export function createCompanionService({ db, now, idleSeconds, lessons, todos, publish }: Sources) {
  const store = createCompanionStore(db);
  let preferences = store.prefs();
  let activity = { at: now(), active: 0, breakFor: 0 };
  let waterAt = now() + preferences.waterMinutes * minute;
  let paused = false;
  let visible = false;
  let tracking = false;
  let restingUntil = 0;
  let happyUntil = 0;
  let restNumber = 0;
  let restAlreadyOffered = false;
  let lastNotice = -Infinity;
  let snoozeRestUntil = 0;
  let awakeProgress = 0;
  const notices = new Map<string, CompanionNotice>();
  const currentWork = new Map<string, AgentWork>();
  let today: CompanionLesson[] = [];
  let next: CompanionLesson | null = null;
  let todoSummary = summarizeTodos([], now());
  let readAt = -Infinity;
  const prune = (timestamp: number) => {
    for (const [key, notice] of notices) if (notice.expires <= timestamp) notices.delete(key);
  };
  function bubble(notice: CompanionNotice, timestamp: number, dedupeUntil?: number) {
    if (timestamp - lastNotice < preferences.spacingMinutes * minute) return false;
    if (dedupeUntil !== undefined && !store.claimNotice(notice.key, dedupeUntil, timestamp))
      return false;
    notices.set(notice.key, notice);
    lastNotice = timestamp;
    return true;
  }
  function refreshData(timestamp: number) {
    const start = beijingStart(timestamp);
    const schedule = lessons(iso(start), iso(start + 14 * day));
    today = schedule.filter(
      ({ startAt, endAt }) => Date.parse(startAt) < start + day && Date.parse(endAt) > start,
    );
    next = schedule.find(({ startAt }) => Date.parse(startAt) > timestamp) ?? null;
    const items = todos();
    todoSummary = summarizeTodos(items, timestamp);
    if (todoSummary.completed >= dailyLearningGoal.tasks)
      store.grantLearningExperience(new Date(timestamp).toDateString());
    for (const [key, notice] of notices) {
      if (
        notice.kind === 'todo' &&
        !items.some(
          (item) =>
            item.id === notice.targetId &&
            item.status !== 'done' &&
            item.time?.kind === 'due' &&
            Date.parse(item.time.at) === notice.expires,
        )
      )
        notices.delete(key);
      if (
        notice.kind === 'course' &&
        !schedule.some(({ id, startAt }) => key.startsWith(`course:${id}:${startAt}:`))
      )
        notices.delete(key);
    }
    readAt = timestamp;
  }
  function scheduleNotices(timestamp: number) {
    if (preferences.coursesEnabled && next) {
      const due = Date.parse(next.startAt);
      const lead = [...preferences.courseMinutes]
        .sort((a, b) => a - b)
        .find((min) => due - timestamp <= min * minute);
      if (lead && due > timestamp)
        bubble(
          {
            kind: 'course',
            key: `course:${next.id}:${next.startAt}:${lead}`,
            title: `距离上课约 ${Math.ceil((due - timestamp) / minute)} 分钟`,
            detail: [next.title, next.location].filter(Boolean).join(' · '),
            timestamp,
            expires: due,
          },
          timestamp,
          due,
        );
    }
    if (
      preferences.activityEnabled &&
      !restAlreadyOffered &&
      timestamp >= snoozeRestUntil &&
      activity.active >= preferences.activityMinutes * minute
    ) {
      restAlreadyOffered = bubble(
        {
          kind: 'rest',
          key: `rest:${++restNumber}`,
          title: '休息一下',
          detail: '可以看看远处，活动一下肩颈。',
          timestamp,
          expires: timestamp + 60 * minute,
        },
        timestamp,
      );
    }
    if (
      preferences.waterEnabled &&
      timestamp >= waterAt &&
      ![...notices.values()].some((item) => item.kind === 'water')
    ) {
      if (
        bubble(
          {
            kind: 'water',
            key: `water:${timestamp}`,
            title: '喝口水吧',
            detail: '喝完后可以点一下确认。',
            timestamp,
            expires: timestamp + 60 * minute,
          },
          timestamp,
        )
      )
        waterAt = timestamp + preferences.waterMinutes * minute;
    }
    if (preferences.todosEnabled) {
      for (const item of todoSummary.items) {
        if (item.time?.kind !== 'due') continue;
        const due = Date.parse(item.time.at);
        if (due <= timestamp || due - timestamp > 30 * minute) continue;
        if (
          bubble(
            {
              kind: 'todo',
              key: `todo:${item.id}:${item.time.at}`,
              title: '待办即将到期',
              detail: item.title,
              targetId: item.id,
              timestamp,
              expires: due,
            },
            timestamp,
            due,
          )
        )
          break;
      }
    }
  }
  function tick() {
    if (!visible) return;
    const timestamp = now();
    prune(timestamp);
    if (paused) return;
    const idle = idleSeconds();
    const prior = activity.active;
    const wasResting = activity.breakFor >= breakLength;
    activity =
      timestamp < restingUntil
        ? { at: timestamp, active: 0, breakFor: 0 }
        : sampleActivity({ ...activity, at: Math.max(activity.at, restingUntil) }, timestamp, idle);
    if (!wasResting && activity.breakFor >= breakLength) store.rest();
    awakeProgress += Math.max(0, activity.active - prior);
    if (awakeProgress >= 10 * minute) {
      store.stretchSession();
      awakeProgress %= 10 * minute;
    }
    if (activity.active < prior && !activity.active) {
      restAlreadyOffered = false;
      snoozeRestUntil = 0;
      for (const [id, notice] of notices) if (notice.kind === 'rest') notices.delete(id);
    }
    if (timestamp - readAt >= 15_000 || (next && Date.parse(next.startAt) <= timestamp))
      refreshData(timestamp);
    if (!preferences.quiet && idle < 60) scheduleNotices(timestamp);
    publish();
  }
  function recordWork(work: AgentWork) {
    if (isAgentWorkTerminal(work)) currentWork.delete(work.taskId);
    else currentWork.set(work.taskId, work);
    if (!tracking) return;
    store.noteWork(work);
    if (visible && !paused) publish();
  }
  return {
    store,
    prefs: () => preferences,
    start() {
      store.recoverWork(now());
      const stop = onAgentWork(recordWork);
      const timer = setInterval(tick, 5_000);
      return () => {
        clearInterval(timer);
        stop();
      };
    },
    show() {
      activity = { at: now(), active: 0, breakFor: 0 };
      if (!tracking || (!visible && waterAt < now()))
        waterAt = now() + preferences.waterMinutes * minute;
      tracking = true;
      for (const work of currentWork.values()) store.noteWork(work);
      visible = true;
      refreshData(now());
      tick();
    },
    hide() {
      visible = false;
      notices.clear();
      restAlreadyOffered = false;
      snoozeRestUntil = 0;
    },
    suspend() {
      paused = true;
      notices.clear();
      restAlreadyOffered = false;
      snoozeRestUntil = 0;
    },
    resume() {
      paused = false;
      const timestamp = now();
      activity = { at: timestamp, active: 0, breakFor: 0 };
      if (waterAt < timestamp) waterAt = timestamp + preferences.waterMinutes * minute;
      readAt = -Infinity;
      tick();
    },
    refresh() {
      if (visible) refreshData(now());
    },
    setPrefs(patch: Partial<CompanionPrefs>) {
      const previous = preferences;
      store.setPrefs({ ...preferences, ...patch });
      preferences = store.prefs();
      if (
        previous.waterMinutes !== preferences.waterMinutes ||
        previous.waterEnabled !== preferences.waterEnabled
      ) {
        waterAt = now() + preferences.waterMinutes * minute;
        for (const [id, notice] of notices) if (notice.kind === 'water') notices.delete(id);
      }
      if (
        previous.activityMinutes !== preferences.activityMinutes ||
        previous.activityEnabled !== preferences.activityEnabled
      )
        restAlreadyOffered = false;
      for (const [id, notice] of notices) {
        if (
          preferences.quiet ||
          (!preferences.coursesEnabled && notice.kind === 'course') ||
          (!preferences.todosEnabled && notice.kind === 'todo') ||
          (!preferences.activityEnabled && notice.kind === 'rest')
        )
          notices.delete(id);
      }
    },
    respond(key: string, action: 'done' | 'later' | 'dismiss') {
      const notice = notices.get(key);
      if (!notice) return;
      notices.delete(key);
      const timestamp = now();
      if (notice.kind === 'water') {
        waterAt = timestamp + (action === 'later' ? 10 : preferences.waterMinutes) * minute;
        if (action === 'done') happyUntil = timestamp + 12_000;
      }
      if (notice.kind === 'rest' && action === 'done') {
        activity = { at: timestamp, active: 0, breakFor: 0 };
        restAlreadyOffered = false;
        restingUntil = timestamp + breakLength;
      }
      if (notice.kind === 'rest' && action === 'later') {
        snoozeRestUntil = timestamp + 10 * minute;
        restAlreadyOffered = false;
      }
    },
    trial() {
      store.transact(store.trialSource, 30, '本机试用奖励', now());
      happyUntil = now() + 12_000;
    },
    snapshot(expanded: boolean, openAtLogin: boolean): CompanionSnapshot {
      const timestamp = now();
      prune(timestamp);
      const growth = store.guidance();
      const work = [...currentWork.values(), ...store.work().filter(isAgentWorkTerminal)].slice(
        0,
        45,
      );
      const mode = companionMode({
        work,
        growth,
        now: timestamp,
        notice: notices.size > 0,
        quiet: preferences.quiet,
        resting: timestamp < restingUntil,
        inactive: paused || activity.breakFor >= breakLength,
        happy: timestamp < happyUntil,
      });
      return {
        prefs: preferences,
        expanded,
        visible: visible && !paused,
        openAtLogin,
        growth,
        mode,
        work,
        today,
        next,
        todo: todoSummary,
        activeMinutes: Math.floor(activity.active / minute),
        waterMinutesLeft: Math.max(0, Math.ceil((waterAt - timestamp) / minute)),
        notices: [...notices.values()].sort((a, b) => b.timestamp - a.timestamp),
        trialBalance: store.balance(),
        trialClaimed: store.trialClaimed(),
      };
    },
  };
}
