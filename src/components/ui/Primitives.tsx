import React from 'react';
import clsx from 'clsx';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, Loader2, RefreshCw } from 'lucide-react';

export type SemanticTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

/* ── AppButton ─────────────────────────────────────────────────────────────── */

export interface AppButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'tonal' | 'text' | 'danger';
  size?: 'md' | 'lg';
  loading?: boolean;
  fullWidth?: boolean;
  leftIcon?: React.ReactNode;
}

export function AppButton({
  variant = 'primary',
  size = 'lg',
  loading = false,
  fullWidth = false,
  leftIcon,
  disabled,
  className,
  type = 'button',
  children,
  ...rest
}: AppButtonProps) {
  const variantClasses: Record<NonNullable<AppButtonProps['variant']>, string> = {
    primary:
      'bg-primary text-on-primary hover:bg-primary-pressed active:bg-primary-pressed disabled:opacity-50',
    secondary:
      'bg-surface text-text-primary border border-border-strong hover:bg-surface-muted disabled:opacity-50',
    tonal:
      'bg-primary-container text-on-primary-container hover:opacity-90 disabled:opacity-50',
    text:
      'bg-transparent text-primary hover:bg-primary-container/50 disabled:opacity-50',
    danger:
      'bg-danger-bg text-danger-text border border-danger-outline hover:opacity-90 disabled:opacity-50',
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-xl px-5 font-semibold text-[14px] leading-5 transition-colors cursor-pointer disabled:cursor-not-allowed select-none',
        size === 'lg' ? 'min-h-[52px]' : 'min-h-[48px]',
        fullWidth && 'w-full',
        variantClasses[variant],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : leftIcon}
      <span>{children}</span>
    </button>
  );
}

/* ── Card ──────────────────────────────────────────────────────────────────── */

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  elevation?: 'e0' | 'e1';
  noPadding?: boolean;
}

export function Card({
  elevation = 'e0',
  noPadding = false,
  className,
  children,
  ...rest
}: CardProps) {
  return (
    <div
      className={clsx(
        'rounded-2xl bg-surface text-text-primary',
        elevation === 'e0' ? 'border border-border' : 'card-e1',
        !noPadding && 'p-4',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

/* ── StatusChip ────────────────────────────────────────────────────────────── */

export function StatusChip({
  tone = 'info',
  icon,
  children,
  className,
}: {
  tone?: SemanticTone;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const toneClasses: Record<SemanticTone, string> = {
    success: 'bg-success-bg text-success-text border-success-outline',
    warning: 'bg-warning-bg text-warning-text border-warning-outline',
    danger: 'bg-danger-bg text-danger-text border-danger-outline',
    info: 'bg-info-bg text-info-text border-info-outline',
    neutral: 'bg-surface-muted text-text-secondary border-border',
  };

  return (
    <span
      className={clsx(
        'inline-flex max-w-full shrink items-center gap-1.5 self-start rounded-full border px-2.5 py-0.5 text-[12px] leading-4 font-semibold',
        toneClasses[tone],
        className,
      )}
    >
      {icon}
      <span className="truncate">{children}</span>
    </span>
  );
}

/* ── AlertBanner (Semantic soft container + matching semantic border) ─────── */

export function AlertBanner({
  tone = 'info',
  title,
  children,
  action,
  role,
  className,
}: {
  tone?: Exclude<SemanticTone, 'neutral'>;
  title?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  role?: 'alert' | 'status';
  className?: string;
}) {
  const toneStyles = {
    success: {
      box: 'bg-success-bg text-success-text border-success-outline',
      Icon: CheckCircle2,
    },
    warning: {
      box: 'bg-warning-bg text-warning-text border-warning-outline',
      Icon: AlertTriangle,
    },
    danger: {
      box: 'bg-danger-bg text-danger-text border-danger-outline',
      Icon: AlertCircle,
    },
    info: {
      box: 'bg-info-bg text-info-text border-info-outline',
      Icon: Info,
    },
  }[tone];

  const IconComp = toneStyles.Icon;

  return (
    <div
      role={role}
      className={clsx(
        'flex flex-col gap-3 rounded-xl border p-3.5 text-[13px] leading-[18px]',
        toneStyles.box,
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <IconComp className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1">
          {title ? <p className="font-semibold text-[14px] leading-5">{title}</p> : null}
          <div className="text-current/95">{children}</div>
        </div>
      </div>
      {action ? <div className="pl-8">{action}</div> : null}
    </div>
  );
}

/* ── SegmentedControl ──────────────────────────────────────────────────────── */

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl border border-border-strong bg-surface-muted p-1 min-h-[48px]"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={clsx(
              'min-h-[40px] rounded-lg px-3 text-[14px] leading-5 font-semibold transition-colors cursor-pointer',
              active
                ? 'bg-surface text-primary shadow-xs'
                : 'text-text-secondary hover:text-text-primary',
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/* ── EmptyState ────────────────────────────────────────────────────────────── */

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center justify-center px-6 py-10 text-center">
      <div
        className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary-container text-primary"
        aria-hidden="true"
      >
        {icon}
      </div>
      <h2 className="text-[17px] leading-6 font-semibold text-text-primary">{title}</h2>
      {description ? (
        <p className="mt-1.5 max-w-md text-[13px] leading-[18px] text-text-secondary">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </Card>
  );
}

/* ── InlineError (Neutral non-red retry block per design-system.md §11) ──── */

export function InlineError({
  title = 'Data belum bisa dimuat',
  description = 'Periksa koneksi internet Anda lalu coba lagi.',
  onRetry,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong bg-surface p-6 text-center">
      <p className="text-[15px] leading-[22px] font-semibold text-text-primary">{title}</p>
      <p className="mt-1 text-[13px] leading-[18px] text-text-secondary">{description}</p>
      {onRetry ? (
        <AppButton
          variant="secondary"
          size="md"
          onClick={onRetry}
          leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
          className="mt-4"
        >
          Coba lagi
        </AppButton>
      ) : null}
    </div>
  );
}

/* ── Skeleton ──────────────────────────────────────────────────────────────── */

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={clsx('animate-pulse rounded-2xl bg-surface-muted', className)}
    />
  );
}

/* ── InfoRow ───────────────────────────────────────────────────────────────── */

export function InfoRow({
  icon,
  label,
  value,
  action,
}: {
  icon?: React.ReactNode;
  label: string;
  value: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      {icon ? <div className="mt-0.5 text-text-secondary shrink-0">{icon}</div> : null}
      <div className="min-w-0 flex-1">
        <p className="text-[13px] leading-[18px] text-text-secondary">{label}</p>
        <div className="mt-0.5 text-[15px] leading-[22px] font-medium text-text-primary break-words">
          {value}
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
