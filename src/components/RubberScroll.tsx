'use client';

import { animate, motion, useMotionValue, useReducedMotion } from 'motion/react';
import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Área de rolagem com "rubber band" nas pontas:
 * ao puxar além do topo ou do fim, o conteúdo resiste progressivamente
 * (fórmula de borracha da Apple) e volta com uma mola curta ao soltar o dedo.
 * O scroll normal não é alterado.
 */
export function RubberScroll({
  children,
  className,
  resetKey,
  ariaLabel,
}: {
  children: ReactNode;
  className?: string;
  /** Quando muda, volta ao topo (troca de aba). */
  resetKey?: string | number;
  ariaLabel?: string;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const y = useMotionValue(0);
  const reduce = useReducedMotion();

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [resetKey]);

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;

    let startY = 0;
    let lastY = 0;
    let lastT = 0;
    let velocity = 0;
    let tracking = false;
    let pulling = false;
    let offset = 0;

    const rubberband = (overshoot: number, dimension: number, constant = 0.55) =>
      (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        tracking = false;
        return;
      }
      y.stop();
      tracking = true;
      pulling = false;
      offset = 0;
      startY = e.touches[0].clientY;
      lastY = startY;
      lastT = performance.now();
      velocity = 0;
    };

    const onMove = (e: TouchEvent) => {
      if (!tracking || e.touches.length !== 1) return;
      const fingerY = e.touches[0].clientY;
      const dy = fingerY - startY;
      const atTop = scroller.scrollTop <= 0;
      const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1.5;

      let overshoot = 0;
      if (atTop && dy > 0) overshoot = dy;
      else if (atBottom && dy < 0) overshoot = dy;

      if (overshoot !== 0) {
        // Impede o "puxar para atualizar" nativo enquanto estamos no limite.
        if (e.cancelable) e.preventDefault();
        pulling = true;
        offset = rubberband(overshoot, scroller.clientHeight || 640);
        if (reduce) offset = Math.min(offset, 24);
        y.set(offset);
      } else if (pulling) {
        pulling = false;
        offset = 0;
        y.set(0);
      }

      const now = performance.now();
      const dt = now - lastT;
      if (dt > 0) {
        velocity = ((fingerY - lastY) / dt) * 1000;
        lastY = fingerY;
        lastT = now;
      }
    };

    const finish = () => {
      if (!tracking) return;
      tracking = false;
      if (pulling || offset !== 0) {
        pulling = false;
        const from = offset;
        offset = 0;
        if (reduce) {
          y.set(0);
        } else {
          // Mola com leve bounce só porque houve gesto com velocidade (damping ≈ 0.8).
          y.set(from);
          const carried = Math.max(-1800, Math.min(1800, velocity));
          animate(y, 0, {
            type: 'spring',
            bounce: 0.2,
            duration: 0.5,
            velocity: carried,
          });
        }
      }
    };

    scroller.addEventListener('touchstart', onStart, { passive: true });
    scroller.addEventListener('touchmove', onMove, { passive: false });
    scroller.addEventListener('touchend', finish, { passive: true });
    scroller.addEventListener('touchcancel', finish, { passive: true });
    return () => {
      scroller.removeEventListener('touchstart', onStart);
      scroller.removeEventListener('touchmove', onMove);
      scroller.removeEventListener('touchend', finish);
      scroller.removeEventListener('touchcancel', finish);
    };
  }, [reduce, y]);

  return (
    <div ref={scrollRef} className={`screen-scroll ${className ?? ''}`} aria-label={ariaLabel}>
      <motion.div style={{ y }} className="screen-inner">
        {children}
      </motion.div>
    </div>
  );
}
