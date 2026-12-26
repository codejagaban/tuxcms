import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';
const DASHBOARD_BASE_URL = import.meta.env.BASE_URL.replace(/\/$/, '');

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const apiErrorMessage = (error, fallback = 'Request failed') => {
  if (!error.response) {
    return 'Cannot reach the CMS server. Check that it is running and try again.';
  }

  if (error.response.status === 403) {
    return 'Your role cannot do that. Ask an admin if you need it.';
  }

  const validationErrors = error.response.data?.errors;
  if (validationErrors) {
    const first = Object.values(validationErrors).flat()[0];
    if (first) return first;
  }

  return error.response.data?.message || fallback;
};

// Attach the bearer token to every request.
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('auth_token');

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Bounce to login on 401, except for a sign-in that failed: that stays on the
// form, so the person sees why and can try again without retyping.
api.interceptors.response.use(
  (response) => {
    // A write that worked may leave something to publish; Publish listens.
    const method = (response.config?.method || 'get').toLowerCase();
    const url = String(response.config?.url || '');
    if (method !== 'get' && !url.startsWith('/auth') && !url.startsWith('/site/')) {
      window.dispatchEvent(new Event('tuxcms:changed'));
    }
    return response;
  },
  (error) => {
    if (error.response?.status === 401 && !/\/auth\/(login|register)$/.test(String(error.config?.url || ''))) {
      localStorage.removeItem('auth_token');
      localStorage.removeItem('user');
      window.location.href = `${DASHBOARD_BASE_URL}/login`;
    }
    return Promise.reject(error);
  }
);

// Auth endpoints
export const authAPI = {
  login: (email, password) => api.post('/auth/login', { email, password }),
  logout: () => api.post('/auth/logout'),
  getMe: () => api.get('/auth/me'),
  // Spends the one-time code the control panel opens this dashboard with.
  enter: (code) => api.post('/auth/enter', { code }),
  // Whether this is TuxCMS Cloud, where people sign up for themselves.
  options: () => api.get('/auth/options'),
  register: (data) => api.post('/auth/register', data),
  resendConfirmation: () => api.post('/auth/verify/resend'),
};

// TuxCMS Cloud: making sites, moving between them, invitations, and
// exporting or deleting the site being worked on.
export const cloudAPI = {
  createSite: (name) => api.post('/sites', { name }),
  chooseSite: (siteId) => api.put('/auth/site', { site_id: siteId }),
  invitation: (token) => api.get(`/invites/${encodeURIComponent(token)}`),
  accept: (token) => api.post(`/invites/${encodeURIComponent(token)}/accept`),
  invites: () => api.get('/site/invites'),
  invite: (data) => api.post('/site/invites', data),
  withdraw: (id) => api.delete(`/site/invites/${id}`),
  exportSite: () => api.get('/site/export', { responseType: 'blob' }),
  usage: () => api.get('/site/usage'),
  deleteSite: (name) => api.delete('/site', { data: { name } }),
};

// The control panel's deployments (its overall admin only).
export const deploymentAPI = {
  list: () => api.get('/deployments'),
  create: (data) => api.post('/deployments', data),
  update: (id, data) => api.put(`/deployments/${id}`, data),
  remove: (id) => api.delete(`/deployments/${id}`),
  check: (id) => api.post(`/deployments/${id}/check`),
  checkAll: () => api.post('/deployments/check'),
  // Everyone who signs in, on the panel and every site it manages.
  everyone: () => api.get('/deployments/people'),
  // What the spam filter holds on the panel and every site it manages.
  spam: () => api.get('/deployments/spam'),
  deleteSpam: (items) => api.post('/deployments/spam/delete', { items }),
  deleteAllSpam: (params) => api.post('/deployments/spam/delete-all', params),
  releaseSpam: (item) => api.post('/deployments/spam/release', item),
  // A one-time code a new site joins with: php artisan fleet:join.
  joinCode: () => api.post('/deployments/join-code'),
  // Updates: a site's (run by its own cron), or this panel's.
  upgrade: (id) => api.post(`/deployments/${id}/upgrade`),
  selfUpdate: () => api.post('/deployments/self-update'),
  // Every site that is behind the latest release, then the panel itself.
  upgradeAll: () => api.post('/deployments/upgrade'),
  enter: (id) => api.post(`/deployments/${id}/enter`),
  // The people who sign in to one site, in the shape PeopleManager uses.
  people: (id) => ({
    list: () => api.get(`/deployments/${id}/users`),
    create: (data) => api.post(`/deployments/${id}/users`, data),
    update: (person, data) => api.put(`/deployments/${id}/users/${person}`, data),
    remove: (person) => api.delete(`/deployments/${id}/users/${person}`),
  }),
};

