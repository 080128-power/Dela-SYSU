import { describe, expect, it } from 'vitest';
import { PetAnimationController, type PetCue } from './pet-animation';

const cue = (kind: PetCue['kind'], id: string = kind): PetCue => ({
  id,
  kind,
  text: kind,
  page: 'today',
});

describe('living-pet animation', () => {
  it('renders food and toy states only for their explicit actions', () => {
    const controller = new PetAnimationController(0, () => 0.3);
    controller.setScene({ cue: cue('feed'), quiet: true }, 100);
    expect(controller.frame(100).motion).toBe('happy');
    expect(controller.frame(350).pose.treat).toBe(1);
    expect(controller.frame(350).pose.kite).toBe(0);
    controller.setScene({ cue: cue('toy'), quiet: true }, 400);
    controller.frame(400);
    expect(controller.frame(680, true).pose.kite).toBe(1);
    expect(controller.frame(680, true).pose.treat).toBe(0);
  });
  it('breathes and turns its ears independently before the first interaction', () => {
    const controller = new PetAnimationController(0, () => 0);
    const appearance = controller.frame(230).pose;
    const moving = controller.frame(760).pose;
    expect(moving.bodyY).not.toBe(appearance.bodyY);
    expect(moving.earL).not.toBe(appearance.earL);
    expect(moving.tail).not.toBe(appearance.tail);
    expect(controller.frame(1_295).pose.open).toBeLessThan(0.04);
    expect(controller.frame(1_395).pose.open).toBeGreaterThan(0.95);
    expect(controller.frame(7_510).motion).toBe('stretch');
    expect(controller.frame(8_750).pose.armL).toBeGreaterThan(60);
    expect(controller.frame(11_000).motion).toBe('idle');
  });

  it('blends from the preceding pose and follows the pointer', () => {
    const controller = new PetAnimationController(0, () => 0.12);
    const prior = controller.frame(500);
    controller.point(4, -3, 501);
    const transition = controller.frame(501);
    expect(transition.motion).toBe('curious');
    expect(transition.pose).toEqual(prior.pose);
    expect(controller.frame(750).pose.gazeX).toBe(4);
    expect(controller.frame(751).pose.headAngle).toBeGreaterThan(9);
  });

  it('prioritizes active work and drag, then celebrates each completion once', () => {
    const controller = new PetAnimationController(0, () => 0.3);
    controller.setScene({ work: { id: 'task', motion: 'thinking' } }, 100);
    expect(controller.frame(100).motion).toBe('thinking');
    expect(controller.frame(380).pose.thought).toBeGreaterThan(0.8);
    controller.setScene({ work: { id: 'task', motion: 'working' } }, 400);
    expect(controller.frame(500).motion).toBe('working');
    expect(controller.frame(850).pose.computer).toBe(1);
    controller.drag(true, 900);
    expect(controller.frame(900).motion).toBe('interact');
    controller.drag(false, 1000);
    expect(controller.frame(1200).motion).toBe('interact');
    expect(controller.frame(1800).motion).toBe('working');
    const done = cue('complete');
    controller.setScene({ cue: done }, 1900);
    expect(controller.frame(1900).motion).toBe('celebration');
    expect(controller.frame(2030).bubble?.fading).toBe(false);
    expect(controller.frame(5700).bubble?.fading).toBe(true);
    controller.setScene({ cue: done }, 6100);
    expect(controller.frame(6100).motion).toBe('idle');
    expect(controller.frame(6100).bubble).toBeUndefined();
  });

  it('shows different reminder props and stops speech during quiet mode', () => {
    const controller = new PetAnimationController(0, () => 0.25);
    controller.setScene({ cue: cue('rest') }, 200);
    expect(controller.frame(200).motion).toBe('reminder');
    const stretch = controller.frame(1_400);
    expect(stretch.pose.armL).toBeGreaterThan(75);
    controller.setScene({ cue: cue('water') }, 2_000);
    controller.frame(2_000);
    expect(controller.frame(2_300).pose.cup).toBe(1);
    controller.setScene({ cue: cue('course') }, 3_000);
    controller.frame(3_000);
    expect(controller.frame(3_300).pose.book).toBe(1);
    controller.setScene({ cue: cue('todo'), quiet: true }, 3_350);
    expect(controller.frame(3_500).bubble).toBeUndefined();
  });

  it('uses static expressions with reduced motion and sleeps after prolonged inactivity', () => {
    const controller = new PetAnimationController(0, () => 0.8);
    expect(controller.frame(510, true).pose.bodyY).toBe(1);
    expect(controller.frame(92_100).motion).toBe('sleepy');
    expect(controller.frame(93_000).pose.yawn).toBeGreaterThan(0.5);
    expect(controller.frame(98_500).motion).toBe('sleeping');
    expect(controller.frame(99_000).pose.open).toBe(0);
    controller.tap(99_100);
    expect(controller.frame(99_100).motion).toBe('happy');
    expect(controller.frame(99_400).bubble?.cue.text).toBe('你找我呀？');
  });

  it('discards transient speech and drag on pause, and resumes active work', () => {
    const controller = new PetAnimationController(0, () => 0.25);
    const reminder = cue('water');
    controller.setScene({ cue: reminder }, 200);
    expect(controller.frame(500).bubble?.cue).toEqual(reminder);
    controller.drag(true, 550);
    expect(controller.frame(600).motion).toBe('interact');
    controller.pause();
    controller.resetClock(900);
    controller.setScene({ cue: reminder, work: { id: 'task', motion: 'working' } }, 900);
    const resumed = controller.frame(910);
    expect(resumed.bubble).toBeUndefined();
    expect(resumed.motion).toBe('working');
  });

  it('uses rest and hunger poses without sending extra reminders', () => {
    const controller = new PetAnimationController(0, () => 0.4);
    controller.setScene({ feeling: 'hungry' }, 100);
    expect(controller.frame(100).motion).toBe('hungry');
    expect(controller.frame(460).bubble).toBeUndefined();
    controller.setScene({ feeling: 'resting' }, 600);
    expect(controller.frame(600).motion).toBe('resting');
    expect(controller.frame(890, true).pose.open).toBe(0);
    controller.setScene({ feeling: 'resting', work: { id: 'task', motion: 'working' } }, 950);
    expect(controller.frame(970).motion).toBe('working');
    controller.setScene({ feeling: 'happy' }, 1300);
    expect(controller.frame(1320).motion).toBe('happy');
    expect(controller.frame(1600, true).pose.stars).toBe(0);
  });

  it('shows truthful start speech briefly and removes it on completion or cancellation', () => {
    const controller = new PetAnimationController(0, () => 0.4);
    const start = cue('work-start', 'start:first');
    controller.setScene({ cue: start, work: { id: 'first', motion: 'thinking' } }, 100);
    expect(controller.frame(300).bubble?.cue).toEqual(start);
    controller.setScene({ work: { id: 'first', motion: 'working' } }, 500);
    expect(controller.frame(600).motion).toBe('working');
    expect(controller.frame(600).bubble?.cue).toEqual(start);
    controller.setScene({}, 700);
    expect(controller.frame(700).bubble).toBeUndefined();
    const another = cue('work-start', 'start:second');
    controller.setScene({ cue: another, work: { id: 'second', motion: 'working' } }, 1200);
    expect(controller.frame(1500).bubble).toBeUndefined();
    const third = cue('work-start', 'start:third');
    controller.setScene({ cue: third, work: { id: 'third', motion: 'working' } }, 50_000);
    expect(controller.frame(50_500).bubble?.cue).toEqual(third);
    expect(controller.frame(53_300).bubble).toBeUndefined();
  });
});
