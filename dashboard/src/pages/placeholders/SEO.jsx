import { useState, useEffect } from 'react';
import SelectField from '@/components/ui/SelectField';
import { toast } from '@/components/shadcn/toast';
import { Button } from '@/components/shadcn/button';
import { ActionLabel } from '../../components/ui/Done';
import { useDone } from '../../lib/useDone';
import { FloppyDisk } from '../../lib/icons';
import Input from '../../components/ui/Input';
import { FormSkeleton } from '../../components/ui/Skeleton';
import { Skeleton } from '@/components/shadcn/skeleton';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/shadcn/card';
import SearchPageList from '../../components/SearchPageList';
import { needsSearchDetails, pathOf, searchStateOf } from '../../lib/searchState';
import { SearchListing } from '../../lib/icons';
import { useAuth } from '../../lib/auth';
import { pageAPI, seoAPI } from '../../lib/api';
import { Textarea } from '@/components/shadcn/textarea';

// The address a search result shows for a page. A page with its own canonical
// address shows that. Otherwise the site is where this dashboard is, except in
// the cloud, where the site lives somewhere else and only the path is known.
const addressOf = (page, canonical, cloud) => {
  try {
    if (canonical) {
      const url = new URL(canonical);
      return `${url.host}${url.pathname === '/' ? '' : url.pathname}`;
    }
  } catch { /* Not a full address yet: fall back to the page's own. */ }
  const path = pathOf(page);
  return `${cloud ? '' : window.location.host}${path === '/' && !cloud ? '' : path}`;
};

// What the marks beside each page mean, in the list's own drawing.
const MARKS = [
  { page: { seo: { written: { title: true, description: true } } }, words: 'Written' },
  { page: { seo: { written: { title: true } } }, words: 'Part written' },
  { page: { seo: {} }, words: 'Not written' },
  { page: { seo: { robots: 'noindex' } }, words: 'Hidden' },
];

