import { useState } from 'react';
import { Button } from '@/components/shadcn/button';
import { Spinner } from '@/components/shadcn/spinner';
import { toast } from '@/components/shadcn/toast';
import { Input as InputControl } from '@/components/shadcn/input';
import SettingsCard from './SettingsCard';
import { DownloadSimple, Trash, Warning } from '../../lib/icons';
import { reopenDashboard, useAuth } from '../../lib/auth';
import { apiErrorMessage, cloudAPI } from '../../lib/api';

/**
 * TuxCMS Cloud: keeping a copy of the site, and deleting it. Deleting asks
 * for the site's name typed out, and takes everything with it: content,
 * inbox, uploads, keys and everyone's place on it. Accounts stay.
 */
export default function DeleteSite() {
  const { user } = useAuth();
  const site = user?.site;
  const [exporting, setExporting] = useState(false);
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const download = async () => {
    setExporting(true);
    try {
      const response = await cloudAPI.exportSite();
      const name = /filename="?([^"]+)"?/.exec(response.headers['content-disposition'] || '')?.[1] || 'tuxcms-export.json';
      const url = URL.createObjectURL(response.data);
      const link = Object.assign(document.createElement('a'), { href: url, download: name });
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.add({ type: 'error', title: apiErrorMessage(err, 'Could not export the site') });
    } finally {
      setExporting(false);
    }
  };

  const remove = async (event) => {
    event.preventDefault();
    setDeleting(true);
    setError('');
    try {
      await cloudAPI.deleteSite(typed);
      reopenDashboard();
    } catch (err) {
      setError(err.response?.data?.errors?.name?.[0] || apiErrorMessage(err, 'Could not delete the site'));
      setDeleting(false);
    }
  };

  if (!site) return null;
  const matches = typed.trim() === site.name;

  return (
    <div className="space-y-5">
      <SettingsCard
        title="Export"
        icon={DownloadSimple}
        tone="teal"
        description="A copy of everything this site holds, as one JSON file: pages, posts, jobs, the inbox, settings and the people on it. Uploads are listed with their addresses."
      >
        <Button variant="outline" onClick={download} disabled={exporting}>
          {exporting ? <Spinner data-icon="inline-start" /> : <DownloadSimple className="h-4 w-4" />}
          Download the export
        </Button>
      </SettingsCard>

      <SettingsCard
        title="Delete this site"
        icon={Warning}
        tone="red"
        description="Deletes its content, inbox, uploads and API keys for good, and takes everyone off it. Their accounts stay. Export first if you may want any of it."
      >
        <form onSubmit={remove} className="max-w-md">
          <label htmlFor="delete-site-name" className="mb-1.5 block text-sm font-medium text-[var(--color-ink-2)]">
            Type <span className="font-semibold text-[var(--color-ink)]">{site.name}</span> to confirm
          </label>
          <InputControl id="delete-site-name" value={typed} autoComplete="off" spellCheck={false} aria-invalid={Boolean(error)} onChange={(event) => setTyped(event.target.value)} />
          <p className="mt-1.5 min-h-[1lh] text-sm font-medium text-[var(--color-danger)]" role="alert">{error}</p>
          <Button type="submit" variant="destructive" className="mt-2" disabled={!matches || deleting}>
            {deleting ? <Spinner data-icon="inline-start" /> : <Trash className="h-4 w-4" />}
            Delete {site.name}
          </Button>
        </form>
      </SettingsCard>
    </div>
  );
}
