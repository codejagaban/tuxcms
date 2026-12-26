import { openOnRowClick } from '../lib/rowOpen';
import { useEffect, useState } from 'react';
import { JOB_STATUS_OPTIONS, jobStatus } from '@/components/ui/statusOptions';
import SelectField from '@/components/ui/SelectField';
import { Briefcase, PencilSimple, Plus, Trash } from '../lib/icons';
import { toast } from '@/components/shadcn/toast';
import { DoneNote } from '../components/ui/Done';
import { useDone } from '../lib/useDone';
import { jobAPI, apiErrorMessage } from '../lib/api';
import { showDate } from '../lib/dates';
import { Button } from '@/components/shadcn/button';
import { Spinner } from '@/components/shadcn/spinner';
import ListField from '../components/ui/ListField';
import DatePicker from '../components/ui/DatePicker';
import Input from '../components/ui/Input';
import { Badge } from '@/components/shadcn/badge';
import { ListSkeleton } from '../components/ui/Skeleton';
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/shadcn/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/shadcn/alert-dialog';
import { Card } from '@/components/shadcn/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/shadcn/table';
import { Textarea } from '@/components/shadcn/textarea';

const emptyJob = { title: '', slug: '', location: '', job_type: 'Full-time', hours: '', salary: '', employment_type: 'Permanent', summary: '', description: '', responsibilities: '', essential: '', desirable: '', benefits: '', application_email: '', status: 'draft', published_at: '', closes_at: '' };
const listFields = ['responsibilities', 'essential', 'desirable', 'benefits'];
const toLines = (items) => (items || []).join('\n');
const fromLines = (value) => value.split('\n').map((line) => line.trim()).filter(Boolean);
const slugify = (value) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