// The people who sign in, and their roles (admins only).
export const userAPI = {
  list: () => api.get('/users'),
  create: (data) => api.post('/users', data),
  update: (id, data) => api.put(`/users/${id}`, data),
  remove: (id) => api.delete(`/users/${id}`),
};

// Page endpoints
export const pageAPI = {
  list: (params = {}) => api.get('/pages', { params }),
  get: (pageId) => api.get(`/pages/${pageId}`),
  create: (data) => api.post('/pages', data),
  update: (pageId, data) => api.put(`/pages/${pageId}`, data),
  delete: (pageId) => api.delete(`/pages/${pageId}`),
  revisions: (pageId) => api.get(`/pages/${pageId}/revisions`),
  preview: (pageId) => api.get(`/pages/${pageId}/preview`, { responseType: 'text' }),
  // The hour-long address that shows the saved page on a site built elsewhere.
  previewLink: (pageId, site) => api.post(`/pages/${pageId}/preview-link`, { site }),
};

// The section types a page may hold, with their fields, for its template:
// the built-in ones and those its theme declares.
export const sectionTypeAPI = {
  list: (template) => api.get('/section-types', { params: template ? { template } : {} }),
};

export const jobAPI = {
  list: (params = {}) => api.get('/jobs', { params }),
  get: (id) => api.get(`/jobs/${id}`),
  create: (data) => api.post('/jobs', data),
  update: (id, data) => api.put(`/jobs/${id}`, data),
  delete: (id) => api.delete(`/jobs/${id}`),
};

export const postAPI = {
  list: (params = {}) => api.get('/posts', { params }),
  get: (id) => api.get(`/posts/${id}`),
  create: (data) => api.post('/posts', data),
  update: (id, data) => api.put(`/posts/${id}`, data),
  delete: (id) => api.delete(`/posts/${id}`),
  revisions: (id) => api.get(`/posts/${id}/revisions`),
  // The post as the site would show it, from what is in the editor now.
  preview: (data) => api.post('/posts/preview', data, { responseType: 'text', headers: { Accept: 'text/html' } }),
};

export const postTagAPI = {
  list: () => api.get('/post-tags'),
  rename: (slug, name) => api.put(`/post-tags/${slug}`, { name }),
  delete: (slug) => api.delete(`/post-tags/${slug}`),
};

export const postAuthorAPI = {
  list: () => api.get('/post-authors'),
  create: (name) => api.post('/post-authors', { name }),
  rename: (id, name) => api.put(`/post-authors/${id}`, { name }),
  delete: (id) => api.delete(`/post-authors/${id}`),
};

export const jobApplicationAPI = {
  list: (params = {}) => api.get('/job-applications', { params }),
  downloadCV: (id) => api.get(`/job-applications/${id}/cv`, { responseType: 'blob' }),
  release: (id) => api.post(`/job-applications/${id}/release`),
  remove: (id) => api.delete(`/job-applications/${id}`),
  removeHeld: () => api.delete('/job-applications/held'),
  removeMany: (ids) => api.post('/job-applications/delete', { ids }),
};

export const enquiryAPI = {
  list: (params = {}) => api.get('/enquiries', { params }),
  // The kinds of message this site's forms send, as its theme declares them.
  kinds: () => api.get('/enquiry-kinds'),
  release: (id) => api.post(`/enquiries/${id}/release`),
  remove: (id) => api.delete(`/enquiries/${id}`),
  removeHeld: () => api.delete('/enquiries/held'),
  removeMany: (ids) => api.post('/enquiries/delete', { ids }),
};

