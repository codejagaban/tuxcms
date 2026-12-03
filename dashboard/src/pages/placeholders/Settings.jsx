import { motion as Motion } from 'motion/react';
import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Plus, Trash } from '../../lib/icons';
import toast from 'react-hot-toast';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import { Skeleton, FormSkeleton } from '../../components/ui/Skeleton';
import { apiErrorMessage, enquiryAPI, settingsAPI } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import EmailSending from '../../components/settings/EmailSending';
import SettingsCard from '../../components/settings/SettingsCard';

// The settings every site has, whatever its theme.
const CORE_KEYS = [
  'site_name', 'site_tagline', 'site_description', 'site_url', 'site_logo',
  'meta_keywords', 'default_og_image', 'schema_logo', 'google_analytics_id', 'google_site_verification', 'robots_extra', 'site_noindex',
  'social_facebook', 'social_twitter', 'social_instagram', 'social_linkedin', 'social_tiktok',
  'contact_email', 'hide_contact_email', 'enquiry_email', 'contact_phone', 'contact_phone_2', 'whatsapp_number', 'whatsapp_message', 'contact_address', 'company_number',
  'footer_intro', 'footer_support_email',
  'privacy_url', 'terms_url', 'cookie_url',
  'google_reviews_url', 'chatwoot_website_token', 'chatwoot_base_url', 'tawk_property_id', 'umami_website_id', 'umami_script_url',
  'forms_use_web3forms', 'web3forms_access_key',
];

// The tabs across the top. The open one is kept in the address (#seo), so a
// reload or a shared link lands on it.
const SETTINGS_TABS = [
  { id: 'general', label: 'General' },
  { id: 'seo', label: 'SEO & social' },
  { id: 'contact', label: 'Contact & email' },
  { id: 'forms', label: 'Forms & integrations' },
  { id: 'theme', label: 'Theme' },
];

