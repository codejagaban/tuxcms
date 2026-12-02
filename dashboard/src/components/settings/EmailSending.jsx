import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Button from '../ui/Button';
import Input from '../ui/Input';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { apiErrorMessage, mailSettingsAPI } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useConfirm } from '../../lib/confirm';

// The common mail services, so nobody has to look up a server and port.
const PROVIDERS = [
  { value: 'google', label: 'Google Workspace or Gmail', host: 'smtp.gmail.com', port: 587, security: 'starttls', note: 'Use an app password from myaccount.google.com/apppasswords, not the normal password. It needs 2-Step Verification on.' },
  { value: 'microsoft', label: 'Microsoft 365 or Outlook', host: 'smtp.office365.com', port: 587, security: 'starttls', note: 'The mailbox needs SMTP sending allowed by its Microsoft 365 admin.' },
  { value: 'spacemail', label: 'Spaceship Spacemail', host: 'mail.spacemail.com', port: 465, security: 'ssl', note: 'Use the mailbox address and its password.' },
  { value: 'other', label: 'Other', host: '', port: 587, security: 'starttls', note: 'Your email provider lists these as its SMTP or outgoing mail settings.' },
];

const providerFor = (host) => PROVIDERS.find((provider) => provider.host && provider.host === host)?.value || 'other';

const EMPTY = { host: 'smtp.gmail.com', port: 587, security: 'starttls', username: '', password: '', from_address: '' };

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

  const take = (data) => {
    setState(data);
    if (data.mailbox) {
      setForm({ ...EMPTY, ...data.mailbox, password: '', from_address: data.mailbox.from_address || '' });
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
    setBusy('save');
    setErrors({});
    try {
      // A listed provider's own server always goes with it; only Other is typed in.
      const preset = PROVIDERS.find((item) => item.value === provider);
      const server = provider === 'other' ? {} : { host: preset.host, port: preset.port, security: preset.security };
      const response = await mailSettingsAPI.save({ ...form, ...server, port: Number(server.port ?? form.port) || 0 });
      take(response.data.data);
      toast.success(response.data.message);
    } catch (error) {
      setErrors(Object.fromEntries(Object.entries(error.response?.data?.errors || {}).map(([key, value]) => [key, value[0]])));
      toast.error(apiErrorMessage(error, 'Could not save email sending'));
    } finally {
      setBusy(null);
    }
  };

  const test = async () => {
    setBusy('test');
    try {
      const response = await mailSettingsAPI.test();
      toast.success(response.data.message);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'The test email could not be sent'), { duration: 8000 });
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
      setProvider('google');
      take(response.data.data);
      toast.success(response.data.message);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not remove the mailbox'));
    } finally {
      setBusy(null);
    }
  };

  if (!state) return null;

  const saved = state.mailbox;
  const chosen = PROVIDERS.find((item) => item.value === provider);
  const status = saved
    ? `Sending from ${saved.from_address || saved.username} through ${saved.host}.`
    : state.server?.sends
      ? `Using this server's own mail setup${state.server.host ? ` (${state.server.host})` : ''}. Save a mailbox here to use your own instead.`
      : 'Not set up yet. Form messages are kept in Enquiries, but nobody is emailed about them.';

  return (
    <Card>
      <CardHeader>
        <CardTitle>Email sending</CardTitle>
        <p className="mt-1 text-sm text-[var(--color-muted)]">The mailbox this website sends its form emails from.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className={`text-sm ${saved || state.server?.sends ? 'text-[var(--color-ink-2)]' : 'text-[var(--color-danger)]'}`} data-testid="email-status">{status}</p>

        <div>
          <label htmlFor="mail-provider" className="mb-1.5 block text-sm font-medium text-[var(--color-ink-2)]">Email provider</label>
          <select id="mail-provider" className="field-control" value={provider} onChange={(event) => pick(event.target.value)}>
            {PROVIDERS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
          <p className="mt-1 text-xs text-[var(--color-muted)]">{chosen.note}</p>
        </div>

        {provider === 'other' && (
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_7rem_10rem]">
            <Input label="Mail server" name="host" value={form.host} onChange={change} placeholder="smtp.example.com" error={errors.host} />
            <Input label="Port" name="port" type="number" value={form.port} onChange={change} error={errors.port} />
            <div>
              <label htmlFor="mail-security" className="mb-1.5 block text-sm font-medium text-[var(--color-ink-2)]">Security</label>
              <select id="mail-security" name="security" className="field-control" value={form.security} onChange={change}>
                <option value="starttls">STARTTLS</option>
                <option value="ssl">SSL</option>
              </select>
            </div>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Mailbox" name="username" type="email" autoComplete="off" value={form.username} onChange={change} placeholder="info@yourbusiness.co.uk" error={errors.username} />
          <Input
            label="Password"
            name="password"
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={change}
            placeholder={saved ? 'Saved. Leave blank to keep it' : ''}
            error={errors.password}
          />
        </div>
        <div>
          <Input label="Send as (optional)" name="from_address" type="email" value={form.from_address} onChange={change} placeholder={form.username || 'Same as the mailbox'} error={errors.from_address} />
          <p className="mt-1 text-xs text-[var(--color-muted)]">Most providers only send as the mailbox itself or one of its aliases. Replies go to the person who filled in the form.</p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--color-rule-2)] pt-4">
          {saved && <Button variant="dangerGhost" onClick={remove} isLoading={busy === 'remove'}>Remove</Button>}
          {(saved || state.server?.sends) && (
            <Button variant="secondary" onClick={test} isLoading={busy === 'test'} title={`Sends to ${user?.email}`}>
              Send a test email to me
            </Button>
          )}
          <Button variant="primary" onClick={save} isLoading={busy === 'save'}>Save</Button>
        </div>
      </CardContent>
    </Card>
  );
}
