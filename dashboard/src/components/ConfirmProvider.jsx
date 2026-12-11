import { useCallback, useRef, useState } from 'react';
import { ConfirmContext } from '../lib/confirm';
import { Button } from '@/components/shadcn/button';
import { Modal, ModalContent, ModalFooter, ModalHeader, ModalTitle } from './ui/Modal';

/**
 * The dashboard's confirmation dialog, one for the whole app (see
 * lib/confirm.js). Focus starts on Cancel, so pressing Enter by habit never
 * removes anything, and Escape or a click outside the dialog cancels.
 */
export default function ConfirmProvider({ children }) {
  const [request, setRequest] = useState(null);
  const resolver = useRef(null);

  const confirm = useCallback((options) => new Promise((resolve) => {
    resolver.current?.(false);
    resolver.current = resolve;
    setRequest({
      title: options.title,
      message: options.message,
      confirmLabel: options.confirmLabel || 'Confirm',
      cancelLabel: options.cancelLabel || 'Cancel',
      danger: Boolean(options.danger),
      go: Boolean(options.go),
    });
  }), []);

  const answer = useCallback((value) => {
    resolver.current?.(value);
    resolver.current = null;
    setRequest(null);
  }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal isOpen={Boolean(request)} onClose={() => answer(false)} aria-label={request?.title} className="w-full max-w-md">
        <ModalHeader><ModalTitle>{request?.title}</ModalTitle></ModalHeader>
        {request?.message && (
          <ModalContent>
            <p className="text-sm leading-6 text-[var(--color-ink-2)]">{request.message}</p>
          </ModalContent>
        )}
        <ModalFooter>
          <Button type="button" variant="outline" onClick={() => answer(false)}>{request?.cancelLabel}</Button>
          <Button type="button" variant={request?.danger ? 'destructive' : request?.go ? 'go' : 'default'} onClick={() => answer(true)}>
            {request?.confirmLabel}
          </Button>
        </ModalFooter>
      </Modal>
    </ConfirmContext.Provider>
  );
}
