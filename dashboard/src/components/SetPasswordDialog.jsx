import { useId, useState } from 'react';
import { Input } from '@/components/shadcn/input';
import { toast } from '@/components/shadcn/toast';
import { Copy, Eye, EyeSlash } from '../lib/icons';
import { ActionIcon } from './ui/Done';
import { useDone } from '../lib/useDone';
import { strongPassword } from '../lib/strongPassword';
import { apiErrorMessage } from '../lib/api';
import { Button } from '@/components/shadcn/button';
import { Spinner } from '@/components/shadcn/spinner';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/shadcn/dialog';

/**
 * Set a new password for one person. `save(password)` sends it; `self` says
 * the person is the one signed in, who stays signed in here. The dialog
 * closes when it is saved, so `onDone(sentence, hold)` hands the result to
 * the screen behind it to show beside its own button.
 */
export default function SetPasswordDialog({ person, self = false, where = null, onClose, save, onDone = () => {} }) {
  const [password, setPassword] = useState('');
  // Typed a second time, to catch a slip before it is saved.
  const [confirmation, setConfirmation] = useState('');
  const [mismatch, setMismatch] = useState(false);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, flashCopied] = useDone();
  const fieldId = useId();

  const close = () => {
    setPassword('');
    setConfirmation('');
    setMismatch(false);
    setVisible(false);
    setError('');
    onClose();
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password);
      flashCopied('Copied');
    } catch {
      toast.add({ type: 'error', title: 'Could not copy. Select the password and copy it instead.' });
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (password !== confirmation) {
      setMismatch(true);
      return;
    }
    setBusy(true);
    try {
      await save(password);
      if (self) onDone('Your password is changed', 5000);
      else onDone(`New password set for ${person.name}. Pass it on to them.`, 6000);
      close();
    } catch (failure) {
      const message = failure.response?.data?.errors?.password?.[0];
      if (message) setError(message);
      else toast.add({ type: 'error', title: apiErrorMessage(failure, 'Could not set the password') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={Boolean(person)} onOpenChange={(open) => { if (!open) close(); }}><DialogContent className="max-w-lg">
      {person && (
        <form onSubmit={submit}>
          <DialogHeader>
            <div>
              <DialogTitle>{self ? 'Change your password' : `Set a password for ${person.name}`}</DialogTitle>
              <DialogDescription>
                {self
                  ? 'You stay signed in here. Anywhere else you are signed in, you are signed out.'
                  : `They are signed out${where ? ` of ${where}` : ''} and sign in with this password next.`}
              </DialogDescription>
            </div>
          </DialogHeader>
          <DialogBody className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor={fieldId} className="text-sm font-medium text-[var(--color-ink-2)]">New password</label>
              <button
                type="button"
                className="text-sm font-medium text-[var(--color-ink-2)] underline-offset-4 hover:text-[var(--color-ink)] hover:underline"
                onClick={() => { const made = strongPassword(); setPassword(made); setConfirmation(made); setMismatch(false); setVisible(true); setError(''); }}
              >
                Generate a strong one
              </button>
            </div>
            <div className="relative">
              <Input
                id={fieldId}
                type={visible ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                autoFocus
                required
                minLength={8}
                spellCheck={false}
                aria-invalid={error ? 'true' : undefined}
                aria-describedby={`${fieldId}-help`}
                className={`${password ? 'pr-20' : 'pr-11'} ${visible ? 'font-data' : ''} ${error ? 'border-[var(--color-danger)]' : ''}`}
              />
              {password && (
                <button
                  type="button"
                  onClick={copy}
                  aria-label={copied ? 'Password copied' : 'Copy the password'}
                  title={copied || 'Copy'}
                  className="absolute right-10 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-[var(--color-muted)] transition-colors hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)]"
                >
                  <ActionIcon done={copied} icon={Copy} className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setVisible((current) => !current)}
                aria-label={visible ? 'Hide the password' : 'Show the password'}
                aria-pressed={visible}
                className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-[var(--color-muted)] transition-colors hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)]"
              >
                {visible ? <EyeSlash className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {error
              ? <p className="text-sm font-medium text-[var(--color-danger)]">{error}</p>
              : <p id={`${fieldId}-help`} className="text-xs text-[var(--color-muted)]">At least 8 characters.</p>}
            <label htmlFor={`${fieldId}-confirm`} className="block pt-3 text-sm font-medium text-[var(--color-ink-2)]">Confirm new password</label>
            <Input
              id={`${fieldId}-confirm`}
              type={visible ? 'text' : 'password'}
              value={confirmation}
              onChange={(event) => { setConfirmation(event.target.value); setMismatch(false); }}
              autoComplete="new-password"
              required
              spellCheck={false}
              aria-invalid={mismatch ? 'true' : undefined}
              aria-describedby={mismatch ? `${fieldId}-mismatch` : undefined}
              className={`${visible ? 'font-data' : ''} ${mismatch ? 'border-[var(--color-danger)]' : ''}`}
            />
            {mismatch && <p id={`${fieldId}-mismatch`} className="text-sm font-medium text-[var(--color-danger)]">The two passwords do not match.</p>}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy && <Spinner data-icon="inline-start" />}{self ? 'Change password' : 'Set password'}</Button>
          </DialogFooter>
        </form>
      )}
    </DialogContent></Dialog>
  );
}
