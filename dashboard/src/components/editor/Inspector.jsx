import { useEffect, useMemo, useRef, useState } from 'react';
import { PAGE_STATUS_OPTIONS } from '@/components/ui/statusOptions';
import SelectField from '@/components/ui/SelectField';
import { Checkbox } from '@/components/shadcn/checkbox';
import { Input } from '@/components/shadcn/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/shadcn/tabs';
import { motion as Motion } from 'motion/react';
import {
  Plus, Trash, CaretUp, CaretDown, Eye, EyeSlash,
} from '../../lib/icons';
import { Badge } from '@/components/shadcn/badge';
import { useAuth } from '../../lib/auth';
import SchemaFields, { Field, inputCls } from './SchemaFields';
import ResizeHandle from './ResizeHandle';
import { usePanelWidth } from '../../lib/usePanelWidth';
import { getPath, setPath, shownInPanel } from '../../lib/editorSchema';
import { Textarea } from '@/components/shadcn/textarea';

/**
 * Right-hand control panel. Three tabs:
 *  - Page:    page-level settings + the ordered list of sections
 *  - Section: structural controls for the selected section
 *  - SEO:     search / social metadata
 */
export default function Inspector({
  page, selected, sectionTypes, savedHomepage,
  updatePage, updateSeo, updateSection, updateData,
  addSection, removeSection, moveSection, selectSection,
  fieldFocus = null, site = null,
}) {
  // A page opens on its Page tab: its settings and its list of sections,
  // where most pages are worked on. A section's own options are one click on.
  const [tab, setTab] = useState('page');
  const [addOpen, setAddOpen] = useState(false);
  const [panelWidth, setPanelWidth] = usePanelWidth();
  const panelRef = useRef(null);

  // A click on the page asks for a field: open the section's tab, then put
  // the caret in that field, or in the nearest thing above it that is shown.
  const askedAt = fieldFocus?.at;
  useEffect(() => {
    if (!fieldFocus) return undefined;
    setTab('section');
    // Once the tab and any list item it sits in have opened.
    const timer = window.setTimeout(() => {
      const parts = fieldFocus.path.split('.');
      let row = null;
      while (parts.length && !row) {
        row = panelRef.current?.querySelector(`[data-field-path="${CSS.escape(parts.join('.'))}"]`);
        parts.pop();
      }
      if (!row) return;
      row.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      row.querySelector('input:not([type="hidden"]), textarea, [contenteditable="true"], select, button')?.focus({ preventScroll: true });
    }, 80);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askedAt]);
  // The types this page may hold, from the server: null until they arrive.
  const types = useMemo(() => new Map((sectionTypes || []).map((type) => [type.type, type])), [sectionTypes]);
  const labelOf = (type) => types.get(type)?.label || type;

  return (
    <aside
      ref={panelRef}
      style={panelWidth ? { '--panel-w': `${panelWidth}px` } : undefined}
      className="relative flex h-full w-[var(--panel-w,clamp(22rem,30vw,28rem))] shrink-0 flex-col border-l border-[var(--color-rule-2)] bg-[var(--color-paper)] max-[767px]:fixed max-[767px]:inset-x-0 max-[767px]:bottom-0 max-[767px]:z-30 max-[767px]:h-[46dvh] max-[767px]:w-full max-[767px]:border-l-0 max-[767px]:border-t">
      <ResizeHandle width={panelWidth} onResize={setPanelWidth} />
      <Tabs value={tab} onValueChange={setTab} className="min-h-0 flex-1">
      <TabsList aria-label="Editor controls">
        {[['page', 'Page'], ['section', 'Section'], ['seo', 'SEO']].map(([id, text]) => (
          <TabsTrigger key={id} value={id} className="min-h-10 flex-1 px-3 pt-2.5 pb-2.5 text-sm">{text}</TabsTrigger>
        ))}
      </TabsList>

      <div className="flex-1 overflow-y-auto p-4">
        <TabsContent value="page">
          <PageTab
            page={page}
            selected={selected}
            savedHomepage={savedHomepage}
            updatePage={updatePage}
            addSection={addSection}
            removeSection={removeSection}
            moveSection={moveSection}
            selectSection={selectSection}
            updateSection={updateSection}
            addOpen={addOpen}
            setAddOpen={setAddOpen}
            sectionTypes={sectionTypes}
            labelOf={labelOf}
          />
        </TabsContent>
        <TabsContent value="section">
          <SectionTab
            selected={selected}
            schema={selected ? types.get(selected.type) : null}
            loaded={sectionTypes != null}
            labelOf={labelOf}
            updateSection={updateSection}
            updateData={updateData}
            goToPage={() => setTab('page')}
            site={site}
            fieldFocus={fieldFocus}
          />
        </TabsContent>
        <TabsContent value="seo"><SeoTab seo={page.seo || {}} updateSeo={updateSeo} /></TabsContent>
      </div>
      </Tabs>
    </aside>
  );
}

