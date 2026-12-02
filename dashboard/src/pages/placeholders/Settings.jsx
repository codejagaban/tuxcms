import { useState, useEffect } from 'react';
import { Plus, Trash } from '../../lib/icons';
import toast from 'react-hot-toast';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import { Skeleton, FormSkeleton } from '../../components/ui/Skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { enquiryAPI, settingsAPI } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import EmailSending from '../../components/settings/EmailSending';

const Settings = () => {
  const { can } = useAuth();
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
  const [settings, setSettings] = useState({
    site_name: '',
    site_description: '',
    site_url: '',
    meta_keywords: '',
    google_analytics_id: '',
    google_site_verification: '',
    social_facebook: '',
    social_twitter: '',
    social_instagram: '',
    social_linkedin: '',
    social_tiktok: '',
    contact_email: '',
    hide_contact_email: '',
    contact_phone: '',
    contact_address: '',
    site_tagline: '',
    site_logo: '',
    forms_use_web3forms: '',
    web3forms_access_key: '',
    default_og_image: '',
    schema_logo: '',
    robots_extra: '',
    site_noindex: '',
    footer_intro: '',
    footer_support_email: '',
    privacy_url: '',
    terms_url: '',
    cookie_url: '',
    enquiry_email: '',
    contact_phone_2: '',
    whatsapp_number: '',
    whatsapp_message: '',
    company_number: '',
    google_reviews_url: '',
    chatwoot_website_token: '',
    chatwoot_base_url: '',
    tawk_property_id: '',
    umami_website_id: '',
    umami_script_url: '',
  });

  const [isLoading, setIsLoading] = useState(true);
  const [savingGroups, setSavingGroups] = useState({});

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
      setSettings({
        site_name: data.site_name || '',
        site_description: data.site_description || '',
        site_url: data.site_url || '',
        meta_keywords: data.meta_keywords || '',
        google_analytics_id: data.google_analytics_id || '',
        google_site_verification: data.google_site_verification || '',
        social_facebook: data.social_facebook || '',
        social_twitter: data.social_twitter || '',
        social_instagram: data.social_instagram || '',
        social_linkedin: data.social_linkedin || '',
        social_tiktok: data.social_tiktok || '',
        contact_email: data.contact_email || '',
        hide_contact_email: data.hide_contact_email || '',
        contact_phone: data.contact_phone || '',
        contact_address: data.contact_address || '',
        site_tagline: data.site_tagline || '',
        site_logo: data.site_logo || '',
        forms_use_web3forms: data.forms_use_web3forms || '',
        web3forms_access_key: data.web3forms_access_key || '',
        default_og_image: data.default_og_image || '',
        schema_logo: data.schema_logo || '',
        robots_extra: data.robots_extra || '',
        site_noindex: data.site_noindex || '',
        footer_intro: data.footer_intro || '',
        footer_support_email: data.footer_support_email || '',
        // Any footer link lists this site has; see `directories` below.
        ...Object.fromEntries(directoryKeys(data).map((key) => [key, data[key] || ''])),
        privacy_url: data.privacy_url || '',
        terms_url: data.terms_url || '',
        cookie_url: data.cookie_url || '',
        enquiry_email: data.enquiry_email || '',
        ...Object.fromEntries(kinds.map((kind) => [kind.setting, data[kind.setting] || ''])),
        ...Object.fromEntries(themeKeys.map((key) => [key, data[key] || ''])),
        contact_phone_2: data.contact_phone_2 || '',
        whatsapp_number: data.whatsapp_number || '',
        whatsapp_message: data.whatsapp_message || '',
        company_number: data.company_number || '',
        google_reviews_url: data.google_reviews_url || '',
        chatwoot_website_token: data.chatwoot_website_token || '',
        chatwoot_base_url: data.chatwoot_base_url || '',
        tawk_property_id: data.tawk_property_id || '',
        umami_website_id: data.umami_website_id || '',
        umami_script_url: data.umami_script_url || '',
      });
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
    setSettings((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const saveGroup = async (groupName, groupSettings) => {
    try {
      setSavingGroups((prev) => ({
        ...prev,
        [groupName]: true,
      }));

      const dataToSave = {};
      groupSettings.forEach((key) => {
        dataToSave[key] = settings[key];
      });

      await settingsAPI.update(dataToSave);
      toast.success(`${groupName} settings updated successfully`);
    } catch (error) {
      console.error('Error saving settings:', error);
      toast.error(`Failed to save ${groupName} settings`);
    } finally {
      setSavingGroups((prev) => ({
        ...prev,
        [groupName]: false,
      }));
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
    <div className="space-y-6">
      <div>
        <h1 className="page-heading">Settings</h1>
        <p className="page-deck">Manage identity, search defaults, contact details, and forms.</p>
      </div>

      {/* Site Settings */}
      <SettingsGroup
        title="Site Settings"
        description="Basic site information"
        fields={[
          { key: 'site_name', label: 'Site Name', placeholder: 'My Awesome Site' },
          { key: 'site_tagline', label: 'Tagline', placeholder: 'Shown under the site name in the footer' },
          { key: 'site_description', label: 'Site Description', placeholder: 'Your site description' },
          { key: 'site_url', label: 'Site URL', placeholder: 'https://example.com' },
          { key: 'site_logo', label: 'Logo URL', placeholder: '/media/logo.svg' },
        ]}
        settings={settings}
        onChange={handleInputChange}
        onSave={() => saveGroup('Site', ['site_name', 'site_tagline', 'site_description', 'site_url', 'site_logo'])}
        isSaving={savingGroups.Site}
      />

      {/* SEO Settings */}
      <SettingsGroup
        title="SEO Settings"
        description="Search engine optimization settings"
        fields={[
          { key: 'meta_keywords', label: 'Meta Keywords', placeholder: 'keyword1, keyword2, keyword3' },
          {
            key: 'default_og_image',
            label: 'Default Social Share Image',
            placeholder: 'https://example.com/share.jpg',
            help: 'Used when a page has no share image of its own. 1200×630 works best.',
          },
          {
            key: 'schema_logo',
            label: 'Logo for Search Engines',
            placeholder: '/themes/your-theme/images/logo-square.png',
            help: 'A square PNG that reads well on white. Named in the business details search engines read. Falls back to the Logo URL above.',
          },
          { key: 'google_analytics_id', label: 'Google Analytics ID', placeholder: 'G-XXXXXXXXXX or GTM-XXXXXXXX', help: 'The ID from Google Analytics: either a measurement ID (G-) or a Google tag ID (GTM-). Loads once the site is visible to search engines.' },
          { key: 'google_site_verification', label: 'Google Site Verification', placeholder: 'verification code' },
          {
            key: 'robots_extra',
            label: 'Extra robots.txt Rules',
            type: 'textarea',
            placeholder: 'Disallow: /private/',
            help: 'Appended to the generated robots.txt. The sitemap line is added automatically.',
          },
          {
            key: 'site_noindex',
            label: 'Discourage search engines from indexing this site',
            type: 'checkbox',
            help: 'Serves "Disallow: /" and marks every page noindex. Non-production environments do this automatically.',
          },
        ]}
        settings={settings}
        onChange={handleInputChange}
        onSave={() => saveGroup('SEO', ['meta_keywords', 'default_og_image', 'schema_logo', 'google_analytics_id', 'google_site_verification', 'robots_extra', 'site_noindex'])}
        isSaving={savingGroups.SEO}
      />

      {/* Social Settings */}
      <SettingsGroup
        title="Social Media Settings"
        description="Links to your social media profiles"
        fields={[
          { key: 'social_facebook', label: 'Facebook URL', placeholder: 'https://facebook.com/yourpage' },
          { key: 'social_twitter', label: 'Twitter URL', placeholder: 'https://twitter.com/yourhandle' },
          { key: 'social_instagram', label: 'Instagram URL', placeholder: 'https://instagram.com/yourhandle' },
          { key: 'social_linkedin', label: 'LinkedIn URL', placeholder: 'https://linkedin.com/in/yourprofile' },
          { key: 'social_tiktok', label: 'TikTok URL', placeholder: 'https://tiktok.com/@yourhandle' },
        ]}
        settings={settings}
        onChange={handleInputChange}
        onSave={() => saveGroup('Social', ['social_facebook', 'social_twitter', 'social_instagram', 'social_linkedin', 'social_tiktok'])}
        isSaving={savingGroups.Social}
      />

      {/* Contact details — shown in the footer and the Organization schema */}
      <SettingsGroup
        title="Contact Details"
        description="Shown in the site footer and in structured data"
        fields={[
          emailAlwaysHidden
            ? { key: 'contact_email', label: 'Contact Email', placeholder: 'contact@example.com', type: 'email', help: 'Never shown on the website, to keep it from spammers. Website forms still reach it.' }
            : { key: 'contact_email', label: 'Contact Email', placeholder: 'contact@example.com', type: 'email' },
          ...(emailAlwaysHidden ? [] : [{ key: 'hide_contact_email', label: 'Hide contact email on the website', placeholder: 'Type 1 to hide it, leave blank to show it' }]),
          { key: 'enquiry_email', label: 'Send website enquiries to', placeholder: 'Defaults to the contact email', type: 'email' },
          ...enquiryKinds.map((kind) => ({ key: kind.setting, label: `${kind.plural} go to`, placeholder: 'Defaults to the enquiries address', type: 'email' })),
          { key: 'contact_phone', label: 'Contact Phone', placeholder: '+44 20 7946 0000' },
          { key: 'contact_phone_2', label: 'Second Phone', placeholder: 'Optional' },
          {
            key: 'whatsapp_number',
            label: 'WhatsApp Number',
            placeholder: '07000 000000',
            help: 'The number behind the WhatsApp button, on themes that show one. It must be registered on WhatsApp. Leave blank to hide the button.',
          },
          { key: 'whatsapp_message', label: 'WhatsApp Opening Message', placeholder: 'Optional. The message already typed when a visitor opens the chat.' },
          { key: 'contact_address', label: 'Address', placeholder: '1 Example St, London' },
          { key: 'company_number', label: 'Company Number', placeholder: 'Shown in the footer when set' },
        ]}
        settings={settings}
        onChange={handleInputChange}
        onSave={() => saveGroup('Contact', ['contact_email', ...(emailAlwaysHidden ? [] : ['hide_contact_email']), 'enquiry_email', ...enquiryKinds.map((kind) => kind.setting), 'contact_phone', 'contact_phone_2', 'contact_address', 'company_number', 'whatsapp_number', 'whatsapp_message'])}
        isSaving={savingGroups.Contact}
      />

      {/* The mailbox form emails go out from (admins only). */}
      {can('manage settings') && <EmailSending />}

      <Card>
        <CardHeader>
          <CardTitle>Footer Directory</CardTitle>
          <p className="mt-1 text-sm text-[var(--color-muted)]">Maintain the footer introduction, support address, and service shortcuts.</p>
        </CardHeader>
        <CardContent className="space-y-5">
          <Input label="Footer introduction" name="footer_intro" value={settings.footer_intro} onChange={handleInputChange} placeholder="A short description of the business" />
          <Input label="Support email" name="footer_support_email" type="email" value={settings.footer_support_email} onChange={handleInputChange} placeholder="support@example.com" />
          {directories.map((key) => (
            <DirectoryField key={key} label={directoryLabel(key)} name={key} value={settings[key]} onChange={handleInputChange} />
          ))}
          <div className="flex items-center justify-end border-t border-[var(--color-rule-2)] pt-4">
            <Button
              variant="primary"
              onClick={() => saveGroup('Footer', ['footer_intro', 'footer_support_email', ...directories])}
              isLoading={savingGroups.Footer}
            >
              Save Changes
            </Button>
          </div>
        </CardContent>
      </Card>

      <SettingsGroup
        title="Legal Pages"
        description="Create each policy as a normal CMS page, then enter its path here to show it in the shared footer."
        fields={[
          { key: 'privacy_url', label: 'Privacy policy path', placeholder: '/privacy/' },
          { key: 'terms_url', label: 'Terms path', placeholder: '/terms/' },
          { key: 'cookie_url', label: 'Cookie policy path', placeholder: '/cookies/' },
        ]}
        settings={settings}
        onChange={handleInputChange}
        onSave={() => saveGroup('Legal', ['privacy_url', 'terms_url', 'cookie_url'])}
        isSaving={savingGroups.Legal}
      />

      {/* Third-party services: each loads on the live site only once its id is set */}
      <SettingsGroup
        title="Integrations"
        description="Live chat, privacy-friendly analytics and Google reviews. Leave a field blank to keep that service switched off."
        fields={[
          { key: 'google_reviews_url', label: 'Google review link', placeholder: 'https://g.page/r/.../review' },
          { key: 'chatwoot_website_token', label: 'Chatwoot website token', placeholder: 'Live chat' },
          { key: 'chatwoot_base_url', label: 'Chatwoot URL', placeholder: 'https://app.chatwoot.com' },
          { key: 'tawk_property_id', label: 'Tawk.to property / widget id', placeholder: 'Used when Chatwoot is blank' },
          { key: 'umami_website_id', label: 'Umami website id', placeholder: 'Analytics' },
          { key: 'umami_script_url', label: 'Umami script URL', placeholder: 'https://cloud.umami.is/script.js' },
        ]}
        settings={settings}
        onChange={handleInputChange}
        onSave={() => saveGroup('Integrations', ['google_reviews_url', 'chatwoot_website_token', 'chatwoot_base_url', 'tawk_property_id', 'umami_website_id', 'umami_script_url'])}
        isSaving={savingGroups.Integrations}
      />

      {/* Forms: the CMS's own inbox, or Web3Forms if switched on */}
      <SettingsGroup
        title="Forms"
        description="Every contact form on the site sends to your Enquiries inbox, where the spam filter checks it first. Clean messages are also emailed to the enquiry address under Contact."
        fields={[
          {
            key: 'forms_use_web3forms',
            type: 'checkbox',
            label: 'Send contact forms to Web3Forms instead',
            help: 'Messages then skip the inbox and its spam filter, and arrive only by email. Needs a Web3Forms key.',
          },
          { key: 'web3forms_access_key', label: 'Web3Forms Access Key', placeholder: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx' },
        ]}
        settings={settings}
        onChange={handleInputChange}
        onSave={() => saveGroup('Forms', ['forms_use_web3forms', 'web3forms_access_key'])}
        isSaving={savingGroups.Forms}
      />

      {/* Whatever the site's theme lets editors change, as its theme.json
          declares it. Each group saves on its own, like the cards above. */}
      {themeGroups.map((group) => (
        <SettingsGroup
          key={group.group}
          title={group.group}
          description="Set by this site's theme."
          fields={group.fields.map((field) => ({
            key: field.key,
            label: field.label,
            type: field.type,
            placeholder: field.placeholder || '',
            help: field.help || undefined,
          }))}
          settings={settings}
          onChange={handleInputChange}
          onSave={() => saveGroup(group.group, group.fields.map((field) => field.key))}
          isSaving={savingGroups[group.group]}
        />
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

const DirectoryField = ({ label, name, value, onChange }) => {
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
    </fieldset>
  );
};

const SettingsGroup = ({ title, description, fields, settings, onChange, onSave, isSaving }) => {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between">
          <div>
            <CardTitle>{title}</CardTitle>
            <p className="text-sm text-[var(--color-muted)] mt-1">{description}</p>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {fields.map((field) => {
          const value = settings[field.key] || '';

          if (field.type === 'checkbox') {
            return (
              <div key={field.key}>
                <label className="flex items-start gap-2 text-sm text-[var(--color-ink-2)]">
                  <input
                    type="checkbox"
                    className="mt-0.5 rounded border-[var(--color-rule)]"
                    name={field.key}
                    checked={!!value}
                    // Settings are stored as strings, so map the checked state
                    // onto the same {name, value} shape the text inputs emit.
                    onChange={(e) =>
                      onChange({ target: { name: field.key, value: e.target.checked ? '1' : '' } })
                    }
                  />
                  <span>{field.label}</span>
                </label>
                {field.help && <p className="mt-1 ml-6 text-xs text-[var(--color-muted)]">{field.help}</p>}
              </div>
            );
          }

          if (field.type === 'textarea') {
            return (
              <div key={field.key}>
                <label className="mb-2 block text-sm font-medium text-[var(--color-ink-2)]">{field.label}</label>
                <textarea
                  name={field.key}
                  rows={3}
                  placeholder={field.placeholder}
                  value={value}
                  onChange={onChange}
                  className="field-control font-mono text-[13px]"
                />
                {field.help && <p className="mt-1 text-xs text-[var(--color-muted)]">{field.help}</p>}
              </div>
            );
          }

          return (
            <div key={field.key}>
              <Input
                label={field.label}
                placeholder={field.placeholder}
                name={field.key}
                type={field.type || 'text'}
                value={value}
                onChange={onChange}
                containerClassName="w-full"
              />
              {field.help && <p className="mt-1 text-xs text-[var(--color-muted)]">{field.help}</p>}
            </div>
          );
        })}

        <div className="flex items-center justify-end pt-4 border-t border-[var(--color-rule-2)]">
          <Button variant="primary" onClick={onSave} isLoading={isSaving}>
            Save Changes
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

export default Settings;