const Settings = () => {
  const { can } = useAuth();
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

  const hashTab = location.hash.replace(/^#/, '');
  const active = SETTINGS_TABS.some((tab) => tab.id === hashTab) ? hashTab : SETTINGS_TABS[0].id;

  const openTab = (id, { focus = false } = {}) => {
    navigate({ search: location.search, hash: id }, { replace: true });
    if (focus) tabRefs.current[id]?.focus({ preventScroll: true });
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
      setSettings(loaded);
      setSaved(loaded);
    } catch (error) {
      console.error('Error fetching settings:', error);
      if (error.response?.status !== 400) {
        toast.error('Failed to load settings');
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
      description: 'The name, tagline and logo used across the website.',
      fields: [
        { key: 'site_name', label: 'Site name', placeholder: 'My Awesome Site' },
        { key: 'site_tagline', label: 'Tagline', placeholder: 'Shown under the site name in the footer' },
        { key: 'site_description', label: 'Site description', placeholder: 'Your site description' },
        { key: 'site_url', label: 'Site URL', placeholder: 'https://example.com', half: true },
        { key: 'site_logo', label: 'Logo URL', placeholder: '/media/logo.svg', half: true },
      ],
    },
    {
      tab: 'general',
      name: 'Legal',
      title: 'Legal pages',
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
      description: 'What search engines and social shares see when a page sets nothing of its own.',
      fields: [
        { key: 'meta_keywords', label: 'Meta keywords', placeholder: 'keyword1, keyword2, keyword3' },
        {
          key: 'default_og_image',
          label: 'Default social share image',
          placeholder: 'https://example.com/share.jpg',
          help: 'Used when a page has no share image of its own. 1200×630 works best.',
        },
        {
          key: 'schema_logo',
          label: 'Logo for search engines',
          placeholder: '/themes/your-theme/images/logo-square.png',
          help: 'A square PNG that reads well on white. Falls back to the logo URL under General.',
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
    ...(can('manage settings') ? [{ tab: 'contact', name: 'Email', custom: <EmailSending /> }] : []),
    {
      tab: 'forms',
      name: 'Forms',
      title: 'Forms',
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
      // Third-party services: each loads on the live site only once its id is set.
      tab: 'forms',
      name: 'Integrations',
      title: 'Integrations',
      description: 'Live chat, privacy-friendly analytics and Google reviews. Leave a field blank to keep that service off.',
      fields: [
        { key: 'google_reviews_url', label: 'Google review link', placeholder: 'https://g.page/r/.../review' },
        { key: 'chatwoot_website_token', label: 'Chatwoot website token', placeholder: 'Live chat', half: true },
        { key: 'chatwoot_base_url', label: 'Chatwoot URL', placeholder: 'https://app.chatwoot.com', half: true },
        { key: 'tawk_property_id', label: 'Tawk.to property / widget id', placeholder: 'Used when Chatwoot is blank' },
        { key: 'umami_website_id', label: 'Umami website id', placeholder: 'Analytics', half: true },
        { key: 'umami_script_url', label: 'Umami script URL', placeholder: 'https://cloud.umami.is/script.js', half: true },
      ],
    },
    {
      tab: 'theme',
      name: 'Footer',
      title: 'Footer directory',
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
      toast.success(`${groupName} settings updated successfully`);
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
      toast.error(apiErrorMessage(error, `Failed to save ${groupName} settings`));
    } finally {
      setSavingGroups((prev) => ({ ...prev, [groupName]: false }));
    }
  };

  // Arrow keys move along the tabs, as they do in any tab strip.
  const onTabKey = (event, index) => {
    const last = SETTINGS_TABS.length - 1;
    const next = { ArrowRight: index === last ? 0 : index + 1, ArrowLeft: index === 0 ? last : index - 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    openTab(SETTINGS_TABS[next].id, { focus: true });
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
      <p className="page-deck">Manage identity, search defaults, contact details, and forms.</p>

      <div role="tablist" aria-label="Settings" className="settings-tabs mt-5">
        {SETTINGS_TABS.map((tab, index) => (
          <button
            key={tab.id}
            ref={(node) => { tabRefs.current[tab.id] = node; }}
            type="button"
            role="tab"
            id={`settings-tab-${tab.id}`}
            aria-controls={`settings-panel-${tab.id}`}
            aria-selected={active === tab.id}
            tabIndex={active === tab.id ? 0 : -1}
            onClick={() => openTab(tab.id)}
            onKeyDown={(event) => onTabKey(event, index)}
            className="settings-tab"
          >
            {tab.label}
            {/* One underline, which slides to the chosen tab like the sidebar's highlight. */}
            {active === tab.id && (
              <Motion.span
                layoutId="settings-tab"
                className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[var(--color-ink)]"
                transition={{ type: 'spring', stiffness: 420, damping: 38 }}
              />
            )}
          </button>
        ))}
      </div>

      {/* Every panel stays mounted, so edits in one tab survive a look at another. */}
      {SETTINGS_TABS.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`settings-panel-${tab.id}`}
          aria-labelledby={`settings-tab-${tab.id}`}
          hidden={active !== tab.id}
          className="space-y-5 pt-6"
        >
          {groups.filter((group) => group.tab === tab.id).map((group) => {
            if (group.custom) return <div key={group.name}>{group.custom}</div>;
            const dirty = group.keys.some((key) => (settings[key] ?? '') !== (saved[key] ?? ''));
            return (
              <SettingsCard
                key={group.name}
                title={group.title}
                description={group.description}
                status={dirty ? 'Unsaved changes' : null}
                footer={(
                  <Button variant="primary" onClick={() => saveGroup(group.name, group.keys)} isLoading={savingGroups[group.name]}>
                    Save changes
                  </Button>
                )}
              >
                {group.render ? group.render() : <Fields fields={group.fields} settings={settings} errors={errors} onChange={handleInputChange} />}
              </SettingsCard>
            );
          })}
        </div>
      ))}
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
        <Button type="button" variant="ghost" size="sm" onClick={() => emit([...rows, { label: '', url: '' }])}>
          <Plus className="h-4 w-4" weight="bold" /> Add link
        </Button>
      </div>
      <div className="space-y-2">
        {rows.length === 0 && <p className="text-sm text-[var(--color-muted)]">Using the theme's own links. Add a link to replace them.</p>}
        {rows.map((row, index) => (
          <div key={`${name}-${index}`} className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)_auto] items-center gap-2">
            <input className="field-control text-sm" aria-label={`${label} link ${index + 1} label`} value={row.label || ''} onChange={(event) => update(index, 'label', event.target.value)} placeholder="Label" />
            <input className="field-control text-sm" aria-label={`${label} link ${index + 1} URL`} value={row.url || ''} onChange={(event) => update(index, 'url', event.target.value)} placeholder="/contact/ or https://…" />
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
              <input
                type="checkbox"
                className="mt-0.5 rounded border-[var(--color-rule)]"
                name={field.key}
                // On as the site reads it: anything but blank or 0.
                checked={value !== '' && value !== '0'}
                // Settings are stored as strings, so map the checked state
                // onto the same {name, value} shape the text inputs emit.
                onChange={(e) => onChange({ target: { name: field.key, value: e.target.checked ? '1' : '' } })}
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
            <textarea
              id={id}
              name={field.key}
              rows={3}
              placeholder={field.placeholder}
              value={value}
              onChange={onChange}
              aria-invalid={error ? 'true' : undefined}
              className="field-control font-mono text-[13px]"
            />
            {field.help && <p className="mt-1 text-xs leading-5 text-[var(--color-muted)]">{field.help}</p>}
            <ErrorText error={error} />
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
