import { useEffect, useId, useState } from 'react';
import SelectField from '@/components/ui/SelectField';
import { Input as InputControl } from '@/components/shadcn/input';
import { toast } from '@/components/shadcn/toast';
import { Button } from '@/components/shadcn/button';
import Input from '../ui/Input';
import SettingsCard from './SettingsCard';
import { apiErrorMessage, mailSettingsAPI } from '../../lib/api';
import { Eye, EyeSlash, FloppyDisk, MailSend, Trash } from '../../lib/icons';
import { useAuth } from '../../lib/auth';
import { useConfirm } from '../../lib/confirm';
import { ActionLabel, DoneNote } from '../ui/Done';
import { useDone } from '../../lib/useDone';

// The common mail services, so nobody has to look up a server and port.
const PROVIDERS = [
  { value: 'google', label: 'Google Workspace or Gmail', host: 'smtp.gmail.com', port: 587, security: 'starttls', note: 'Use an app password from myaccount.google.com/apppasswords, not the normal password. It needs 2-Step Verification on.' },
  { value: 'microsoft', label: 'Microsoft 365 or Outlook', host: 'smtp.office365.com', port: 587, security: 'starttls', note: 'The mailbox needs SMTP sending allowed by its Microsoft 365 admin.' },
  { value: 'spacemail', label: 'Spaceship Spacemail', host: 'mail.spacemail.com', port: 465, security: 'ssl', note: 'Use the mailbox address and its password.' },
  { value: 'other', label: 'Other', host: '', port: 587, security: 'starttls', note: 'Your email provider lists these as its SMTP or outgoing mail settings.' },
];

const providerFor = (host) => PROVIDERS.find((provider) => provider.host && provider.host === host)?.value || 'other';

const EMPTY = { host: 'smtp.gmail.com', port: 587, security: 'starttls', username: '', password: '', from_address: '' };

// A password box with an eye to show what was typed.
const PasswordField = ({ label, visible, onToggle, error, ...props }) => {
  const id = useId();
  return (
    <div className="flex flex-col">
      <label htmlFor={id} className="mb-1.5 text-sm font-medium text-[var(--color-ink-2)]">{label}</label>
      <div className="relative">
        <InputControl
          id={id}
          type={visible ? 'text' : 'password'}
          spellCheck={false}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`pr-11 ${error ? 'border-[var(--color-danger)]' : ''}`}
          {...props}
        />
        {onToggle && (
          <button
            type="button"
            onClick={onToggle}
            aria-label={visible ? 'Hide the password' : 'Show the password'}
            aria-pressed={visible}
            className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-[var(--color-muted)] transition-colors hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)]"
          >
            {visible ? <EyeSlash className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}
      </div>
      {error && <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-[var(--color-danger)]">{error}</p>}
    </div>
  );
};

/**
 * The mailbox this site sends its form emails through. The password is sent
 * to the server and never comes back, so a saved one shows as "saved".
 */
