import { AlertTriangle, Bell, BellOff, CheckCircle2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export type ToastVariant = 'success' | 'wicket' | 'alerts_on' | 'alerts_off' | 'info';

export interface ToastItem {
  id: number;
  variant: ToastVariant;
  title: string;
  message: string;
}

const VARIANT_STYLES: Record<
  ToastVariant,
  { border: string; iconBg: string; iconColor: string; bar: string; Icon: typeof CheckCircle2 }
> = {
  success: {
    border: 'border-emerald-200',
    iconBg: 'bg-emerald-50',
    iconColor: 'text-[#009270]',
    bar: 'bg-[#009270]',
    Icon: CheckCircle2,
  },
  wicket: {
    border: 'border-rose-200',
    iconBg: 'bg-rose-50',
    iconColor: 'text-rose-600',
    bar: 'bg-rose-600',
    Icon: AlertTriangle,
  },
  alerts_on: {
    border: 'border-emerald-200',
    iconBg: 'bg-emerald-50',
    iconColor: 'text-[#009270]',
    bar: 'bg-[#009270]',
    Icon: Bell,
  },
  alerts_off: {
    border: 'border-slate-200',
    iconBg: 'bg-slate-100',
    iconColor: 'text-slate-600',
    bar: 'bg-slate-400',
    Icon: BellOff,
  },
  info: {
    border: 'border-amber-200',
    iconBg: 'bg-amber-50',
    iconColor: 'text-amber-600',
    bar: 'bg-amber-500',
    Icon: Bell,
  },
};

interface Props {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}

export function ToastContainer({ toasts, onDismiss }: Props) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 top-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const style = VARIANT_STYLES[toast.variant];
          const Icon = style.Icon;
          return (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, x: 32, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.96 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              role="status"
              className={`pointer-events-auto relative overflow-hidden rounded-xl border bg-white/95 p-3.5 shadow-lg backdrop-blur-md ${style.border}`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${style.iconBg} ${style.iconColor}`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1 pt-0.5">
                  <p className="text-[13px] font-semibold leading-tight text-slate-900">
                    {toast.title}
                  </p>
                  <p className="mt-0.5 text-[12px] leading-snug text-slate-600">
                    {toast.message}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onDismiss(toast.id)}
                  aria-label="Dismiss notification"
                  className="shrink-0 rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Subtle draining progress bar */}
              <motion.div
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{ duration: 4.5, ease: 'linear' }}
                className={`absolute bottom-0 left-0 right-0 h-[2.5px] origin-left ${style.bar}`}
              />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
