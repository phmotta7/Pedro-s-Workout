'use client';

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  ArrowUp,
  BarChart3,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  Cloud,
  CloudCheck,
  CloudOff,
  Download,
  Dumbbell,
  ExternalLink,
  House,
  ListChecks,
  LogOut,
  Moon,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Repeat2,
  Scale,
  Settings,
  Target,
  Timer,
  Trash2,
  Undo2,
  X,
  Zap,
} from 'lucide-react';

const ICONS = {
  arrowRight: ArrowRight,
  arrowUp: ArrowUp,
  camera: Camera,
  chart: BarChart3,
  check: Check,
  chevronDown: ChevronDown,
  chevronUp: ChevronUp,
  circleCheck: CircleCheck,
  cloud: Cloud,
  cloudCheck: CloudCheck,
  cloudOff: CloudOff,
  download: Download,
  dumbbell: Dumbbell,
  external: ExternalLink,
  house: House,
  list: ListChecks,
  logout: LogOut,
  moon: Moon,
  minus: Plus,
  pause: Pause,
  pencil: Pencil,
  play: Play,
  plus: Plus,
  refresh: RefreshCw,
  repeat: Repeat2,
  scale: Scale,
  settings: Settings,
  target: Target,
  timer: Timer,
  trash: Trash2,
  undo: Undo2,
  x: X,
  zap: Zap,
} as const;

export type MorphIconName = keyof typeof ICONS;

/**
 * Troca de ícone com cruzamento rápido + desfoque (≈160 ms).
 * O ícone antigo e o novo se sobrepõem; usa apenas opacity/filter/transform.
 */
export function MorphIcon({
  name,
  size = 22,
  strokeWidth = 2.2,
  className,
}: {
  name: MorphIconName;
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const Icon = ICONS[name];
  const hidden = reduce ? { opacity: 0 } : { opacity: 0, filter: 'blur(5px)', scale: 0.55 };
  const shown = reduce ? { opacity: 1 } : { opacity: 1, filter: 'blur(0px)', scale: 1 };

  return (
    <span className={`morph-icon ${className ?? ''}`} style={{ width: size, height: size }} aria-hidden="true">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={name}
          className="morph-icon-layer"
          initial={hidden}
          animate={shown}
          exit={hidden}
          transition={{ duration: 0.16, ease: [0.2, 0, 0, 1] }}
        >
          {/* "minus" reaproveita o traço do Plus, girado 90° */}
          <Icon size={size} strokeWidth={strokeWidth} style={name === 'minus' ? { transform: 'rotate(90deg)' } : undefined} />
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <span className="brand-mark" style={{ width: size, height: size, borderRadius: size * 0.3 }} aria-hidden="true">
      <Dumbbell size={size * 0.58} strokeWidth={2.6} />
    </span>
  );
}

export function Pill({
  children,
  tone = 'neutral',
  className,
}: {
  children: React.ReactNode;
  tone?: 'neutral' | 'accent' | 'outline' | 'danger';
  className?: string;
}) {
  return <span className={`pill pill--${tone} ${className ?? ''}`}>{children}</span>;
}

export function SectionTitle({
  children,
  action,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="section-title">
      <h2>{children}</h2>
      {action}
    </div>
  );
}
