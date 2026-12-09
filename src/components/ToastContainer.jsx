import React from 'react';
import { CheckCircle2, Sparkles, Info, X } from 'lucide-react';

export default function ToastContainer({ toasts, onDismiss }) {
  if (!toasts || toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed right-4 bottom-36 z-50 flex w-full max-w-sm flex-col gap-2 pl-8 md:bottom-20"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.variant === 'success'
            ? CheckCircle2
            : toast.variant === 'ai'
              ? Sparkles
              : Info;

        const iconColor =
          toast.variant === 'success'
            ? 'text-emerald-600'
            : toast.variant === 'ai'
              ? 'text-[#4F46E5]'
              : 'text-[#64748B]';

        return (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto flex items-start gap-2.5 rounded-xl border border-[#E2E8F0] bg-white/95 px-3.5 py-2.5 text-xs text-[#0F172A] shadow-lg backdrop-blur-sm transition-all duration-200 animate-[fadeSlideIn_0.2s_ease-out]"
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} aria-hidden="true" />
            <span className="flex-1 leading-snug font-medium">{toast.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