export default function Jobs() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyJob);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [done, flash] = useDone();

  const load = async () => {
    try { setLoading(true); setJobs((await jobAPI.list()).data.data || []); }
    catch (error) { toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not load jobs') }); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const openEditor = (job = null) => {
    setEditing(job || { id: null });
    setForm(job ? { ...job, ...Object.fromEntries(listFields.map((field) => [field, toLines(job[field])])), published_at: job.published_at?.slice(0, 16) || '', closes_at: job.closes_at || '' } : emptyJob);
  };

  const change = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value, ...(name === 'title' && !editing?.id ? { slug: slugify(value) } : {}) }));
  };

  const save = async (event) => {
    event.preventDefault(); setSaving(true);
    const payload = { ...form, ...Object.fromEntries(listFields.map((field) => [field, fromLines(form[field])])), published_at: form.published_at || null, closes_at: form.closes_at || null, application_email: form.application_email || null };
    try {
      if (editing.id) await jobAPI.update(editing.id, payload); else await jobAPI.create(payload);
      flash(editing.id ? 'Job updated' : 'Job created'); setEditing(null); await load();
    } catch (error) { toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not save job') }); }
    finally { setSaving(false); }
  };

  const remove = async () => {
    try { await jobAPI.delete(deleting.id); flash('Job deleted'); setDeleting(null); await load(); }
    catch (error) { toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not delete job') }); }
  };

  return <div className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="page-heading">Jobs</h1><p className="page-deck">Create vacancies, review their status, then publish them to the Careers page.</p></div><div className="flex items-center gap-3"><DoneNote>{done}</DoneNote><Button onClick={() => openEditor()}><Plus className="h-4 w-4" weight="bold"/>New job</Button></div></div>
    {loading ? <ListSkeleton rows={4} /> : jobs.length === 0 ? <Card className="p-12 text-center"><Briefcase className="mx-auto h-9 w-9 text-[var(--color-muted)]"/><h2 className="mt-3 text-base font-semibold">No job posts yet</h2><p className="mt-2 text-sm text-[var(--color-muted)]">Create a role and keep it as a draft until it is ready.</p></Card> : <Card><Table><TableHeader><TableRow><TableHead>Role</TableHead><TableHead className="hidden md:table-cell">Location</TableHead><TableHead>Status</TableHead><TableHead className="hidden md:table-cell">Closing date</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader><TableBody>{jobs.map((job) => <TableRow key={job.id} {...openOnRowClick(() => openEditor(job))}><TableCell className="w-full max-w-0 md:w-auto md:max-w-none"><button className="block max-w-full truncate text-left font-semibold hover:underline pointer-coarse:-my-3 pointer-coarse:py-3" onClick={() => openEditor(job)}>{job.title}</button><div className="font-data mt-1 truncate text-[var(--color-muted)]">/careers/{job.slug}/</div></TableCell><TableCell className="hidden md:table-cell">{job.location || '—'}</TableCell><TableCell><Badge variant={job.status === 'published' ? 'published' : job.status === 'closed' ? 'closed' : 'draft'}>{jobStatus(job.status)}</Badge></TableCell><TableCell className="hidden md:table-cell">{showDate(job.closes_at, 'Open until filled')}</TableCell><TableCell><div className="flex justify-end gap-2"><Button className="hidden md:inline-flex" variant="ghost" size="icon" title="Edit" aria-label={`Edit ${job.title}`} onClick={() => openEditor(job)}><PencilSimple className="h-4 w-4"/></Button><Button variant="destructive-ghost" size="icon" title="Delete" aria-label={`Delete ${job.title}`} onClick={() => setDeleting(job)}><Trash className="h-4 w-4"/></Button></div></TableCell></TableRow>)}</TableBody></Table></Card>}

    <Dialog open={!!editing} onOpenChange={(open) => { if (!open) setEditing(null); }}><DialogContent className="max-w-4xl"><form onSubmit={save}><DialogHeader><DialogTitle>{editing?.id ? 'Edit job' : 'New job'}</DialogTitle></DialogHeader><DialogBody><div className="grid gap-5 sm:grid-cols-2"><Input required label="Job title" name="title" value={form.title} onChange={change}/><Input required label="URL slug" name="slug" value={form.slug} onChange={change}/><Input label="Location" name="location" value={form.location} onChange={change}/><Input label="Salary" name="salary" value={form.salary} onChange={change}/><Input label="Job type" name="job_type" value={form.job_type} onChange={change}/><Input label="Hours" name="hours" value={form.hours} onChange={change}/><Input label="Employment type" name="employment_type" value={form.employment_type} onChange={change}/><Input type="email" label="Application email" name="application_email" value={form.application_email} onChange={change} placeholder="Uses site contact email when blank"/><label className="flex flex-col text-sm font-medium">Status<SelectField className="mt-1.5" name="status" value={form.status} onValueChange={(status) => change({ target: { name: 'status', value: status } })} options={JOB_STATUS_OPTIONS} /></label><div className="flex flex-col text-sm font-medium"><span>Closing date</span><div className="mt-1.5 font-normal"><DatePicker label="Closing date" value={form.closes_at || ''} onChange={(day) => change({ target: { name: 'closes_at', value: day } })} placeholder="No closing date" /></div></div></div><TextArea required label="Summary" name="summary" value={form.summary} onChange={change}/><TextArea label="The role" name="description" value={form.description} onChange={change}/>{[['responsibilities','Key responsibilities'],['essential','Essential skills and experience'],['desirable','Desirable'],['benefits','What we offer']].map(([name,label]) => <ListField key={name} label={label} help={name === 'responsibilities' ? 'Enter adds an item.' : undefined} name={name} value={form[name]} onChange={change}/>)}</DialogBody><DialogFooter><Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancel</Button><Button type="submit" disabled={saving}>{saving && <Spinner data-icon="inline-start" />}Save job</Button></DialogFooter></form></DialogContent></Dialog>
    <AlertDialog open={!!deleting} onOpenChange={(open) => { if (!open) setDeleting(null); }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete job</AlertDialogTitle><AlertDialogDescription>Delete <strong>{deleting?.title}</strong>? It will be removed from the Careers page after the next publish.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={remove}>Delete</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>;
}

function TextArea({ label, help, ...props }) {
  return <label className="mt-5 flex flex-col text-sm font-medium">{label}<Textarea className="mt-1.5 min-h-28" {...props}/>{help && <span className="mt-1 text-xs font-normal text-[var(--color-muted)]">{help}</span>}</label>;
}
