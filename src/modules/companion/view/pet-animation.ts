import type { ReminderKind } from '../contract';

export type PetMotion =
  | 'idle'
  | 'curious'
  | 'happy'
  | 'hungry'
  | 'resting'
  | 'thinking'
  | 'working'
  | 'sleepy'
  | 'sleeping'
  | 'celebration'
  | 'reminder'
  | 'interact'
  | 'stretch';

export type PetCue = {
  id: string;
  kind:
    | ReminderKind
    | 'work-start'
    | 'complete'
    | 'failure'
    | 'reward'
    | 'tap'
    | 'feed'
    | 'play'
    | 'toy';
  text: string;
  page: 'today' | 'work' | 'care' | 'settings';
};

const playerCue = (kind?: PetCue['kind']) => kind === 'feed' || kind === 'play' || kind === 'toy';

export type PetScene = {
  work?: { id: string; motion: 'working' | 'thinking' };
  feeling?: 'happy' | 'hungry' | 'sleepy' | 'resting';
  cue?: PetCue;
  quiet?: boolean;
};

type Movement = { name: PetMotion; key: string; onset: number; kind?: PetCue['kind'] };
type Episode = Movement & { until: number; cue?: PetCue };
type Pose = {
  x: number;
  y: number;
  bodyAngle: number;
  bodyX: number;
  bodyY: number;
  headX: number;
  headY: number;
  headAngle: number;
  earL: number;
  earR: number;
  armL: number;
  armR: number;
  footL: number;
  footR: number;
  tail: number;
  gazeX: number;
  gazeY: number;
  open: number;
  smile: number;
  yawn: number;
  computer: number;
  typing: number;
  cup: number;
  lift: number;
  book: number;
  treat: number;
  kite: number;
  thought: number;
  zzz: number;
  stars: number;
  effectRise: number;
  eyebrow: number;
};

const neutral: Pose = {
  x: 0,
  y: 0,
  bodyAngle: 0,
  bodyX: 1,
  bodyY: 1,
  headX: 0,
  headY: 0,
  headAngle: 0,
  earL: 0,
  earR: 0,
  armL: 0,
  armR: 0,
  footL: 0,
  footR: 0,
  tail: 0,
  gazeX: 0,
  gazeY: 0,
  open: 1,
  smile: 0,
  yawn: 0,
  computer: 0,
  typing: 0,
  cup: 0,
  lift: 0,
  book: 0,
  treat: 0,
  kite: 0,
  thought: 0,
  zzz: 0,
  stars: 0,
  effectRise: 0,
  eyebrow: 0,
};
const poseKeys = Object.keys(neutral) as (keyof Pose)[];
const tau = Math.PI * 2;
const clamp01 = (value: number) => Math.max(0, Math.min(value, 1));
const wave = (time: number, length: number) => Math.sin((tau * time) / length);

export type PetFrame = {
  motion: PetMotion;
  pose: Pose;
  bubble?: { cue: PetCue; fading: boolean };
};

export class PetAnimationController {
  private scene: PetScene = {};
  private readonly seen = new Set<string>();
  private movement: Movement = { name: 'idle', key: 'base:idle', onset: 0 };
  private pose: Pose = neutral;
  private from: Pose = neutral;
  private blendAt: number = 0;
  private hoverAt = 0;
  private gaze = { x: 0, y: 0 };
  private gazeDrift = 0;
  private lastInteraction = 0;
  private signal?: Episode;
  private interaction?: Episode;
  private ambient?: Episode;
  private dragging = false;
  private blinkAt: number;
  private wanderAt: number;
  private glanceAt: number;
  private lastWorkHintAt = -Infinity;
  private origin: number;
  private lastFrame: number;

  constructor(
    now: number,
    private readonly random: () => number = Math.random,
  ) {
    this.origin = this.lastFrame = this.lastInteraction = now;
    this.blinkAt = now + this.range(1200, 3000);
    this.wanderAt = now + this.range(7500, 11300);
    this.glanceAt = now + this.range(3700, 6500);
  }

