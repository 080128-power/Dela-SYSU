import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { PetArt, petNames } from './pet-art';
import {
  buildPetRig,
  PetAnimationController,
  type PetCue,
  type PetFrame,
  type PetScene,
} from './pet-animation';
import type { CompanionPet, PetDragPhase } from '../contract';
import type { PetOutfit } from '../care-contract';

type Gesture = { id: number; x: number; y: number; dragging: boolean };

export function PetStage({
  pet,
  outfit,
  visible,
  expanded,
  scene,
  onOpen,
  onDrag,
}: {
  pet: CompanionPet;
  outfit?: PetOutfit;
  visible: boolean;
  expanded: boolean;
  scene: PetScene;
  onOpen: (page: PetCue['page']) => void;
  onDrag: (phase: PetDragPhase) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [controller] = useState(() => new PetAnimationController(performance.now()));
  const [bubble, setBubble] = useState<PetFrame['bubble']>();

  useEffect(() => {
    controller.setScene(scene, performance.now());
  }, [controller, scene]);

  useEffect(() => {
    const node = stage.current;
    const svg = node?.querySelector<SVGSVGElement>(`svg[data-pet="${pet}"]`);
    if (!node || !svg) return;
    const apply = buildPetRig(svg);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let request = 0;
    let last = 0;
    let priorBubble: string | undefined;
    let priorMotion = '';
    const frame = (time: number) => {
      if (time - last >= 30) {
        const next = controller.frame(time, reduced.matches);
        apply(next.pose);
        last = time;
        if (priorMotion !== next.motion) {
          node.dataset.motion = next.motion;
          priorMotion = next.motion;
        }
        const nextBubble = next.bubble ? next.bubble.cue.id + String(next.bubble.fading) : '';
        if (nextBubble !== priorBubble) {
          priorBubble = nextBubble;
          setBubble(next.bubble);
        }
      }
      request = requestAnimationFrame(frame);
    };
    const sync = () => {
      cancelAnimationFrame(request);
      const active = visible && document.visibilityState !== 'hidden';
      node.dataset.animating = String(active);
      if (active) {
        controller.resetClock(performance.now());
        request = requestAnimationFrame(frame);
      } else {
        controller.pause();
        priorBubble = undefined;
      }
    };
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => {
      cancelAnimationFrame(request);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [controller, pet, visible]);

  function point(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse') {
      const bounds = stage.current?.querySelector('svg')?.getBoundingClientRect();
      if (bounds?.width) {
        const limit = (number: number) => Math.max(-4.8, Math.min(number, 4.8));
        controller.point(
          limit(((event.clientX - bounds.x) / bounds.width - 0.5) * 9),
          limit(((event.clientY - bounds.y) / bounds.height - 0.49) * 7),
          performance.now(),
        );
      }
    }
    const active = gesture.current;
    if (!active || active.dragging || active.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - active.x, event.clientY - active.y) < 5) return;
    active.dragging = true;
    controller.drag(true, performance.now());
    onDrag('move');
  }

  function end(pointer: number, interrupted: boolean) {
    const active = gesture.current;
    if (!active || active.id !== pointer) return;
    gesture.current = null;
    onDrag(interrupted ? 'cancel' : 'drop');
    if (active.dragging) controller.drag(false, performance.now());
    if (!interrupted && !active.dragging) {
      controller.tap(performance.now());
      if (!expanded) onOpen('today');
    }
  }

  return (
    <div ref={stage} className="living-pet-stage" onPointerMove={point} data-motion="idle">
      <div className="living-pet-speech">
        {visible && bubble && (
          <button
            key={bubble.cue.id}
            className="living-pet-bubble"
            type="button"
            title={bubble.cue.text}
            data-fading={bubble.fading}
            onClick={() => onOpen(bubble.cue.page)}
          >
            {bubble.cue.text}
          </button>
        )}
      </div>
      <button
        type="button"
        className="living-pet-puppet"
        aria-label={expanded ? `和${petNames[pet]}互动` : '展开桌面伙伴'}
        onClick={(event) => {
          if (event.detail !== 0) return;
          controller.tap(performance.now());
          if (!expanded) onOpen('today');
        }}
        onPointerDown={(event) => {
          if (event.button !== 0 || !event.isPrimary) return;
          if (expanded) {
            controller.tap(performance.now());
            return;
          }
          gesture.current = {
            id: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            dragging: false,
          };
          event.currentTarget.setPointerCapture(event.pointerId);
          onDrag('arm');
        }}
        onPointerUp={(event) => end(event.pointerId, false)}
        onPointerCancel={(event) => end(event.pointerId, true)}
        onLostPointerCapture={(event) => end(event.pointerId, true)}
      >
        <PetArt pet={pet} outfit={outfit} />
      </button>
    </div>
  );
}