function PageTab({
  page, selected, savedHomepage, updatePage, addSection, removeSection, moveSection,
  selectSection, updateSection, addOpen, setAddOpen, sectionTypes, labelOf,
}) {
  // Whether a page is live is for a role that may publish to decide.
  const publisher = useAuth().can('publish site');
  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <Field label="Title">
          <Input className={inputCls} value={page.title || ''} onChange={(e) => updatePage({ title: e.target.value })} />
        </Field>
        <Field label="Slug">
          <Input className={inputCls} value={page.slug || ''} onChange={(e) => updatePage({ slug: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Status">
            <SelectField
              className="text-sm"
              value={page.status || 'draft'}
              disabled={!publisher}
              title={publisher ? undefined : 'An editor or admin decides what is live'}
              onValueChange={(status) => updatePage({ status })}
              options={PAGE_STATUS_OPTIONS}
            />
          </Field>
          <Field label="Template">
            <Input className={inputCls} value={page.template || ''} onChange={(e) => updatePage({ template: e.target.value })} placeholder="default" />
          </Field>
        </div>
        {/* The homepage cannot be switched off here: a site with none builds
            with no front page. It moves when another page is made the homepage. */}
        {savedHomepage ? (
          <div className="text-sm text-[var(--color-ink-2)]">
            <label className="flex items-center gap-2">
              <Checkbox checked disabled />
              This is the homepage
            </label>
            <p className="mt-1 pl-6 text-xs text-[var(--color-muted)]">To change it, open another page and set that one as the homepage.</p>
          </div>
        ) : (
          <label className="flex items-center gap-2 text-sm text-[var(--color-ink-2)]">
            <Checkbox checked={!!page.is_homepage} onCheckedChange={(checked) => updatePage({ is_homepage: checked })} />
            Set as homepage
          </label>
        )}

        {/* Site navigation is derived from the page tree, so these two fields
            are the nav editor — there is no separate menu builder. */}
        <label className="flex items-center gap-2 text-sm text-[var(--color-ink-2)]">
          <Checkbox
            checked={page.show_in_nav !== false}
            onCheckedChange={(checked) => updatePage({ show_in_nav: checked })}
          />
          Show in site navigation
        </label>

        {page.show_in_nav !== false && !page.is_homepage && (
          <Field label="Navigation label">
            <Input
              className={inputCls}
              value={page.nav_label || ''}
              onChange={(e) => updatePage({ nav_label: e.target.value })}
              placeholder={page.title || 'Defaults to the page title'}
            />
          </Field>
        )}
        <Field label="Excerpt">
          <Textarea className={`${inputCls} h-20 resize-none`} value={page.excerpt || ''} onChange={(e) => updatePage({ excerpt: e.target.value })} />
        </Field>
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-xs font-semibold text-[var(--color-muted)]">Sections</h3>
          <div className="relative">
            <button
              type="button"
              onClick={() => setAddOpen((o) => !o)}
              className="inline-flex items-center gap-1 text-sm text-[var(--color-ink)] font-medium"
            >
              <Plus className="h-4 w-4" weight="bold" /> Add
            </button>
            {addOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setAddOpen(false)} />
                <div className="absolute right-0 z-20 mt-1 w-56 rounded-lg border border-[var(--color-rule-2)] bg-[var(--color-paper)] shadow-lg py-1 max-h-72 overflow-y-auto">
                  {sectionTypes == null && (
                    <p className="px-3 py-2 text-sm text-[var(--color-muted)]">Loading section types…</p>
                  )}
                  {(sectionTypes || []).map((type) => (
                    <button
                      key={type.type}
                      onClick={() => { addSection(type.type); setAddOpen(false); }}
                      className="w-full text-left px-3 py-2 hover:bg-[var(--color-paper-2)]"
                    >
                      <div className="text-sm font-medium text-[var(--color-ink)]">{type.label}</div>
                      <div className="text-xs text-[var(--color-muted)]">{type.blurb}</div>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        {(page.sections || []).length === 0 && (
          <p className="text-sm text-[var(--color-muted)] py-4 text-center">No sections yet. Add one to begin.</p>
        )}

        <ul className="space-y-1.5">
          {(page.sections || []).map((s, i) => {
            const isSel = selected && s._uid === selected._uid;
            return (
              <Motion.li
                key={s._uid}
                // Moving a section up or down slides it to its new place.
                layout="position"
                transition={{ type: 'spring', stiffness: 480, damping: 42 }}
                className={`group relative flex items-center rounded-lg border px-2.5 py-2 cursor-pointer ${
                  isSel ? 'border-[var(--color-rule)] bg-[var(--color-paper-3)]' : 'border-[var(--color-rule-2)] hover:border-[var(--color-rule)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => selectSection(s._uid)}
                  aria-pressed={!!isSel}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left"
                >
                  {/* On the grey of a chosen row, the small grey text darkens so it stays readable. */}
                  <span className={`w-5 shrink-0 text-center text-xs font-medium ${isSel ? 'text-[var(--color-ink)]' : 'text-[var(--color-muted)]'}`}>{i + 1}</span>
                  {/* While the row's actions show, the name ends just short of
                      them with an ellipsis instead of running underneath. */}
                  <div className="min-w-0 flex-1 group-hover:pr-[9.5rem] group-focus-within:pr-[9.5rem]">
                    <div className="truncate text-sm font-medium text-[var(--color-ink)]" title={s.title || labelOf(s.type)}>
                      {s.title || labelOf(s.type)}
                    </div>
                    <div className={`text-xs ${isSel ? 'text-[var(--color-ink-2)]' : 'text-[var(--color-muted)]'}`}>{labelOf(s.type)}</div>
                  </div>
                </button>
                {/* The row actions are hidden until the row is hovered or focused, so
                    they are laid over its right edge rather than holding the panel
                    open. The name then gets the whole row to itself. */}
                <div
                  className={`pointer-events-none absolute inset-y-px right-px flex items-center gap-0.5 rounded-r-lg pl-1 pr-2 opacity-0 transition-opacity motion-reduce:transition-none group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100 ${
                    isSel ? 'bg-[var(--color-paper-3)]' : 'bg-[var(--color-paper)]'
                  }`}
                >
                  <IconBtn title={s.is_visible ? 'Hide' : 'Show'} onClick={(e) => { e.stopPropagation(); updateSection(s._uid, { is_visible: !s.is_visible }); }}>
                    {s.is_visible ? <Eye className="h-4 w-4" /> : <EyeSlash className="h-4 w-4 text-[var(--color-muted)]" />}
                  </IconBtn>
                  <IconBtn title="Move up" disabled={i === 0} onClick={(e) => { e.stopPropagation(); moveSection(s._uid, -1); }}>
                    <CaretUp className="h-4 w-4" weight="bold" />
                  </IconBtn>
                  <IconBtn title="Move down" disabled={i === page.sections.length - 1} onClick={(e) => { e.stopPropagation(); moveSection(s._uid, 1); }}>
                    <CaretDown className="h-4 w-4" weight="bold" />
                  </IconBtn>
                  <IconBtn title="Delete" onClick={(e) => { e.stopPropagation(); removeSection(s._uid); }}>
                    <Trash className="h-4 w-4 text-[var(--color-ink)]" weight="bold" />
                  </IconBtn>
                </div>
              </Motion.li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function SectionTab({ selected, schema, loaded, labelOf, updateSection, updateData, goToPage, site, fieldFocus }) {
  // A site served elsewhere: nothing is typed on its page, so every field is here.
  const remote = !!site;
  if (!selected) {
    return (
      <div className="text-center py-10">
        <p className="text-sm text-[var(--color-muted)]">No section selected.</p>
        <button onClick={goToPage} className="mt-2 text-sm text-[var(--color-ink)]">
          Choose one from the Page tab
        </button>
      </div>
    );
  }

  const read = (path) => getPath(selected, path);
  // title and content sit on the section; everything else is in its data.
  const write = (path, value) => {
    if (path === 'title' || path === 'content') {
      updateSection(selected._uid, { [path]: value });
    } else {
      updateData(selected._uid, setPath(selected.data || {}, path.replace(/^data\./, ''), value));
    }
  };
  const hasPanelFields = schema && (remote ? Object.keys(schema.fields).length > 0 : Object.values(schema.fields).some(shownInPanel));

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <Badge variant="primary">{labelOf(selected.type)}</Badge>
        <label className="flex items-center gap-2 text-sm text-[var(--color-muted)]">
          <Checkbox checked={!!selected.is_visible} onCheckedChange={(checked) => updateSection(selected._uid, { is_visible: checked })} />
          Visible
        </label>
      </div>

      <p className="text-xs text-[var(--color-muted)] -mt-2">
        {remote
          ? 'Click anything on the page to open its field here. The page follows as you type.'
          : 'Text is edited directly on the preview. Structural options are here.'}
      </p>

      {schema && <SchemaFields fields={schema.fields} read={read} write={write} all={remote} focus={fieldFocus} site={site} />}

      {schema && !hasPanelFields && (
        <p className="text-sm text-[var(--color-muted)]">This section has no extra options — edit its text on the preview.</p>
      )}
      {!schema && loaded && (
        <p className="text-sm text-[var(--color-muted)]">
          The theme that draws this page does not provide this type of section, so it cannot be saved here. Remove it, or switch the page back to a template that has it.
        </p>
      )}
    </div>
  );
}

function SeoTab({ seo, updateSeo }) {
  const f = (key) => (e) => updateSeo({ [key]: e.target.value });
  return (
    <div className="space-y-3">
      <Field label="Meta title">
        <Input className={inputCls} value={seo.meta_title || ''} onChange={f('meta_title')} />
      </Field>
      <Field label="Meta description">
        <Textarea className={`${inputCls} h-20 resize-none`} value={seo.meta_description || ''} onChange={f('meta_description')} />
      </Field>
      <Field label="Meta keywords">
        <Input className={inputCls} value={seo.meta_keywords || ''} onChange={f('meta_keywords')} placeholder="comma, separated" />
      </Field>
      <Field label="OG title">
        <Input className={inputCls} value={seo.og_title || ''} onChange={f('og_title')} />
      </Field>
      <Field label="OG description">
        <Textarea className={`${inputCls} h-16 resize-none`} value={seo.og_description || ''} onChange={f('og_description')} />
      </Field>
      <Field label="OG image URL">
        <Input className={inputCls} value={seo.og_image || ''} onChange={f('og_image')} placeholder="https://…" />
      </Field>
      <Field label="Robots">
        <SelectField
          className="text-sm"
          value={seo.robots || 'index, follow'}
          onValueChange={(robots) => updateSeo({ robots })}
          options={['index, follow', 'noindex, follow', 'index, nofollow', 'noindex, nofollow'].map((value) => ({ value, label: value }))}
        />
      </Field>
    </div>
  );
}

function IconBtn({ children, onClick, title, disabled }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      disabled={disabled}
      className="inline-flex min-h-11 min-w-9 items-center justify-center rounded-md text-[var(--color-muted)] hover:bg-[var(--color-rule-2)] hover:text-[var(--color-ink)] focus-visible:outline-offset-0 disabled:opacity-30 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}
