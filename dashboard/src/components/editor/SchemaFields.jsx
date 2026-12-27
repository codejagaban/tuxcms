import { createContext, useContext, useEffect, useId, useMemo, useState } from 'react';
import SelectField from '@/components/ui/SelectField';
import { Checkbox } from '@/components/shadcn/checkbox';
import { Input } from '@/components/shadcn/input';
import { Plus, CaretUp, CaretDown, CaretRight, X, ImageSquare } from '../../lib/icons';
import MediaPicker from './MediaPicker';
import MediaThumb from './MediaThumb';
import { isFilm } from '../../lib/film';
import { newValue, shownInPanel } from '../../lib/editorSchema';
import { Textarea } from '@/components/shadcn/textarea';

// The side panel's controls for one section, drawn from its type's schema
// (see App\Support\ThemeManifest for the field types). Text that is edited on
// the preview is marked `inspector: false` and left out here.

export const inputCls = 'field-control text-sm';

export const Field = ({ label, children }) => (
  <label className="block">
    <span className="mb-1 block text-xs font-medium text-[var(--color-muted)]">{label}</span>
    {children}
  </label>
);

// The words a list item goes by in its row: its first naming field, else
// its first text, else its place in the list.
const summaryOf = (item, label, index) => {
  if (item && typeof item === 'object') {
    const named = item.title || item.question || item.author || item.name || item.label;
    if (named) return named;
    const text = Object.values(item).find((value) => typeof value === 'string' && value.trim() !== '');
    if (text) return text;
  }
  return `${label} ${index + 1}`;
};

/**
 * One control. `compact` is for a field inside a list item, where the
 * placeholder stands in for the label so the rows stay short, as they
 * always have; the label is still given to assistive technology.
 */