  setScene(scene: PetScene, now: number): void {
    this.scene = scene;
    const cue = scene.cue;
    if (
      (scene.quiet && !playerCue(this.signal?.kind)) ||
      (this.signal?.kind === 'work-start' && this.signal.key !== 'start:' + scene.work?.id)
    )
      this.signal = undefined;
    if (!cue || this.seen.has(cue.id)) return;
    this.seen.add(cue.id);
    if (this.seen.size > 96) this.seen.delete(this.seen.values().next().value!);
    if (scene.quiet && !playerCue(cue.kind)) return;
    if (cue.kind === 'work-start') {
      if (now - this.lastWorkHintAt < 45_000 || !scene.work) return;
      this.lastWorkHintAt = now;
    }
    this.lastInteraction = now;
    const name =
      cue.kind === 'complete'
        ? 'celebration'
        : cue.kind === 'reward' || playerCue(cue.kind)
          ? 'happy'
          : cue.kind === 'work-start'
            ? 'thinking'
            : 'reminder';
    this.signal = {
      name,
      key: cue.id,
      cue,
      kind: cue.kind,
      onset: now,
      until: now + (name === 'celebration' ? 4100 : name === 'reminder' ? 5200 : 3200),
    };
  }

  point(x: number, y: number, now: number): void {
    this.gaze = { x, y };
    this.hoverAt = now;
    this.lastInteraction = now;
  }

  tap(now: number): void {
    this.lastInteraction = now;
    this.interaction = {
      name: 'happy',
      key: 'tap:' + now,
      onset: now,
      until: now + 1650,
      cue: { id: 'tap:' + now, kind: 'tap', text: '你找我呀？', page: 'today' },
    };
  }

  drag(active: boolean, now: number): void {
    this.dragging = active;
    this.lastInteraction = now;
    this.interaction = active
      ? undefined
      : {
          name: 'interact',
          key: 'land:' + now,
          onset: now,
          until: now + 750,
        };
  }

  pause(): void {
    this.hoverAt = 0;
    this.dragging = false;
    this.signal = undefined;
    this.interaction = undefined;
    this.ambient = undefined;
  }

  resetClock(now: number): void {
    const elapsed = Math.max(0, now - this.lastFrame);
    this.blendAt += elapsed;
    this.blinkAt += elapsed;
    this.wanderAt += elapsed;
    this.glanceAt += elapsed;
    this.lastInteraction += elapsed;
    this.origin += elapsed;
    this.lastFrame = now;
  }

  frame(now: number, reduce = false): PetFrame {
    const movement = this.choose(now);
    const changed = movement.key !== this.movement.key;
    if (changed) {
      this.from = this.pose;
      this.blendAt = now;
      this.movement = movement;
    }
    const target = this.calculate(movement, now, reduce);
    const mix = reduce ? 1 : 1 - (1 - clamp01((now - this.blendAt) / 190)) ** 3;
    // 新状态从上一帧关节姿态开始。每一帧只有一个状态能够写入关节。
    this.pose = Object.fromEntries(
      poseKeys.map((key) => [key, this.from[key] + (target[key] - this.from[key]) * mix]),
    ) as Pose;
    this.lastFrame = now;
    const opinion = this.signal ?? this.interaction;
    const bubble =
      opinion?.cue && now < opinion.until && !this.dragging
        ? { cue: opinion.cue, fading: now >= opinion.until - 380 }
        : undefined;
    return { motion: movement.name, pose: this.pose, bubble };
  }

  private range(min: number, max: number): number {
    return min + (max - min) * this.random();
  }

