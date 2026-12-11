import { Archive, CheckCircle, PencilSimpleLine, XCircle } from '../../lib/icons';

// Status choices for a dropdown, each with the icon and colour its badge
// wears in the lists, so a status reads the same wherever it is shown.
const draft = { value: 'draft', label: 'Draft', icon: PencilSimpleLine, tone: 'text-[var(--color-muted)]' };
const published = { value: 'published', label: 'Published', icon: CheckCircle, tone: 'text-[var(--color-success)]' };

export const PAGE_STATUS_OPTIONS = [
  draft,
  published,
  { value: 'archived', label: 'Archived', icon: Archive, tone: 'text-[var(--color-danger)]' },
];

export const JOB_STATUS_OPTIONS = [
  draft,
  published,
  { value: 'closed', label: 'Closed', icon: XCircle, tone: 'text-[var(--color-danger)]' },
];
