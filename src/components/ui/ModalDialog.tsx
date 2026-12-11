'use client';

import React, { useEffect, useId, useRef } from 'react';
import clsx from 'clsx';
import { X } from 'lucide-react';

export interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  dismissible?: boolean;
  maxWidthClass?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

/**
 * Accessible native <dialog> opened via showModal() following Modern Web Guidance:
 * - No redundant role="dialog", aria-modal, manual focus trap, or body overflow lock.
 * - Anchors as a bottom sheet on mobile (<768px) and a centered dialog on desktop (>=768px).
 * - Progressive closedby="any" with bounding-rect pointer fallback for Safari light-dismiss.
 */
export function ModalDialog({
  open,
  onClose,
  title,
  description,
  dismissible = true,
  maxWidthClass = 'md:max-w-lg',
  children,
  footer,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };

    const handleCancel = (e: Event) => {
      if (!dismissible) {
        e.preventDefault();
      }
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('cancel', handleCancel);
    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('cancel', handleCancel);
    };
  }, [dismissible, onClose]);

  const isPointerOutside = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      {...({ closedby: dismissible ? 'any' : 'none' } as Record<string, unknown>)}
      onPointerDown={(e) => {
        if (!dismissible) return;
        pressedOutsideRef.current = isPointerOutside(e);
      }}
      onPointerUp={(e) => {
        if (!dismissible) return;
        if (pressedOutsideRef.current && isPointerOutside(e)) {
          dialogRef.current?.close();
        }
        pressedOutsideRef.current = false;
      }}
      className={clsx(
        'm-0 mt-auto w-full max-w-full rounded-t-2xl border border-border bg-surface p-0 text-text-primary shadow-2xl',
        'md:m-auto md:rounded-2xl',
        maxWidthClass,
      )}
    >
      <div className="flex max-h-[85dvh] flex-col">
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0 flex-1">
            <h1 id={titleId} className="text-[20px] leading-7 font-bold text-text-primary">
              {title}
            </h1>
            {description ? (
              <p id={descId} className="mt-1 text-[13px] leading-[18px] text-text-secondary">
                {description}
              </p>
            ) : null}
          </div>
          {dismissible ? (
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Tutup dialog"
              className="flex h-12 w-12 -mr-2 -mt-1 shrink-0 items-center justify-center rounded-full text-text-secondary hover:bg-surface-muted hover:text-text-primary cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div className="overflow-y-auto px-5 py-4">{children}</div>

        {footer ? (
          <div className="border-t border-border bg-surface px-5 py-3.5">{footer}</div>
        ) : null}
      </div>
    </dialog>
  );
}
