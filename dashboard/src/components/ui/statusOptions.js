// Status choices for a dropdown. Each carries a small dot in the colour its
// badge wears in the lists, so a status reads the same wherever it is shown.
const draft = { value: 'draft', label: 'Draft', dot: 'bg-[var(--color-muted)]' };
const published = { value: 'published', label: 'Published', dot: 'bg-[var(--color-success)]' };

export const PAGE_STATUS_OPTIONS = [
  draft,
  published,
  { value: 'archived', label: 'Archived', dot: 'bg-[var(--color-danger)]' },
];

export const JOB_STATUS_OPTIONS = [
  draft,
  published,
  { value: 'closed', label: 'Closed', dot: 'bg-[var(--color-danger)]' },
];