function Control({ field, value, onChange, name, compact }) {
  const [picking, setPicking] = useState(false);
  const { site } = useContext(PanelContext);
  const placeholder = field.placeholder ?? (compact ? field.label : undefined);

  switch (field.type) {
    case 'textarea':
    case 'richtext':
      return (
        <Textarea
          className={`${inputCls} h-16 resize-none`}
          value={value ?? ''}
          placeholder={placeholder}
          aria-label={compact ? name : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case 'number':
      return (
        <Input
          className={inputCls}
          type="number"
          step="any"
          value={value ?? ''}
          placeholder={placeholder}
          aria-label={compact ? name : undefined}
          onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
        />
      );
    case 'boolean':
      // Sits inside a <label> on its own, so needs no name of its own.
      return (
        <Checkbox
          checked={!!value}
          onCheckedChange={(checked) => onChange(checked)}
        />
      );
    case 'select':
      return (
        <SelectField
          className="text-sm"
          value={String(value ?? field.options[0]?.value ?? '')}
          aria-label={compact ? name : undefined}
          // An option's value may be a number; save it as one.
          onValueChange={(chosen) => onChange(field.options.find((option) => String(option.value) === chosen)?.value ?? chosen)}
          options={field.options.map((option) => ({ value: String(option.value), label: option.label }))}
        />
      );
    case 'image': {
      // A path that is not an upload is a file of the site's own.
      const shown = site && /^\/(?!storage\/)/.test(value || '') ? `${site.replace(/\/$/, '')}${value}` : value;
      return (
        <div className="flex items-center gap-2">
          {value && (
            // What the address points at, so a path is never the only clue.
            <MediaThumb src={shown} className="h-10 w-10 shrink-0 rounded-md object-cover" />
          )}
          <Input
            className={`${inputCls} min-w-0 flex-1`}
            value={value ?? ''}
            placeholder={placeholder ?? '/storage/… or https://…'}
            aria-label={compact ? name : undefined}
            onChange={(e) => onChange(e.target.value)}
          />
          <button
            type="button"
            onClick={() => setPicking(true)}
            title="Choose from the media library"
            aria-label={`Choose ${name} from the media library`}
            className="icon-button shrink-0"
          >
            <ImageSquare className="h-4 w-4" />
          </button>
          <MediaPicker
            isOpen={picking}
            currentUrl={value ?? ''}
            site={site}
            video={isFilm(value)}
            onClose={() => setPicking(false)}
            onSelect={(url) => { onChange(url); setPicking(false); }}
          />
        </div>
      );
    }
    default:
      // text and url: a url may be a path on the site, so it is not type="url".
      return (
        <Input
          className={inputCls}
          inputMode={field.type === 'url' ? 'url' : undefined}
          value={value ?? ''}
          placeholder={placeholder}
          aria-label={compact ? name : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      );
  }
}

/**
 * What the panel is asked to do beyond drawing its fields: show the ones a
 * theme keeps for the preview (`all`, where nothing is typed on the page),
 * open the field a click on the page asked for (`focus`), and know the
 * address of a site that is served elsewhere (`site`), where its own files are.
 */
const PanelContext = createContext({ all: false, focus: null, site: null });

/** A field with its label, or a whole list, findable by its path. */
function FieldRow({ path, ...row }) {
  return <div data-field-path={path} className="min-w-0"><FieldBody path={path} {...row} /></div>;
}

function FieldBody({ field, value, onChange, name, compact, context, path }) {
  if (field.type === 'list') {
    return <ListField field={field} value={value} onChange={onChange} name={name} nested={compact} context={context} path={path} />;
  }
  if (field.type === 'boolean') {
    return (
      <label className="flex items-center gap-2 text-sm text-[var(--color-ink-2)]">
        <Control field={field} value={value} onChange={onChange} name={name} compact={compact} />
        {field.label}
      </label>
    );
  }
  // In a list item, a one-line field that has a placeholder stands bare, as
  // the built-in lists always have; anything else keeps a visible label, so
  // a filled-in value still says what it is.
  if (compact && field.placeholder && !['textarea', 'richtext', 'select'].includes(field.type)) {
    return <Control field={field} value={value} onChange={onChange} name={name} compact />;
  }
  return (
    <Field label={field.label}>
      <Control field={field} value={value} onChange={onChange} name={name} compact={compact} />
    </Field>
  );
}

/**
 * A repeatable list: add, remove and reorder its items, and edit each. Its
 * `name` is the list's label, qualified by the item it sits in when nested
 * ("Offer 1 Included"), so every control has a name of its own.
 *
 * An item with fields of its own folds away to a single row, so a long list
 * reads as a list: open the one being edited, and a new item opens at once.
 */
function ListField({ field, value, onChange, name, nested, context, path }) {
  const { all, focus } = useContext(PanelContext);
  const items = Array.isArray(value) ? value : [];
  const scalar = typeof field.item === 'string';
  const itemFields = scalar ? [] : Object.entries(field.item).filter(([, child]) => all || shownInPanel(child));
  const folds = itemFields.length > 0;
  const baseId = useId();

  // Which items are open, by position; moved and removed with their items.
  const [open, setOpen] = useState(() => new Set());
  const toggle = (index) => setOpen((now) => {
    const next = new Set(now);
    if (next.has(index)) next.delete(index); else next.add(index);
    return next;
  });

  // The page asked for something inside one of these items: open it.
  const asked = focus?.path?.startsWith(`${path}.`) ? Number.parseInt(focus.path.slice(path.length + 1), 10) : null;
  const askedAt = focus?.at;
  useEffect(() => {
    if (Number.isInteger(asked)) setOpen((now) => new Set(now).add(asked));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askedAt]);

  const set = (next) => onChange(next);
  const move = (from, to) => {
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    [next[from], next[to]] = [next[to], next[from]];
    set(next);
    setOpen((now) => {
      const swapped = new Set();
      now.forEach((i) => swapped.add(i === from ? to : i === to ? from : i));
      return swapped;
    });
  };
  const remove = (index) => {
    set(items.filter((_, i) => i !== index));
    setOpen((now) => {
      const kept = new Set();
      now.forEach((i) => { if (i < index) kept.add(i); else if (i > index) kept.add(i - 1); });
      return kept;
    });
  };
  const add = () => {
    set([...items, newValue(scalar ? { type: field.item, label: field.label } : field)]);
    setOpen((now) => new Set(now).add(items.length));
  };
  const setItem = (index, next) => set(items.map((item, i) => (i === index ? next : item)));

  const Heading = nested ? 'h4' : 'h3';

  return (
    <div className="min-w-0">
      <div className="mb-2 flex items-center justify-between gap-2">
        <Heading className="min-w-0 text-xs font-semibold text-[var(--color-muted)]">
          {field.label} items ({items.length})
        </Heading>
        <button
          type="button"
          onClick={add}
          aria-label={`Add ${name}`}
          className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-medium text-[var(--color-ink)]"
        >
          <Plus className="h-4 w-4" weight="bold" /> Add
        </button>
      </div>
      <ul className="space-y-1.5">
        {items.map((item, index) => {
          const itemName = `${name} ${index + 1}`;
          const isOpen = open.has(index);
          const bodyId = `${baseId}-${index}`;
          return (
            <li
              key={index}
              data-field-path={`${path}.${index}`}
              className={`min-w-0 rounded-lg border ${isOpen ? 'border-[var(--color-rule)]' : 'border-[var(--color-rule-2)]'} ${nested ? 'bg-[var(--color-paper-2)]' : 'bg-[var(--color-paper)]'}`}
            >
              {/* While the item is open its row stays in view, so the fields
                  below always say whose they are; a nested row sits under
                  its group's. The offsets take back the panel's 1rem top
                  padding, so nothing scrolls past above the row. */}
              <div
                className={`flex items-center gap-1 rounded-t-lg px-2.5 py-1 ${isOpen && folds
                  ? `sticky z-10 border-b border-[var(--color-rule-2)] bg-[var(--color-paper-3)] ${nested ? 'top-[2.25rem]' : '-top-4'}`
                  : 'rounded-b-lg'}`}
              >
                {scalar ? (
                  <>
                    <span className="w-5 shrink-0 text-xs text-[var(--color-muted)]">{index + 1}</span>
                    <div className="min-w-0 flex-1 py-1">
                      <Control field={{ type: field.item, label: field.label }} value={item} onChange={(next) => setItem(index, next)} name={itemName} compact />
                    </div>
                  </>
                ) : (
                  // The whole row opens and closes the item.
                  <button
                    type="button"
                    onClick={() => toggle(index)}
                    aria-expanded={isOpen}
                    aria-controls={bodyId}
                    aria-label={`${itemName}: ${summaryOf(item, field.label, index)}`}
                    className="flex min-h-11 min-w-0 flex-1 items-center gap-1.5 text-left"
                  >
                    <CaretRight
                      className={`h-3.5 w-3.5 shrink-0 text-[var(--color-muted)] transition-transform duration-150 motion-reduce:transition-none ${isOpen ? 'rotate-90' : ''}`}
                      weight="bold"
                    />
                    <span className="w-5 shrink-0 text-xs text-[var(--color-muted)]">{index + 1}</span>
                    <span className={`min-w-0 flex-1 truncate text-sm ${isOpen ? 'font-medium text-[var(--color-ink)]' : 'text-[var(--color-ink-2)]'}`}>
                      {isOpen && context && <span className="font-normal text-[var(--color-muted)]">{context} › </span>}
                      {summaryOf(item, field.label, index)}
                    </span>
                  </button>
                )}
                <RowButton title={`Move ${itemName} up`} disabled={index === 0} onClick={() => move(index, index - 1)}>
                  <CaretUp className="h-4 w-4" weight="bold" />
                </RowButton>
                <RowButton title={`Move ${itemName} down`} disabled={index === items.length - 1} onClick={() => move(index, index + 1)}>
                  <CaretDown className="h-4 w-4" weight="bold" />
                </RowButton>
                <RowButton title={`Remove ${itemName}`} onClick={() => remove(index)}>
                  <X className="h-4 w-4" />
                </RowButton>
              </div>
              {folds && isOpen && (
                // One column, never wider than the item: a column sized to
                // its content grows to a nested list's longest one-line row
                // and pushes the whole panel sideways.
                <div id={bodyId} className="grid grid-cols-[minmax(0,1fr)] gap-3 px-2.5 pb-2 pt-3">
                  {itemFields.map(([key, child]) => (
                    <FieldRow
                      key={key}
                      path={`${path}.${index}.${key}`}
                      field={child}
                      value={item?.[key]}
                      name={`${itemName} ${child.label}`}
                      onChange={(next) => setItem(index, { ...(item || {}), [key]: next })}
                      compact
                      context={summaryOf(item, field.label, index)}
                    />
                  ))}
                  {/* Where this item ends and the next begins. */}
                  <button
                    type="button"
                    onClick={() => toggle(index)}
                    className="flex min-h-9 items-center gap-1.5 justify-self-start pointer-coarse:min-h-11 text-xs text-[var(--color-muted)] hover:text-[var(--color-ink)]"
                  >
                    <CaretUp className="h-3.5 w-3.5" weight="bold" />
                    <span className="max-w-[16rem] truncate">Close {summaryOf(item, field.label, index)}</span>
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function RowButton({ children, onClick, title, disabled }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      disabled={disabled}
      className="min-h-11 min-w-9 shrink-0 text-[var(--color-muted)] hover:text-[var(--color-ink)] disabled:opacity-30"
    >
      {children}
    </button>
  );
}

/**
 * Every panel field of a section type, in schema order.
 *
 * @param fields   the type's fields, path => field
 * @param read     (path) => the section's value at that path
 * @param write    (path, value) => store a value at that path
 */
export default function SchemaFields({ fields, read, write, all = false, focus = null, site = null }) {
  const asked = useMemo(() => ({ all, focus, site }), [all, focus, site]);

  return (
    <PanelContext.Provider value={asked}>
      {Object.entries(fields)
        .filter(([, field]) => all || shownInPanel(field))
        .map(([path, field]) => (
          <FieldRow key={path} path={path} field={field} value={read(path)} onChange={(value) => write(path, value)} name={field.label} />
        ))}
    </PanelContext.Provider>
  );
}
