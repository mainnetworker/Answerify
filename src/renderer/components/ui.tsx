import React from 'react';
import { CheckCircle, Warning, WarningCircle, CircleNotch } from '@phosphor-icons/react';

/** The answer-sheet bubble: Answerify's one signature shape (radio marks, answers, logo). */
export const Bubble: React.FC<{ filled: boolean; letter?: string; size?: number; className?: string }> = ({
  filled,
  letter,
  size = 18,
  className = '',
}) => (
  <span
    aria-hidden="true"
    style={{ width: size, height: size, fontSize: Math.round(size * 0.5) }}
    className={`inline-flex flex-shrink-0 items-center justify-center rounded-full font-display font-semibold leading-none transition-colors ${
      filled ? 'bg-ink text-on-ink' : 'border-[1.5px] border-faint text-muted'
    } ${className}`}
  >
    {letter}
  </span>
);

/** A group of setting rows, like a Windows 11 Settings card. */
export const Group: React.FC<{ title?: string; description?: string; children: React.ReactNode }> = ({
  title,
  description,
  children,
}) => (
  <section className="space-y-2">
    {title && (
      <div className="px-1">
        <h2 className="text-[14px] font-semibold text-text">{title}</h2>
        {description && <p className="mt-0.5 text-[12.5px] leading-snug text-muted">{description}</p>}
      </div>
    )}
    <div className="overflow-hidden rounded-[10px] border border-line bg-panel divide-y divide-line">{children}</div>
  </section>
);

/** One setting: label and help text on the left, its control on the right (or below with `stacked`). */
export const Row: React.FC<{
  label: React.ReactNode;
  description?: React.ReactNode;
  control?: React.ReactNode;
  children?: React.ReactNode;
  htmlFor?: string;
}> = ({ label, description, control, children, htmlFor }) => (
  <div className="px-4 py-3.5">
    <div className="flex items-center gap-4">
      <div className="min-w-0 flex-1">
        <label htmlFor={htmlFor} className="block text-[13.5px] font-medium text-text">
          {label}
        </label>
        {description && <p className="mt-0.5 text-[12.5px] leading-snug text-muted">{description}</p>}
      </div>
      {control && <div className="flex flex-shrink-0 items-center gap-2">{control}</div>}
    </div>
    {children && <div className="mt-3">{children}</div>}
  </div>
);

export const Switch: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label: string }> = ({
  checked,
  onChange,
  label,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`relative h-[22px] w-[42px] flex-shrink-0 rounded-full border transition-colors ${
      checked ? 'border-ink bg-ink' : 'border-faint bg-transparent hover:bg-sunken'
    }`}
  >
    <span
      className={`absolute top-1/2 h-[14px] w-[14px] -translate-y-1/2 rounded-full transition-all ${
        checked ? 'left-[23px] bg-on-ink' : 'left-[4px] bg-faint'
      }`}
    />
  </button>
);

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
const buttonStyles: Record<ButtonVariant, string> = {
  primary: 'bg-ink text-on-ink hover:bg-ink-hover',
  secondary: 'border border-line bg-panel text-text hover:bg-sunken',
  ghost: 'text-muted hover:bg-sunken hover:text-text',
  danger: 'text-err hover:bg-err/10',
};

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: 'sm' | 'md' | 'lg'; busy?: boolean }
> = ({ variant = 'secondary', size = 'md', busy, className = '', children, disabled, ...rest }) => {
  const sizes = { sm: 'h-8 px-3 text-[12.5px] gap-1.5', md: 'h-9 px-4 text-[13px] gap-2', lg: 'h-11 px-6 text-[14px] gap-2' };
  return (
    <button
      type="button"
      disabled={disabled || busy}
      className={`inline-flex items-center justify-center rounded-md font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${sizes[size]} ${buttonStyles[variant]} ${className}`}
      {...rest}
    >
      {busy && <CircleNotch className="animate-spin" size={size === 'lg' ? 18 : 15} />}
      {children}
    </button>
  );
};

/** A row of preset values; the current one is filled like a marked bubble. */
export function Choices<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={`tabular h-8 rounded-full px-3.5 text-[12.5px] font-medium transition-colors ${
              active ? 'bg-ink text-on-ink' : 'border border-line text-muted hover:bg-sunken hover:text-text'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

type Tone = 'ok' | 'err' | 'warn' | 'busy';
const toneStyle: Record<Tone, string> = {
  ok: 'text-ok bg-ok/10',
  err: 'text-err bg-err/10',
  warn: 'text-warn bg-warn/10',
  busy: 'text-muted bg-sunken',
};

/** An inline status message: what happened and, for problems, what to do next. */
export const Notice: React.FC<{ tone: Tone; title: React.ReactNode; children?: React.ReactNode; compact?: boolean }> = ({
  tone,
  title,
  children,
  compact,
}) => {
  const Icon = tone === 'ok' ? CheckCircle : tone === 'err' ? WarningCircle : tone === 'warn' ? Warning : CircleNotch;
  return (
    <div
      role={tone === 'err' ? 'alert' : 'status'}
      className={`flex items-start gap-2.5 rounded-lg ${compact ? 'px-2.5 py-2' : 'px-3.5 py-3'} ${toneStyle[tone]}`}
    >
      <Icon size={compact ? 15 : 17} weight="fill" className={`mt-px flex-shrink-0 ${tone === 'busy' ? 'animate-spin' : ''}`} />
      <div className={`min-w-0 select-text ${compact ? 'text-[12px]' : 'text-[13px]'}`}>
        <p className="font-medium">{title}</p>
        {children && <div className="mt-0.5 break-words text-text/75">{children}</div>}
      </div>
    </div>
  );
};

export const Kbd: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <kbd className="inline-flex h-6 min-w-[24px] items-center justify-center rounded border border-line border-b-2 bg-panel px-1.5 font-sans text-[11.5px] font-medium text-text">
    {children}
  </kbd>
);