  private choose(now: number): Movement {
    if (this.signal && now >= this.signal.until) this.signal = undefined;
    if (this.interaction && now >= this.interaction.until) this.interaction = undefined;
    if (this.ambient && now >= this.ambient.until) this.ambient = undefined;
    const base = (name: PetMotion): Movement => ({
      name,
      key: 'base:' + name,
      onset: this.movement.name === name ? this.movement.onset : now,
    });
    if (this.dragging) return { ...base('interact'), key: 'dragging' };
    if (this.interaction) return this.interaction;
    if (this.signal?.name === 'reminder') return this.signal;
    if (this.scene.work) return base(this.scene.work.motion);
    if (this.signal) return this.signal;
    const feeling = this.scene.feeling;
    if (feeling === 'resting') return base(feeling);
    const inactive = now - this.lastInteraction;
    if (inactive >= 98000 || (feeling === 'sleepy' && this.movement.name === 'sleeping'))
      return base('sleeping');
    if (inactive >= 92000 || feeling === 'sleepy') {
      if (this.movement.name === 'sleepy' && now - this.movement.onset >= 5200)
        return base('sleeping');
      return base('sleepy');
    }
    if (this.hoverAt && now - this.hoverAt < 850) return base('curious');
    if (feeling === 'happy' || feeling === 'hungry') return base(feeling);
    if (!this.ambient && now >= this.wanderAt) {
      const name = (['stretch', 'curious', 'sleepy'] as const)[Math.floor(this.range(0, 3))]!;
      this.wanderAt = now + this.range(17000, 29000);
      this.ambient = { name, key: 'ambient:' + now, onset: now, until: now + 3100 };
    }
    return this.ambient ?? base('idle');
  }

