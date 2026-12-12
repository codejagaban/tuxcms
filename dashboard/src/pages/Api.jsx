import { useLocation, useNavigate } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/shadcn/tabs';
import { useAuth } from '../lib/auth';
import ApiKeys from '../components/settings/ApiKeys';
import PreviewKey from '../components/settings/PreviewKey';
import Webhooks from '../components/settings/Webhooks';

const TABS = [
  { id: 'keys', label: 'API keys' },
  { id: 'webhooks', label: 'Webhooks' },
];

/**
 * What a site built elsewhere (Next.js, Astro, Nuxt) needs: the keys it reads
 * content with, and the addresses Publish calls so it rebuilds. The open tab
 * is kept in the address.
 */
export default function Api() {
  const { can } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const hashTab = location.hash.replace(/^#/, '');
  const active = TABS.some((tab) => tab.id === hashTab) ? hashTab : TABS[0].id;

  if (!can('manage settings')) {
    return (
      <div className="mx-auto max-w-[68rem]">
        <h1 className="page-heading">API &amp; webhooks</h1>
        <p className="page-deck">Only someone who manages settings can see the keys and webhooks.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[68rem]">
      <h1 className="page-heading">API &amp; webhooks</h1>
      <p className="page-deck">Connect a site built with Next.js, Astro, Nuxt or any other tool, and keep it up to date.</p>

      <Tabs value={active} onValueChange={(id) => navigate({ search: location.search, hash: id }, { replace: true })}>
        <TabsList aria-label="API & webhooks" activateOnFocus className="settings-tabs mt-5">
          {TABS.map((tab) => <TabsTrigger key={tab.id} value={tab.id}>{tab.label}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="keys" keepMounted className="space-y-5 pt-6"><ApiKeys /><PreviewKey /></TabsContent>
        <TabsContent value="webhooks" keepMounted className="space-y-5 pt-6"><Webhooks /></TabsContent>
      </Tabs>
    </div>
  );
}
