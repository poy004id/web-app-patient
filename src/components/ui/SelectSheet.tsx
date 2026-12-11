'use client';

import React, { useId, useMemo, useState } from 'react';
import clsx from 'clsx';
import { Check, ChevronDown, Search } from 'lucide-react';
import { ModalDialog } from './ModalDialog';

export interface SelectOption {
  value: string;
  label: string;
  subtitle?: string;
}

/**
 * SelectField + SelectSheet pattern from design-system.md §7 & §10:
 * Used whenever options > 5 or labels can be long (e.g. Poliklinik, Spesialisasi).
 */
export function SelectSheet({
  label,
  placeholder = 'Pilih salah satu',
  sheetTitle,
  searchPlaceholder = 'Cari...',
  options,
  value,
  onChange,
  icon,
  disabled,
}: {
  label: string;
  placeholder?: string;
  sheetTitle: string;
  searchPlaceholder?: string;
  options: SelectOption[];
  value: string | null;
  onChange: (next: SelectOption) => void;
  icon?: React.ReactNode;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchId = useId();

  const selected = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.subtitle && o.subtitle.toLowerCase().includes(q)),
    );
  }, [options, query]);

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setQuery('');
          setOpen(true);
        }}
        className={clsx(
          'flex min-h-[64px] w-full items-center gap-3 rounded-2xl border border-border-strong bg-surface px-4 py-2.5 text-left transition-colors hover:bg-surface-muted disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed',
        )}
      >
        {icon ? <span className="text-primary shrink-0">{icon}</span> : null}
        <span className="min-w-0 flex-1">
          <span className="block text-[12px] leading-4 font-medium text-text-secondary">
            {label}
          </span>
          <span
            className={clsx(
              'mt-0.5 line-clamp-2 block text-[15px] leading-[22px] font-semibold',
              selected ? 'text-text-primary' : 'text-text-tertiary font-normal',
            )}
          >
            {selected ? selected.label : placeholder}
          </span>
        </span>
        <ChevronDown className="h-5 w-5 shrink-0 text-text-secondary" aria-hidden="true" />
      </button>

      <ModalDialog
        open={open}
        onClose={() => setOpen(false)}
        title={sheetTitle}
        maxWidthClass="md:max-w-lg"
      >
        <div className="space-y-3">
          <search>
            <label htmlFor={searchId} className="visually-hidden">
              {searchPlaceholder}
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-tertiary"
                aria-hidden="true"
              />
              <input
                id={searchId}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                className="min-h-[48px] w-full rounded-xl border border-border-strong bg-surface-muted pl-10 pr-4 text-[16px] text-text-primary placeholder:text-text-tertiary"
              />
            </div>
          </search>

          {filtered.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-text-secondary">
              Tidak ditemukan hasil untuk &ldquo;{query}&rdquo;.
            </p>
          ) : (
            <ul role="list" className="divide-y divide-border">
              {filtered.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <li key={opt.value}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(opt);
                        setOpen(false);
                      }}
                      className={clsx(
                        'flex min-h-[56px] w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-surface-muted cursor-pointer',
                        isSelected && 'bg-primary-container/60',
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] leading-[22px] font-semibold text-text-primary break-words">
                          {opt.label}
                        </p>
                        {opt.subtitle ? (
                          <p className="text-[13px] leading-[18px] text-text-secondary">
                            {opt.subtitle}
                          </p>
                        ) : null}
                      </div>
                      {isSelected ? (
                        <Check className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </ModalDialog>
    </>
  );
}