  private calculate(movement: Movement, now: number, reduce: boolean): Pose {
    const time = (now - this.origin) / 1000;
    const phase = Math.max(0, now - movement.onset) / 1000;
    if (now >= this.glanceAt) {
      this.glanceAt = now + this.range(3400, 7200);
      this.gazeDrift = this.range(-3, 3);
    }
    if (now >= this.blinkAt + 190) this.blinkAt = now + this.range(1800, 4800);
    const blink =
      now >= this.blinkAt ? 1 - Math.sin(Math.PI * clamp01((now - this.blinkAt) / 190)) ** 2 : 1;
    const down = wave(time, 4.15);
    const breath = reduce ? 0 : down;
    const gazeX = this.hoverAt && now - this.hoverAt < 1000 ? this.gaze.x : this.gazeDrift;
    const gazeY = this.hoverAt && now - this.hoverAt < 1000 ? this.gaze.y : 0;
    const result: Pose = {
      ...neutral,
      y: -1.3 * breath,
      bodyY: 1 + breath * 0.022,
      headY: -1.2 * breath,
      headAngle: reduce ? 0 : wave(time, 6.3) * 1.35,
      earL: reduce ? 0 : -wave(time + 0.3, 4) * 2.5,
      earR: reduce ? 0 : wave(time + 0.5, 4.4) * 2.6,
      tail: reduce ? 0 : wave(time + 0.5, 3.8) * 6.3,
      gazeX,
      gazeY,
      open: reduce ? 1 : blink,
    };
    const swing = reduce ? 0 : wave(phase, 1.25);
    const leap = reduce ? 0 : Math.abs(wave(phase, 0.95));
    const stretch = Math.sin(Math.PI * clamp01(phase / 2.8));
    switch (movement.name) {
      case 'idle':
        break;
      case 'curious':
        Object.assign(result, {
          x: gazeX * 1.2,
          y: -2,
          bodyAngle: gazeX + 3,
          bodyY: 1.035,
          headAngle: 9 + gazeX,
          headX: gazeX * 1.15,
          headY: 1,
          eyebrow: -1.8,
          earL: -9,
          earR: 11,
          armR: -12,
        });
        break;
      case 'happy':
      case 'celebration':
        if (movement.key === 'base:happy') {
          Object.assign(result, { smile: 0.9, headY: -2.5, earL: -5, earR: 5 });
          break;
        }
        Object.assign(result, {
          y: -leap * (movement.name === 'celebration' ? 17 : 11),
          bodyAngle: swing * 7.5,
          bodyY: 1 + leap * 0.07,
          bodyX: 1 - leap * 0.034,
          headAngle: -swing * 10,
          armL: 34 + swing * 21,
          armR: -37 + swing * 21,
          footL: swing * 17,
          footR: -swing * 17,
          smile: 1,
          earL: swing * 15,
          earR: -swing * 15,
          tail: swing * 19,
          stars: 1,
          treat: movement.kind === 'feed' ? 1 : 0,
          kite: movement.kind === 'toy' ? 1 : 0,
          effectRise: reduce ? 0 : -6 - ((phase * 3.4) % 10),
        });
        break;
      case 'hungry':
        Object.assign(result, {
          headAngle: -5 + swing * 2,
          headY: 2,
          armL: 49 + swing * 8,
          armR: -42 + swing * 8,
          gazeY: 3,
          earL: -5,
          earR: 5,
        });
        break;
      case 'resting':
        Object.assign(result, {
          y: 2 - 1.6 * breath,
          bodyX: 1.035,
          bodyY: 0.925 + breath * 0.023,
          headY: 6 - breath,
          headAngle: 4,
          armL: 13,
          armR: -13,
          open: 0,
          earL: -11,
          earR: 12,
          tail: 10,
        });
        break;
      case 'thinking':
        Object.assign(result, {
          headAngle: -13,
          headY: -3,
          gazeX: -4,
          gazeY: -3,
          armR: -53 + swing * 4,
          earL: -7,
          earR: 9,
          thought: 0.94,
          eyebrow: -2.5,
          effectRise: swing * 2,
        });
        break;
      case 'working':
        Object.assign(result, {
          headAngle: 2,
          headY: 4 + swing * 2.5,
          gazeX: 0,
          gazeY: 4,
          open: blink * 0.83,
          bodyY: 0.98,
          armL: 26 + swing * 16,
          armR: -25 + swing * 16,
          computer: 1,
          typing: 0.3 + 0.6 * Math.abs(swing),
          earL: -4,
          earR: 4,
        });
        break;
      case 'sleepy': {
        const tired = Math.min(1, phase / 1.55);
        Object.assign(result, {
          headAngle: -9 - tired * 7,
          headY: 4 + tired * 6,
          bodyY: 0.97 - 0.035 * tired,
          open: blink * Math.max(0.12, 0.7 - tired * 0.42),
          yawn: reduce ? 0.85 : Math.sin(Math.PI * clamp01(phase / 2.25)),
          armR: -48 * (reduce ? 1 : Math.sin(Math.PI * clamp01((phase - 0.55) / 2))),
          earL: -13,
          earR: 12,
          tail: 6,
        });
        break;
      }
      case 'sleeping':
        Object.assign(result, {
          headY: 10 - breath * 2,
          headAngle: -17,
          open: 0,
          bodyY: 0.925 + breath * 0.025,
          bodyAngle: -4,
          earL: -15,
          earR: 17,
          tail: 12,
          zzz: 0.9,
          effectRise: -4 - breath * 3,
        });
        break;
      case 'stretch':
        Object.assign(result, {
          armL: 94 * stretch,
          armR: -94 * stretch,
          headY: -5 * stretch,
          bodyY: 1 + 0.095 * stretch,
          footL: -12 * stretch,
          footR: 12 * stretch,
          open: blink * (1 - 0.8 * stretch),
          earL: -9 * stretch,
          earR: 9 * stretch,
        });
        break;
      case 'reminder':
        if (movement.kind === 'rest')
          Object.assign(result, {
            armL: 103 * (reduce ? 1 : stretch),
            armR: -102 * (reduce ? 1 : stretch),
            headY: -7 * stretch,
            bodyY: 1 + 0.12 * stretch,
            bodyX: 1 - 0.035 * stretch,
            footL: -10 * stretch,
            footR: 10 * stretch,
            smile: 0.86,
          });
        else if (movement.kind === 'water')
          Object.assign(result, {
            cup: 1,
            lift: 14 + swing * 4,
            armR: -43,
            headAngle: 8,
            gazeX: 4,
            gazeY: -1,
            smile: 0.65,
          });
        else if (movement.kind === 'course')
          Object.assign(result, {
            book: 1,
            armL: 78 + swing * 12,
            armR: -35,
            headAngle: -11,
            gazeX: -4,
            gazeY: -3,
          });
        else
          Object.assign(result, {
            armL: 42 + swing * 12,
            headAngle: -8,
            eyebrow: -2,
            thought: 0.55,
          });
        break;
      case 'interact':
        if (this.dragging)
          Object.assign(result, {
            x: gazeX,
            headAngle: gazeX * 2,
            bodyAngle: gazeX * 2.8,
            armL: 40 + swing * 14,
            armR: -40 - swing * 14,
            footL: 15,
            footR: -14,
            earL: -11 - swing * 5,
            earR: 11 + swing * 6,
          });
        else {
          const spring = reduce ? 0 : Math.exp(-phase * 5.7) * wave(phase, 0.3);
          Object.assign(result, {
            y: -spring * 11,
            bodyX: 1 - spring * 0.13,
            bodyY: 1 + spring * 0.14,
            headAngle: spring * 10,
            tail: spring * 27,
          });
        }
        break;
    }
    return result;
  }
}

