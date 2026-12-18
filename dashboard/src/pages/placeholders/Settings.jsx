import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/shadcn/tabs';
import { Checkbox } from '@/components/shadcn/checkbox';
import { Input as InputControl } from '@/components/shadcn/input';
import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ContactBook, FloppyDisk, FormEdit, GlobeHemisphereWest, ImageSquare, LayoutBottom, MagnifyingGlass, Plus, Scale, Share, Stack, Trash } from '../../lib/icons';
import MediaPicker from '../../components/editor/MediaPicker';
import { toast } from '@/components/shadcn/toast';
import { Button } from '@/components/shadcn/button';
import { ActionLabel } from '../../components/ui/Done';
import { useDone } from '../../lib/useDone';
import Input from '../../components/ui/Input';
import { FormSkeleton } from '../../components/ui/Skeleton';
import { Skeleton } from '@/components/shadcn/skeleton';
import { apiErrorMessage, enquiryAPI, settingsAPI } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import EmailSending from '../../components/settings/EmailSending';
import SettingsCard from '../../components/settings/SettingsCard';
import DeleteSite from '../../components/settings/DeleteSite';
import { Textarea } from '@/components/shadcn/textarea';

// The settings every site has, whatever its theme.
const CORE_KEYS = [
  'site_name', 'site_tagline', 'site_description', 'site_url', 'site_logo',
  'meta_keywords', 'default_og_image', 'schema_logo', 'google_analytics_id', 'google_site_verification', 'robots_extra', 'site_noindex',
  'social_facebook', 'social_twitter', 'social_instagram', 'social_linkedin', 'social_tiktok',
  'contact_email', 'hide_contact_email', 'enquiry_email', 'contact_phone', 'contact_phone_2', 'whatsapp_number', 'whatsapp_message', 'contact_address', 'company_number',
  'footer_intro', 'footer_support_email',
  'privacy_url', 'terms_url', 'cookie_url',
  'forms_use_web3forms', 'web3forms_access_key',
];

// The tabs across the top. The open one is kept in the address (#seo), so a
// reload or a shared link lands on it.
// The parts of the dashboard a site can do without, each kept as "1" or "0".
const FEATURE_KEYS = { feature_blog: 'blog', feature_jobs: 'jobs' };

// In the order a small business reaches for them: who it is, how to reach
// it, how its website emails it, then how it is found.
const SETTINGS_TABS = [
  { id: 'general', label: 'General' },
  { id: 'contact', label: 'Contact details' },
  { id: 'email', label: 'Email & forms' },
  { id: 'seo', label: 'Search & social' },
  { id: 'theme', label: 'Theme', selfHosted: true },
  // TuxCMS Cloud: exporting and deleting the site, for its admins.
  { id: 'site', label: 'Site', cloud: true, admin: true },
];

