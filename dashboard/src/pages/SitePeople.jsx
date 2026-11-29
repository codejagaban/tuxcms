import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from '../lib/icons';
import { deploymentAPI } from '../lib/api';
import PeopleManager from '../components/PeopleManager';

/**
 * The people who sign in to one of the sites the control panel manages. Every
 * change goes to that site at once, under the same rules as its own Users
 * screen.
 */
export default function SitePeople() {
  const { id } = useParams();
  const api = useMemo(() => deploymentAPI.people(id), [id]);
  const [site, setSite] = useState(null);

  useEffect(() => {
    deploymentAPI.list()
      .then((response) => setSite((response.data.data || []).find((s) => String(s.id) === id) || null))
      .catch(() => setSite(null));
  }, [id]);

  return (
    <PeopleManager
      api={api}
      heading={(
        <>
          <Link to="/dashboard/deployments" className="mb-3 inline-flex items-center gap-1.5 text-sm text-[var(--color-muted)] hover:text-[var(--color-ink)]">
            <ArrowLeft className="h-3.5 w-3.5" />
            Deployments
          </Link>
          <h1 className="page-heading">{site ? `People on ${site.name}` : 'People'}</h1>
        </>
      )}
      deck={site ? `Who signs in to ${site.url.replace(/^https?:\/\//, '')}, and what each may change. Changes apply there straight away.` : null}
    />
  );
}