const SEO = () => {
  const { user } = useAuth();
  const [pages, setPages] = useState([]);
  const [selectedPageId, setSelectedPageId] = useState(null);
  const [selectedPage, setSelectedPage] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [seoData, setSeoData] = useState({
    meta_title: '',
    meta_description: '',
    meta_keywords: '',
    og_title: '',
    og_description: '',
    og_image: '',
    twitter_card: 'summary',
    twitter_title: '',
    twitter_description: '',
    canonical_url: '',
    robots: 'index, follow',
    schema_markup: '{}',
  });

  useEffect(() => {
      fetchPages();
    // The initial load deliberately runs once; selection changes load directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchPages = async () => {
    try {
      setIsLoading(true);
      const response = await pageAPI.list({ per_page: 100, include: 'seo' });
      const pagesData = response.data.data || [];
      setPages(pagesData);

      if (pagesData.length > 0) {
        const firstPage = pagesData[0];
        setSelectedPageId(firstPage.id);
        setSelectedPage(firstPage);
        fetchPageSEO(firstPage.id, firstPage);
      }
    } catch (error) {
      console.error('Error fetching pages:', error);
      if (error.response?.status !== 400) {
        toast.add({ type: 'error', title: 'Failed to load pages' });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const fetchPageSEO = async (pageId, knownPage = null) => {
    try {
      const page = knownPage || pages.find((p) => p.id === pageId) || selectedPage;
      setSelectedPage(page);

      try {
        const response = await seoAPI.get(pageId);
        const data = response.data.data || {};

        setSeoData({
          ...data,
          // A part nobody wrote arrives filled from the page. Leave its field
          // empty, so saving does not turn the page's own words into written ones.
          meta_title: data.written?.title ? data.meta_title : '',
          meta_description: data.written?.description ? data.meta_description : '',
          og_image: data.og_image || '',
          schema_markup: JSON.stringify(data.schema_markup || {}, null, 2),
        });
      } catch {
        // If SEO data doesn't exist, use defaults
        setSeoData({
          meta_title: page?.title || '',
          meta_description: page?.excerpt || '',
          meta_keywords: '',
          og_title: page?.title || '',
          og_description: page?.excerpt || '',
          og_image: '',
          twitter_card: 'summary',
          twitter_title: page?.title || '',
          twitter_description: page?.excerpt || '',
          canonical_url: '',
          robots: 'index, follow',
          schema_markup: '{}',
        });
      }
    } catch (error) {
      console.error('Error fetching page SEO:', error);
      if (error.response?.status !== 400) {
        toast.add({ type: 'error', title: 'Failed to load SEO data' });
      }
    }
  };

  const handlePageSelect = (pageId) => {
    setSelectedPageId(pageId);
    fetchPageSEO(pageId);
  };

  const [saved, flashSaved] = useDone();

  const handleSave = async () => {
    if (!selectedPageId) {
      toast.add({ type: 'error', title: 'Please select a page' });
      return;
    }

    try {
      setIsSaving(true);
      let schemaMarkup = null;

      try {
        schemaMarkup = seoData.schema_markup.trim()
          ? JSON.parse(seoData.schema_markup)
          : null;
      } catch {
        toast.add({ type: 'error', title: 'Schema markup must be valid JSON' });
        return;
      }

      const response = await seoAPI.update(selectedPageId, {
        ...seoData,
        schema_markup: schemaMarkup,
      });
      // The list's mark for this page follows what was just saved.
      const saved = response.data.data;
      setPages((current) => current.map((page) => (page.id === selectedPageId ? { ...page, seo: saved } : page)));
      flashSaved('Saved');
    } catch (error) {
      console.error('Error saving SEO data:', error);
      toast.add({ type: 'error', title: 'Failed to save SEO data' });
    } finally {
      setIsSaving(false);
    }
  };

  const needing = pages.filter(needsSearchDetails).length;

  if (isLoading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-6 w-40" />
        <FormSkeleton />
      </div>
    );
  }

  if (pages.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="page-heading">Search</h1>
          <p className="page-deck">
            Control how published pages appear in search and social previews.
          </p>
        </div>

        <Card>
          <CardContent className="pt-12">
            <div className="text-center">
              <div className="text-[var(--color-muted)] mb-4">
              </div>
              <h3 className="text-lg font-medium text-[var(--color-ink)]">No pages yet</h3>
              <p className="text-[var(--color-muted)] mt-2">
                Create a page first to manage its SEO settings
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-heading">Search</h1>
        <p className="page-deck">
          Control how published pages appear in search and social previews.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Page Selector */}
        <div>
          <Card className="lg:sticky lg:top-20">
            <CardHeader>
              <CardTitle>Pages</CardTitle>
              <CardDescription className="mt-0.5">{needing === 0
                ? 'Every public page has its search details.'
                : `${needing} public ${needing === 1 ? 'page still needs' : 'pages still need'} search details.`}</CardDescription>
            </CardHeader>
            {/* What each mark means, so the list can be read without hovering. */}
            <ul className="hidden flex-wrap gap-x-4 gap-y-1 px-5 pb-3 text-xs text-[var(--color-muted)] lg:flex" aria-label="What the marks mean">
              {MARKS.map(({ page, words }) => {
                const state = searchStateOf(page);
                return (
                  <li key={words} className="flex items-center gap-1.5">
                    <span style={{ color: state.tone }}><SearchListing title={state.title} description={state.description} hidden={state.hidden} className="h-4 w-4" /></span>
                    {words}
                  </li>
                );
              })}
            </ul>
            {/* Beside the form the list scrolls on its own and stays in view.
                On a phone it would be a scrolling box inside the scrolling
                page, so there the pages are a dropdown instead. Padded on
                every side so a row's focus ring is never cut by the scroll edge. */}
            <div className="hidden max-h-[calc(100vh-14rem)] overflow-y-auto p-2 lg:block">
              <SearchPageList pages={pages} selectedId={selectedPageId} onSelect={handlePageSelect} />
            </div>
            <div className="px-5 pb-5 lg:hidden">
              <SelectField
                aria-label="Page"
                value={selectedPageId}
                onValueChange={handlePageSelect}
                options={pages.map((page) => ({ value: page.id, label: `${page.title} (${searchStateOf(page).short})` }))}
              />
            </div>
          </Card>
        </div>

        {/* SEO Editor */}
        <div className="lg:col-span-2 space-y-6">
          {selectedPage && (
            <>
              {/* Basic Meta Tags */}
              <Card>
                <CardHeader>
                  <CardTitle>Meta tags</CardTitle>
                  <CardDescription>
                    These tags appear in search engine results
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Input
                    label="Meta title"
                    placeholder="SEO page title (50-60 characters)"
                    value={seoData.meta_title}
                    onChange={(e) =>
                      setSeoData({ ...seoData, meta_title: e.target.value })
                    }
                    containerClassName="w-full"
                  />

                  <div>
                    <label className="mb-2 text-sm font-medium text-[var(--color-ink-2)] block">
                      Meta description
                    </label>
                    <Textarea
                      placeholder="Page description (150-160 characters)"
                      value={seoData.meta_description}
                      onChange={(e) =>
                        setSeoData({
                          ...seoData,
                          meta_description: e.target.value,
                        })
                      }
                      rows="3"
                    />
                    <p className="text-xs text-[var(--color-muted)] mt-1">
                      {seoData.meta_description.length} characters
                    </p>
                  </div>
                </CardContent>
              </Card>

              {/* Search Preview */}
              <Card>
                <CardHeader>
                  <CardTitle>Google search preview</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="border border-[var(--color-rule)] rounded-lg p-4 bg-[var(--color-paper-2)]">
                    <div className="text-[var(--color-ink)] text-sm font-medium truncate">
                      {seoData.meta_title || selectedPage.title}
                    </div>
                    <div className="text-[var(--color-ink)] text-xs mt-1">
                      {addressOf(selectedPage, seoData.canonical_url, user?.cloud)}
                    </div>
                    <div className="text-[var(--color-ink-2)] text-sm mt-2 line-clamp-2">
                      {seoData.meta_description || selectedPage.excerpt}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Open Graph */}
              <Card>
                <CardHeader>
                  <CardTitle>Open Graph (social media)</CardTitle>
                  <CardDescription>
                    Control how your page appears when shared on social media
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Input
                    label="OG title"
                    placeholder="Social media title"
                    value={seoData.og_title}
                    onChange={(e) =>
                      setSeoData({ ...seoData, og_title: e.target.value })
                    }
                    containerClassName="w-full"
                  />

                  <div>
                    <label className="mb-2 text-sm font-medium text-[var(--color-ink-2)] block">
                      OG description
                    </label>
                    <Textarea
                      placeholder="Social media description"
                      value={seoData.og_description}
                      onChange={(e) =>
                        setSeoData({
                          ...seoData,
                          og_description: e.target.value,
                        })
                      }
                      rows="3"
                    />
                  </div>

                  <Input
                    label="OG image URL"
                    placeholder="https://example.com/image.jpg"
                    value={seoData.og_image}
                    onChange={(e) =>
                      setSeoData({ ...seoData, og_image: e.target.value })
                    }
                    containerClassName="w-full"
                  />

                  {seoData.og_image && (
                    <div className="mt-4">
                      <img
                        src={seoData.og_image}
                        alt="OG Preview"
                        className="w-full max-w-sm rounded-lg border border-[var(--color-rule)]"
                        onError={(e) => {
                          e.target.style.display = 'none';
                        }}
                      />
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Social Preview */}
              <Card>
                <CardHeader>
                  <CardTitle>Social media preview</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="border border-[var(--color-rule)] rounded-lg overflow-hidden">
                    {seoData.og_image && (
                      <img
                        src={seoData.og_image}
                        alt="Preview"
                        className="w-full h-48 object-cover"
                        onError={(e) => {
                          e.target.style.display = 'none';
                        }}
                      />
                    )}
                    <div className="p-4 bg-[var(--color-paper-2)]">
                      <div className="font-medium text-[var(--color-ink)] text-sm">
                        {seoData.og_title || selectedPage.title}
                      </div>
                      <div className="text-[var(--color-muted)] text-xs mt-1">
                        {seoData.og_description || selectedPage.excerpt}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Twitter Card */}
              <Card>
                <CardHeader>
                  <CardTitle>Twitter card</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <label htmlFor="twitter-card" className="mb-2 text-sm font-medium text-[var(--color-ink-2)] block">
                      Card type
                    </label>
                    <SelectField
                      id="twitter-card"
                      value={seoData.twitter_card}
                      onValueChange={(twitterCard) => setSeoData({ ...seoData, twitter_card: twitterCard })}
                      options={[
                        { value: 'summary', label: 'Summary' },
                        { value: 'summary_large_image', label: 'Summary Large Image' },
                        { value: 'app', label: 'App' },
                        { value: 'player', label: 'Player' },
                      ]}
                    />
                  </div>

                  <Input
                    label="Twitter title"
                    placeholder="Twitter title"
                    value={seoData.twitter_title}
                    onChange={(e) =>
                      setSeoData({ ...seoData, twitter_title: e.target.value })
                    }
                    containerClassName="w-full"
                  />

                  <div>
                    <label className="mb-2 text-sm font-medium text-[var(--color-ink-2)] block">
                      Twitter description
                    </label>
                    <Textarea
                      placeholder="Twitter description"
                      value={seoData.twitter_description}
                      onChange={(e) =>
                        setSeoData({
                          ...seoData,
                          twitter_description: e.target.value,
                        })
                      }
                      rows="3"
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Advanced SEO */}
              <Card>
                <CardHeader>
                  <CardTitle>Advanced SEO</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Input
                    label="Canonical URL"
                    placeholder="https://example.com/page"
                    value={seoData.canonical_url}
                    onChange={(e) =>
                      setSeoData({ ...seoData, canonical_url: e.target.value })
                    }
                    containerClassName="w-full"
                  />

                  <Input
                    label="Robots"
                    placeholder="index, follow"
                    value={seoData.robots}
                    onChange={(e) =>
                      setSeoData({ ...seoData, robots: e.target.value })
                    }
                    containerClassName="w-full"
                  />

                  <div>
                    <label className="mb-2 text-sm font-medium text-[var(--color-ink-2)] block">
                      Schema markup (JSON-LD)
                    </label>
                    <Textarea
                      placeholder='{"@context": "https://schema.org"}'
                      value={seoData.schema_markup}
                      onChange={(e) =>
                        setSeoData({ ...seoData, schema_markup: e.target.value })
                      }
                      className="font-mono text-[0.8125rem]"
                      rows="6"
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Save Button */}
              <div className="flex gap-3">
                <Button
                  onClick={handleSave}
                  className="w-full" disabled={isSaving}
                >
                  <ActionLabel icon={FloppyDisk} label="Save SEO changes" busyLabel="Saving…" busy={isSaving} done={saved} doneWords={['Saved']} onAccent />
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default SEO;