// Media endpoints
// The waitlist: addresses the site's waitlist form has taken.
// How many enquiries, applications and sign-ups arrived since each screen was
// last opened, and marking one of those screens as seen.
export const inboxAPI = {
  counts: () => api.get('/inbox/counts'),
  // For the waitlist: the screen was opened. For enquiries and applications:
  // everything so far is read.
  seen: (box) => api.post(`/inbox/${box}/seen`),
  read: (box, id) => api.post(`/inbox/${box}/${id}/read`),
  unread: (box, id) => api.delete(`/inbox/${box}/${id}/read`),
};

export const waitlistAPI = {
  list: (params = {}) => api.get('/waitlist', { params }),
  // Everyone on the list, as a CSV file.
  exportCsv: () => api.get('/waitlist/export', { responseType: 'blob' }),
  release: (id) => api.post(`/waitlist/${id}/release`),
  remove: (id) => api.delete(`/waitlist/${id}`),
  removeHeld: () => api.delete('/waitlist/held'),
  removeMany: (ids) => api.post('/waitlist/delete', { ids }),
};

export const mediaAPI = {
  list: (params = {}) => api.get('/media', { params }),
  upload: (file, { modelType, modelId, collection, altText, caption } = {}) => {
    const formData = new FormData();
    formData.append('file', file);
    if (modelType) formData.append('model_type', modelType);
    if (modelId) formData.append('model_id', modelId);
    if (collection) formData.append('collection', collection);
    if (altText) formData.append('alt_text', altText);
    if (caption) formData.append('caption', caption);

    return api.post('/media', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  delete: (mediaId) => api.delete(`/media/${mediaId}`),
};

// Publishing — regenerates the static site
export const siteAPI = {
  status: () => api.get('/site/status'),
  build: () => api.post('/site/publish', {}),
};

// SEO endpoints — page-scoped, matching GET|PUT /pages/{page}/seo
export const seoAPI = {
  get: (pageId) => api.get(`/pages/${pageId}/seo`),
  update: (pageId, data) => api.put(`/pages/${pageId}/seo`, data),
};

// The mailbox form emails are sent from (admins). Its password never comes back.
export const mailSettingsAPI = {
  get: () => api.get('/mail-settings'),
  save: (data) => api.put('/mail-settings', data),
  remove: () => api.delete('/mail-settings'),
  test: () => api.post('/mail-settings/test'),
};

// The keys sites built elsewhere read content with (admins). A new key comes back once.
export const apiKeysAPI = {
  list: () => api.get('/api-keys'),
  // A new preview key, shown only in this answer; the old one stops working.
  replacePreview: () => api.post('/api-keys/preview'),
  savePreviewSites: (urls) => api.put('/api-keys/preview-sites', { urls }),
};

// The addresses Publish calls so sites built elsewhere rebuild (admins).
export const webhooksAPI = {
  list: () => api.get('/webhooks'),
  create: (data) => api.post('/webhooks', data),
  update: (id, data) => api.put(`/webhooks/${id}`, data),
  remove: (id) => api.delete(`/webhooks/${id}`),
  test: (id) => api.post(`/webhooks/${id}/test`),
};

// Settings endpoints
export const settingsAPI = {
  /**
   * The API returns rows ({key, value, group}) and values may be array-wrapped
   * for historical reasons. Screens want a flat key => string map, so normalise
   * here rather than in every component.
   */
  get: async () => {
    const res = await api.get('/settings');
    const flat = {};

    (res.data.data || []).forEach((row) => {
      const value = Array.isArray(row.value) ? row.value[0] : row.value;
      flat[row.key] = value ?? '';
    });

    return { data: { data: flat } };
  },
  update: (settings) => api.put('/settings', { settings }),
  // Settings the site's theme declares in its theme.json, in groups.
  theme: () => api.get('/theme-settings'),
  updateOne: (key, data) => api.put(`/settings/${key}`, data),
  delete: (key) => api.delete(`/settings/${key}`),
};

export default api;