export default function EmailSending() {
  const { user } = useAuth();
  const confirm = useConfirm();
  const [state, setState] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [provider, setProvider] = useState('google');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(null);
  // The password typed a second time, to catch a slip before it is saved.
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [saved, flashSaved] = useDone();
  // What a test or a removal says, beside the buttons: the test names who it went to.
  const [note, flashNote] = useDone();

  const take = (data) => {
    setState(data);
    if (data.mailbox) {
      setForm({ ...EMPTY, ...data.mailbox, password: '', from_address: data.mailbox.from_address || '' });
      setConfirmation('');
      setProvider(providerFor(data.mailbox.host));
    }
  };

  useEffect(() => {
    mailSettingsAPI.get().then((response) => take(response.data.data)).catch(() => setState({ mailbox: null, server: null }));
  }, []);

  const pick = (value) => {
    setProvider(value);
    const chosen = PROVIDERS.find((item) => item.value === value);
    setForm((current) => ({ ...current, host: chosen.host || (value === 'other' ? '' : current.host), port: chosen.port, security: chosen.security }));
  };

  const change = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  const save = async () => {
    setErrors({});
    if (form.password && form.password !== confirmation) {
      setErrors({ password_confirmation: 'The two passwords do not match.' });
      return;
    }
    setBusy('save');
    try {
      // A listed provider's own server always goes with it; only Other is typed in.
      const preset = PROVIDERS.find((item) => item.value === provider);
      const server = provider === 'other' ? {} : { host: preset.host, port: preset.port, security: preset.security };
      const response = await mailSettingsAPI.save({ ...form, ...server, port: Number(server.port ?? form.port) || 0 });
      take(response.data.data);
      flashSaved('Saved');
    } catch (error) {
      setErrors(Object.fromEntries(Object.entries(error.response?.data?.errors || {}).map(([key, value]) => [key, value[0]])));
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not save email sending') });
    } finally {
      setBusy(null);
    }
  };

  const test = async () => {
    setBusy('test');
    try {
      const response = await mailSettingsAPI.test();
      flashNote(response.data.message, 5000);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'The test email could not be sent'), timeout: 8000 });
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!(await confirm({
      title: 'Stop sending through this mailbox?',
      message: 'The saved login is deleted. Form messages are still kept in Enquiries.',
      confirmLabel: 'Remove',
      danger: true,
    }))) return;
    setBusy('remove');
    try {
      const response = await mailSettingsAPI.remove();
      setForm(EMPTY);
      setConfirmation('');
      setProvider('google');
      take(response.data.data);
      flashNote(response.data.message, 4000);
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not remove the mailbox') });
    } finally {
      setBusy(null);
    }
  };

  if (!state) return null;

  const mailbox = state.mailbox;
  const chosen = PROVIDERS.find((item) => item.value === provider);
  const status = mailbox
    ? `Sending from ${mailbox.from_address || mailbox.username} through ${mailbox.host}.`
    : state.server?.sends && user?.cloud
      ? 'Form emails are sent by TuxCMS for now. Save a mailbox here to send them from your own address instead.'
    : state.server?.sends
      ? `Using this server's own mail setup${state.server.host ? ` (${state.server.host})` : ''}. Save a mailbox here to use your own instead.`
      : 'Not set up yet. Form messages are kept in Enquiries, but nobody is emailed about them.';

  return (
    <SettingsCard
      title="Email sending"
      icon={MailSend}
      tone="orange"
      description="The mailbox this website sends its form emails from."
      footer={(
        <>
          <DoneNote>{note}</DoneNote>
          {mailbox && <Button variant="destructive-outline" onClick={remove} disabled={busy === 'remove'}><ActionLabel icon={Trash} label="Remove" busy={busy === 'remove'} /></Button>}
          {(mailbox || state.server?.sends) && (
            <Button variant="outline" onClick={test} title={`Sends to ${user?.email}`} disabled={busy === 'test'}>
              <ActionLabel icon={MailSend} label="Send a test email to me" busy={busy === 'test'} />
            </Button>
          )}
          <Button onClick={save} disabled={busy === 'save'}>
            <ActionLabel icon={FloppyDisk} label="Save" busy={busy === 'save'} done={saved} doneWords={['Saved']} onAccent />
          </Button>
        </>
      )}
    >
      <div className="space-y-4">
        <p className={`text-sm ${mailbox || state.server?.sends ? 'text-[var(--color-ink-2)]' : 'text-[var(--color-danger)]'}`} data-testid="email-status">{status}</p>

        <div>
          <label htmlFor="mail-provider" className="mb-1.5 block text-sm font-medium text-[var(--color-ink-2)]">Email provider</label>
          <SelectField
            id="mail-provider"
            value={provider}
            onValueChange={pick}
            options={PROVIDERS.map((item) => ({ value: item.value, label: item.label }))}
          />
          <p className="mt-1 text-xs text-[var(--color-muted)]">{chosen.note}</p>
        </div>

        {provider === 'other' && (
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_7rem_10rem]">
            <Input label="Mail server" name="host" value={form.host} onChange={change} placeholder="smtp.example.com" error={errors.host} />
            <Input label="Port" name="port" type="number" value={form.port} onChange={change} error={errors.port} />
            <div>
              <label htmlFor="mail-security" className="mb-1.5 block text-sm font-medium text-[var(--color-ink-2)]">Security</label>
              <SelectField
                id="mail-security"
                name="security"
                value={form.security}
                onValueChange={(security) => setForm((current) => ({ ...current, security }))}
                options={[{ value: 'starttls', label: 'STARTTLS' }, { value: 'ssl', label: 'SSL' }]}
              />
            </div>
          </div>
        )}

        <Input label="Mailbox" name="username" type="email" autoComplete="off" value={form.username} onChange={change} placeholder="info@yourbusiness.co.uk" error={errors.username} />
        <div className="grid gap-4 sm:grid-cols-2">
          <PasswordField
            label="Password"
            name="password"
            autoComplete="new-password"
            value={form.password}
            onChange={change}
            placeholder={mailbox ? 'Saved. Leave blank to keep it' : ''}
            error={errors.password}
            visible={showPassword}
            onToggle={() => setShowPassword((current) => !current)}
          />
          <PasswordField
            label="Confirm password"
            autoComplete="new-password"
            value={confirmation}
            onChange={(event) => { setConfirmation(event.target.value); setErrors((current) => ({ ...current, password_confirmation: undefined })); }}
            placeholder={form.password ? 'Type it again' : ''}
            error={errors.password_confirmation}
            visible={showPassword}
          />
        </div>
        <div>
          <Input label="Send as (optional)" name="from_address" type="email" value={form.from_address} onChange={change} placeholder={form.username || 'Same as the mailbox'} error={errors.from_address} />
          <p className="mt-1 text-xs text-[var(--color-muted)]">Most providers only send as the mailbox itself or one of its aliases. Replies go to the person who filled in the form.</p>
        </div>
      </div>
    </SettingsCard>
  );
}