export function buildPetRig(svg: SVGSVGElement) {
  const joints = new Map(
    Array.from(svg.querySelectorAll<SVGElement>('[data-joint]'), (element) => [
      element.dataset.joint!,
      element,
    ]),
  );
  const rotation = (angle: number, x: number, y: number) => `rotate(${angle.toFixed(2)} ${x} ${y})`;
  const translation = (x: number, y: number) => `translate(${x.toFixed(2)} ${y.toFixed(2)})`;
  const t = (name: string, transform: string) =>
    joints.get(name)?.setAttribute('transform', transform);
  const hasGrin = joints.has('grin');
  const opacity = (name: string, alpha: number) =>
    joints.get(name)?.setAttribute('opacity', clamp01(alpha).toFixed(2));
  return (pose: Pose) => {
    t(
      'body',
      `${translation(pose.x, pose.y)} ${rotation(pose.bodyAngle, 100, 155)} translate(100 169) scale(${pose.bodyX.toFixed(3)} ${pose.bodyY.toFixed(3)}) translate(-100 -169)`,
    );
    t(
      'shadow',
      `translate(99 176) scale(${(1 + pose.y * 0.014).toFixed(3)} 1) translate(-99 -176)`,
    );
    t('head', translation(pose.headX, pose.headY) + ' ' + rotation(pose.headAngle, 100, 124));
    for (const [name, angle, x, y] of [
      ['earL', pose.earL, 71, 59],
      ['earR', pose.earR, 129, 58],
      ['armL', pose.armL, 69, 129],
      ['armR', pose.armR, 130, 129],
      ['footL', pose.footL, 82, 154],
      ['footR', pose.footR, 117, 154],
      ['tail', pose.tail, 133, 147],
    ] as const)
      t(name, rotation(angle, x, y));
    const open = pose.open * (1 - pose.smile);
    for (const [name, x] of [
      ['eyeL', 75],
      ['eyeR', 125],
    ] as const) {
      opacity(name, open < 0.04 ? 0 : 1);
      t(
        name,
        `translate(${x} 97) scale(1 ${Math.max(0.01, open).toFixed(3)}) translate(-${x} -97)`,
      );
    }
    t('pupilL', translation(pose.gazeX, pose.gazeY));
    t('pupilR', translation(pose.gazeX, pose.gazeY));
    t('browL', translation(0, pose.eyebrow));
    t('browR', translation(0, pose.eyebrow));
    opacity('lids', (1 - clamp01(open * 3)) * (1 - pose.smile));
    opacity('smilingEyes', pose.smile);
    opacity('mouth', (1 - pose.yawn) * (hasGrin ? 1 - pose.smile : 1));
    opacity('grin', pose.smile);
    opacity('yawn', pose.yawn);
    opacity('computer', pose.computer);
    opacity('typing', pose.typing);
    opacity('cup', pose.cup);
    t('cup', translation(-5, -pose.lift) + ' ' + rotation(-11, 140, 134));
    opacity('book', pose.book);
    opacity('treat', pose.treat);
    opacity('kite', pose.kite);
    for (const [name, alpha] of [
      ['thought', pose.thought],
      ['zzz', pose.zzz],
      ['stars', pose.stars],
    ] as const) {
      opacity(name, alpha);
      t(name, translation(0, pose.effectRise));
    }
  };
}