const Settings = () => {
  const { can, user, refresh } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const tabRefs = useRef({});
  // The footer link lists this site's settings hold.
  const [directories, setDirectories] = useState([]);
  // The kinds of enquiry this site's forms send, each of which can be
  // emailed to an address of its own.
  const [enquiryKinds, setEnquiryKinds] = useState([]);
  // Settings the site's theme declares in its theme.json, in groups.
  const [themeGroups, setThemeGroups] = useState([]);
  // A theme can keep the email off the website for good; then there is no
  // switch to show it.
  const [emailAlwaysHidden, setEmailAlwaysHidden] = useState(false);
  const [settings, setSettings] = useState(() => Object.fromEntries(CORE_KEYS.map((key) => [key, ''])));
  // The values as last loaded or saved, to tell which groups have edits.
  const [saved, setSaved] = useState({});
  const [errors, setErrors] = useState({});

  const [isLoading, setIsLoading] = useState(true);
  const [savingGroups, setSavingGroups] = useState({});
  // The group whose Save button just worked, shown in that button.
  const [savedGroup, flashSaved] = useDone();

  // Tabs a person cannot use are not shown to them.
  const tabs = SETTINGS_TABS.filter((tab) => (!tab.needs || can(tab.needs))
    && !(tab.selfHosted && user?.cloud)
    && (!tab.cloud || user?.cloud)
    && (!tab.admin || user?.role === 'admin'));
  // Forms sit with email sending; an old #forms link still lands there.
  const hashTab = location.hash.replace(/^#/, '').replace(/^forms$/, 'email');
  // Keys and webhooks moved to a page of their own.
  useEffect(() => {
    if (hashTab === 'api') navigate('/dashboard/api', { replace: true });
  }, [hashTab, navigate]);
  const active = tabs.some((tab) => tab.id === hashTab) ? hashTab : tabs[0].id;

  const openTab = (id) => {
    navigate({ search: location.search, hash: id }, { replace: true });
  };

  // On a narrow screen the row scrolls sideways; keep the open tab in it,
  // including one opened straight from the address. Only the row moves.
  useEffect(() => {
    const button = tabRefs.current[active];
    const row = button?.parentElement;
    if (!row) return;
    const gutter = parseFloat(getComputedStyle(row).paddingLeft) || 0;
    if (button.offsetLeft - gutter < row.scrollLeft) row.scrollLeft = button.offsetLeft - gutter;
    else if (button.offsetLeft + button.offsetWidth + gutter > row.scrollLeft + row.clientWidth) {
      row.scrollLeft = button.offsetLeft + button.offsetWidth + gutter - row.clientWidth;
    }
  }, [active, isLoading]);

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      setIsLoading(true);
      const [response, kindsResponse, themeResponse] = await Promise.all([
        settingsAPI.get(),
        enquiryAPI.kinds().catch(() => ({ data: { data: [] } })),
        settingsAPI.theme().catch(() => ({ data: { data: [] } })),
      ]);
      const data = response.data.data || {};
      const kinds = kindsResponse.data.data || [];
      setEnquiryKinds(kinds);
      const groups = themeResponse.data.data || [];
      setThemeGroups(groups);
      setEmailAlwaysHidden(Boolean(themeResponse.data.email_always_hidden));
      const themeKeys = groups.flatMap((group) => group.fields.map((field) => field.key));

      setDirectories(directoryKeys(data));
      const loaded = Object.fromEntries([
        ...CORE_KEYS,
        // Any footer link lists this site has; see `directories` below.
        ...directoryKeys(data),
        ...kinds.map((kind) => kind.setting),
        ...themeKeys,
      ].map((key) => [key, data[key] || '']));
      // A site that has never chosen is shown what it already uses, so the
      // boxes start as the menu stands rather than as the bare setting.
      Object.entries(FEATURE_KEYS).forEach(([key, feature]) => {
        loaded[key] = user?.features?.[feature] === false ? '0' : '1';
      });
      setSettings(loaded);
      setSaved(loaded);
    } catch (error) {
      console.error('Error fetching settings:', error);
      if (error.response?.status !== 400) {
        toast.add({ type: 'error', title: 'Failed to load settings' });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setSettings((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  // Every group the screen shows, in order, with the tab it sits under.
  const groups = [
    {
      tab: 'general',
      name: 'Site',
      title: 'Site details',
      icon: GlobeHemisphereWest,
      tone: 'sky',
      description: 'The name, tagline and logo used across the website.',
      fields: [
        { key: 'site_name', label: 'Site name', placeholder: 'My Awesome Site' },
        { key: 'site_tagline', label: 'Tagline', placeholder: 'Shown under the site name in the footer' },
        { key: 'site_description', label: 'Site description', placeholder: 'Your site description' },
        { key: 'site_url', label: 'Site URL', placeholder: 'https://example.com' },
        { key: 'site_logo', label: 'Logo', placeholder: '/media/logo.svg', type: 'image' },
      ],
    },
    // What the menu lists, for admins. Saving it redraws the menu.
    ...(can('manage settings') ? [{
      tab: 'general',
      name: 'Features',
      title: 'Features',
      icon: Stack,
      tone: 'orange',
      description: 'What this website uses. Anything switched off leaves the menu and the dashboard. Nothing is deleted.',
      after: refresh,
      fields: [
        { key: 'feature_blog', label: 'Blog', type: 'checkbox', off: '0', help: 'Posts, their tags and their authors.' },
        { key: 'feature_jobs', label: 'Jobs', type: 'checkbox', off: '0', help: 'Vacancies, and the applications they bring in.' },
      ],
    }] : []),
    {
      tab: 'general',
      name: 'Legal',
      title: 'Legal pages',
      icon: Scale,
      tone: 'amber',
      description: 'Create each policy as a normal page, then enter its path here to link it in the footer.',
      fields: [
        { key: 'privacy_url', label: 'Privacy policy path', placeholder: '/privacy/' },
        { key: 'terms_url', label: 'Terms path', placeholder: '/terms/' },
        { key: 'cookie_url', label: 'Cookie policy path', placeholder: '/cookies/' },
      ],
    },
    {
      tab: 'seo',
      name: 'SEO',
      title: 'Search engines',
      icon: MagnifyingGlass,
      tone: 'emerald',
      description: 'What search engines and social shares see when a page sets nothing of its own.',
      fields: [
        { key: 'meta_keywords', label: 'Meta keywords', placeholder: 'keyword1, keyword2, keyword3' },
        {
          key: 'default_og_image',
          label: 'Default social share image',
          placeholder: 'https://example.com/share.jpg',
          type: 'image',
          help: 'Used when a page has no share image of its own. 1200×630 works best.',
        },
        {
          key: 'schema_logo',
          label: 'Logo for search engines',
          placeholder: '/themes/your-theme/images/logo-square.png',
          type: 'image',
          help: 'A square PNG that reads well on white. Falls back to the logo under General.',
        },
        { key: 'google_analytics_id', label: 'Google Analytics ID', placeholder: 'G-XXXXXXXXXX or GTM-XXXXXXXX', half: true },
        { key: 'google_site_verification', label: 'Google site verification', placeholder: 'verification code', half: true },
        {
          key: 'robots_extra',
          label: 'Extra robots.txt rules',
          type: 'textarea',
          placeholder: 'Disallow: /private/',
          help: 'Added to the generated robots.txt. The sitemap line is added automatically.',
        },
        {
          key: 'site_noindex',
          label: 'Discourage search engines from indexing this site',
          type: 'checkbox',
          help: 'Serves "Disallow: /" and marks every page noindex. Non-production environments do this automatically.',
        },
      ],
    },
    {
      tab: 'seo',
      name: 'Social',
      title: 'Social profiles',
      icon: Share,
      tone: 'pink',
      description: 'Linked from the footer and named in the details search engines read.',
      fields: [
        { key: 'social_facebook', label: 'Facebook URL', placeholder: 'https://facebook.com/yourpage' },
        { key: 'social_twitter', label: 'Twitter URL', placeholder: 'https://twitter.com/yourhandle' },
        { key: 'social_instagram', label: 'Instagram URL', placeholder: 'https://instagram.com/yourhandle' },
        { key: 'social_linkedin', label: 'LinkedIn URL', placeholder: 'https://linkedin.com/in/yourprofile' },
        { key: 'social_tiktok', label: 'TikTok URL', placeholder: 'https://tiktok.com/@yourhandle' },
      ],
    },
    {
      tab: 'contact',
      name: 'Contact',
      title: 'Contact details',
      icon: ContactBook,
      tone: 'teal',
      description: 'Shown in the footer and in structured data, and where website enquiries are emailed.',
      fields: [
        emailAlwaysHidden
          ? { key: 'contact_email', label: 'Contact email', placeholder: 'contact@example.com', type: 'email', help: 'Never shown on the website, to keep it from spammers. Website forms still reach it.' }
          : { key: 'contact_email', label: 'Contact email', placeholder: 'contact@example.com', type: 'email' },
        ...(emailAlwaysHidden ? [] : [{ key: 'hide_contact_email', label: 'Hide the contact email on the website', type: 'checkbox', help: 'Website forms still reach it.' }]),
        { key: 'enquiry_email', label: 'Send website enquiries to', placeholder: 'Defaults to the contact email', type: 'email' },
        ...enquiryKinds.map((kind) => ({ key: kind.setting, label: `${kind.plural} go to`, placeholder: 'Defaults to the enquiries address', type: 'email' })),
        { key: 'contact_phone', label: 'Contact phone', placeholder: '+44 20 7946 0000', half: true },
        { key: 'contact_phone_2', label: 'Second phone', placeholder: 'Optional', half: true },
        {
          key: 'whatsapp_number',
          label: 'WhatsApp number',
          placeholder: '07000 000000',
          help: 'The number behind the WhatsApp button, on themes that show one. It must be registered on WhatsApp. Leave blank to hide the button.',
        },
        { key: 'whatsapp_message', label: 'WhatsApp opening message', placeholder: 'Optional. The message already typed when a visitor opens the chat.' },
        { key: 'contact_address', label: 'Address', placeholder: '1 Example St, London' },
        { key: 'company_number', label: 'Company number', placeholder: 'Shown in the footer when set' },
      ],
    },
    // The mailbox form emails go out from (admins only). It saves on its own.
    // In the cloud every site sends through TuxCMS, so there is none to set.
    ...(can('manage settings') && !user?.cloud ? [{ tab: 'email', name: 'Email', custom: <EmailSending /> }] : []),
    ...(user?.cloud && user?.role === 'admin' ? [{ tab: 'site', name: 'Site', custom: <DeleteSite /> }] : []),
    // Keys for a site built elsewhere to read content with (admins only).
    // The addresses Publish calls so those sites rebuild.
    {
      tab: 'email',
      name: 'Forms',
      title: 'Forms',
      icon: FormEdit,
      tone: 'violet',
      description: 'Contact forms send to your Enquiries inbox, where the spam filter checks them first. Clean messages are also emailed to the enquiry address.',
      fields: [
        {
          key: 'forms_use_web3forms',
          type: 'checkbox',
          label: 'Send contact forms to Web3Forms instead',
          help: 'Messages then skip the inbox and its spam filter, and arrive only by email. Needs a Web3Forms key.',
        },
        { key: 'web3forms_access_key', label: 'Web3Forms access key', placeholder: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx' },
      ],
    },
    {
      tab: 'theme',
      name: 'Footer',
      title: 'Footer directory',
      icon: LayoutBottom,
      tone: 'lime',
      description: 'The footer introduction, support address, and service shortcuts.',
      keys: ['footer_intro', 'footer_support_email', ...directories],
      render: () => (
        <div className="space-y-5">
          <Input label="Footer introduction" name="footer_intro" value={settings.footer_intro} onChange={handleInputChange} placeholder="A short description of the business" error={errors.footer_intro} />
          <Input label="Support email" name="footer_support_email" type="email" value={settings.footer_support_email} onChange={handleInputChange} placeholder="support@example.com" error={errors.footer_support_email} />
          {directories.map((key) => (
            <DirectoryField key={key} label={directoryLabel(key)} name={key} value={settings[key]} onChange={handleInputChange} error={errors[key]} />
          ))}
        </div>
      ),
    },
    // Whatever the site's theme lets editors change, as its theme.json
    // declares it. Each group saves on its own, like the cards above.
    ...themeGroups.map((group) => ({
      tab: 'theme',
      name: group.group,
      title: group.group,
      description: "Set by this site's theme.",
      fields: group.fields.map((field) => ({
        key: field.key,
        label: field.label,
        type: field.type,
        placeholder: field.placeholder || '',
        help: field.help || undefined,
      })),
    })),
  ].map((group) => ({ ...group, keys: group.keys || group.fields?.map((field) => field.key) || [] }));

  const tabOfKey = (key) => groups.find((group) => group.keys.includes(key))?.tab;

  const saveGroup = async (groupName, groupSettings) => {
    try {
      setSavingGroups((prev) => ({ ...prev, [groupName]: true }));

      const dataToSave = {};
      groupSettings.forEach((key) => {
        dataToSave[key] = settings[key];
      });

      await settingsAPI.update(dataToSave);
      setSaved((prev) => ({ ...prev, ...dataToSave }));
      flashSaved(groupName);
      await groups.find((group) => group.name === groupName)?.after?.();
    } catch (error) {
      console.error('Error saving settings:', error);
      // A field the server turned down says so beside the field, and its tab opens.
      const fieldErrors = Object.fromEntries(
        Object.entries(error.response?.data?.errors || {})
          .map(([key, messages]) => [key.replace(/^settings\./, ''), Array.isArray(messages) ? messages[0] : messages]),
      );
      const failing = Object.keys(fieldErrors);
      if (failing.length) {
        setErrors((prev) => ({ ...prev, ...fieldErrors }));
        const tab = failing.map(tabOfKey).find(Boolean);
        if (tab && tab !== active) openTab(tab);
      }
      toast.add({ type: 'error', title: apiErrorMessage(error, `Failed to save ${groupName} settings`) });
    } finally {
      setSavingGroups((prev) => ({ ...prev, [groupName]: false }));
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-6 w-40" />
        <FormSkeleton />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[68rem]">
      <h1 className="page-heading">Settings</h1>
      <p className="page-deck">Manage identity, contact details, email, and how the site is found.</p>

      {/* The arrow keys move along the tabs and open each one as they go. */}
      <Tabs value={active} onValueChange={openTab}>
      <TabsList aria-label="Settings" activateOnFocus className="settings-tabs mt-5">
        {tabs.map((tab) => (
          <TabsTrigger
            key={tab.id}
            value={tab.id}
            ref={(node) => { tabRefs.current[tab.id] = node; }}
          >
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>

      {/* Every panel stays mounted, so edits in one tab survive a look at another. */}
      {tabs.map((tab) => (
        <TabsContent
          key={tab.id}
          value={tab.id}
          keepMounted
          className="space-y-5 pt-6"
        >
          {groups.filter((group) => group.tab === tab.id).map((group) => {
            if (group.custom) return <div key={group.name}>{group.custom}</div>;
            const dirty = group.keys.some((key) => (settings[key] ?? '') !== (saved[key] ?? ''));
            return (
              <SettingsCard
                key={group.name}
                title={group.title}
                icon={group.icon}
                tone={group.tone}
                description={group.description}
                status={dirty ? 'Unsaved changes' : null}
                footer={(
                  <Button onClick={() => saveGroup(group.name, group.keys)} disabled={savingGroups[group.name]}>
                    <ActionLabel icon={FloppyDisk} label="Save changes" busyLabel="Saving…" busy={savingGroups[group.name]} done={savedGroup === group.name && 'Saved'} doneWords={['Saved']} onAccent />
                  </Button>
                )}
              >
                {group.render ? group.render() : <Fields fields={group.fields} settings={settings} errors={errors} onChange={handleInputChange} />}
              </SettingsCard>
            );
          })}
        </TabsContent>
      ))}
      </Tabs>
    </div>
  );
};

// A theme can keep lists of footer links in settings named
// `footer_<something>_links`. Which lists exist is up to the site, so the
// screen shows whichever ones its settings hold rather than a fixed set.
const directoryKeys = (data) => Object.keys(data).filter((key) => /^footer_.+_links$/.test(key)).sort();
const directoryLabel = (key) => {
  const words = key.replace(/^footer_|_links$/g, '').replace(/_/g, ' ');
  return `${words.charAt(0).toUpperCase()}${words.slice(1)} links`;
};

const parseDirectory = (value) => {
  try {
    const rows = JSON.parse(value || '[]');
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
};

const ErrorText = ({ error }) => (error ? <p className="mt-1.5 text-sm font-medium text-[var(--color-danger)]">{error}</p> : null);

const DirectoryField = ({ label, name, value, onChange, error }) => {
  const rows = parseDirectory(value);
  const emit = (nextRows) => onChange({ target: { name, value: JSON.stringify(nextRows) } });
  const update = (index, key, nextValue) => emit(rows.map((row, rowIndex) => rowIndex === index ? { ...row, [key]: nextValue } : row));

  return (
    <fieldset>
      <div className="mb-2 flex items-center justify-between gap-3">
        <legend className="text-sm font-medium text-[var(--color-ink-2)]">{label}</legend>
        <Button type="button" variant="outline" size="sm" onClick={() => emit([...rows, { label: '', url: '' }])}>
          <Plus className="h-4 w-4" weight="bold" /> Add link
        </Button>
      </div>
      <div className="space-y-2">
        {rows.length === 0 && <p className="text-sm text-[var(--color-muted)]">Using the theme's own links. Add a link to replace them.</p>}
        {rows.map((row, index) => (
          <div key={`${name}-${index}`} className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)_auto] items-center gap-2">
            <InputControl className="text-sm" aria-label={`${label} link ${index + 1} label`} value={row.label || ''} onChange={(event) => update(index, 'label', event.target.value)} placeholder="Label" />
            <InputControl className="text-sm" aria-label={`${label} link ${index + 1} URL`} value={row.url || ''} onChange={(event) => update(index, 'url', event.target.value)} placeholder="/contact/ or https://…" />
            <button type="button" className="icon-button" aria-label={`Remove ${row.label || 'link'}`} onClick={() => emit(rows.filter((_, rowIndex) => rowIndex !== index))}>
              <Trash className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
      <ErrorText error={error} />
    </fieldset>
  );
};

// An image setting: chosen from the media library, or typed as an address.
// A small preview shows what is set.
function ImageField({ field, value, error, onChange }) {
  const [picking, setPicking] = useState(false);
  const set = (url) => onChange({ target: { name: field.key, value: url } });
  const id = `setting-${field.key}`;
  return (
    <>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-[var(--color-ink-2)]">{field.label}</label>
      <div className="flex items-start gap-2.5">
        {value && (
          <img src={value} alt="" className="size-10 shrink-0 rounded-xl bg-[var(--color-paper-2)] object-contain" />
        )}
        <Input
          id={id}
          placeholder={field.placeholder}
          name={field.key}
          value={value}
          onChange={onChange}
          error={error}
          containerClassName="min-w-0 flex-1"
        />
        <Button type="button" variant="outline" className="h-10 shrink-0" onClick={() => setPicking(true)}>
          <ImageSquare className="h-4 w-4" />
          Choose
        </Button>
      </div>
      <MediaPicker
        isOpen={picking}
        currentUrl={value}
        onClose={() => setPicking(false)}
        onSelect={(url) => { set(url); setPicking(false); }}
      />
    </>
  );
}

// A group's fields. Two short ones marked `half` share a row on wider screens.
const Fields = ({ fields, settings, errors, onChange }) => (
  <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
    {fields.map((field) => {
      const value = settings[field.key] || '';
      const error = errors[field.key];
      const span = field.half ? '' : 'sm:col-span-2';

      if (field.type === 'checkbox') {
        return (
          <div key={field.key} className={span}>
            <label className="flex items-start gap-2.5 text-sm text-[var(--color-ink-2)]">
              <Checkbox
                className="mt-0.5"
                name={field.key}
                // On as the site reads it: anything but blank or 0.
                checked={value !== '' && value !== '0'}
                // Settings are stored as strings, so map the checked state
                // onto the same {name, value} shape the text inputs emit.
                onCheckedChange={(checked) => onChange({ target: { name: field.key, value: checked ? '1' : (field.off ?? '') } })}
              />
              <span>{field.label}</span>
            </label>
            {field.help && <p className="mt-1 ml-[1.625rem] text-xs leading-5 text-[var(--color-muted)]">{field.help}</p>}
            <ErrorText error={error} />
          </div>
        );
      }

      if (field.type === 'textarea') {
        const id = `setting-${field.key}`;
        return (
          <div key={field.key} className={span}>
            <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-[var(--color-ink-2)]">{field.label}</label>
            <Textarea
              id={id}
              name={field.key}
              rows={3}
              placeholder={field.placeholder}
              value={value}
              onChange={onChange}
              aria-invalid={error ? 'true' : undefined}
              className="font-mono text-[13px]"
            />
            {field.help && <p className="mt-1 text-xs leading-5 text-[var(--color-muted)]">{field.help}</p>}
            <ErrorText error={error} />
          </div>
        );
      }

      if (field.type === 'image') {
        return (
          <div key={field.key} className={span}>
            <ImageField field={field} value={value} error={error} onChange={onChange} />
            {field.help && <p className="mt-1 text-xs leading-5 text-[var(--color-muted)]">{field.help}</p>}
          </div>
        );
      }

      return (
        <div key={field.key} className={span}>
          <Input
            label={field.label}
            placeholder={field.placeholder}
            name={field.key}
            type={field.type || 'text'}
            value={value}
            onChange={onChange}
            error={error}
            containerClassName="w-full"
          />
          {field.help && <p className="mt-1 text-xs leading-5 text-[var(--color-muted)]">{field.help}</p>}
        </div>
      );
    })}
  </div>
);

export default Settings;
