// @ts-check
import { defineConfig, envField } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

// Every page is built ahead of time as plain HTML. Only the form routes and
// draft preview run on demand, which is what the Cloudflare adapter is for.
export default defineConfig({
  adapter: cloudflare({
    // TuxCMS already serves each picture in several widths.
    imageService: 'passthrough',
    // Pages are built in Node, so the build reads TUXCMS_URL and TUXCMS_KEY
    // from .env or the build's own variables.
    prerenderEnvironment: 'node',
  }),
  env: {
    schema: {
      // Where TuxCMS answers: https://api.tuxcms.com for TuxCMS Cloud, or
      // the address of your own install.
      TUXCMS_URL: envField.string({ context: 'server', access: 'public' }),
      // The site's public key, from the dashboard under API & webhooks.
      TUXCMS_KEY: envField.string({ context: 'server', access: 'secret' }),
      // Only for "Preview on site". Leave it out and preview is switched off.
      TUXCMS_PREVIEW_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
    },
  },
});
