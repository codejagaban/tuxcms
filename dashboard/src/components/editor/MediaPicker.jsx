import { useEffect, useMemo, useRef, useState } from 'react';
import { Input } from '@/components/shadcn/input';
import { ImageSquare, MagnifyingGlass, UploadSimple } from '../../lib/icons';
import { toast } from '@/components/shadcn/toast';
import { apiErrorMessage, mediaAPI } from '../../lib/api';
import { Button } from '@/components/shadcn/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/shadcn/dialog';
import { Spinner } from '@/components/shadcn/spinner';
import { ActionLabel } from '../ui/Done';
import MediaThumb from './MediaThumb';
import { isFilm } from '../../lib/film';
import { useDone } from '../../lib/useDone';

// The page stores an image as a full address or as a path; the library
// always gives a full address. Compare the path so both forms match.
const pathOf = (url) => {
  try {
    return new URL(url, window.location.origin).pathname;
  } catch {
    return url || '';
  }
};
const sameImage = (a, b) => Boolean(a && b) && pathOf(a) === pathOf(b);

// The words an image can be found by: its file name, its name and its alt text.
const searchText = (image) => [image.file_name, image.name, image.custom_properties?.alt_text]
  .filter(Boolean).join(' ').toLowerCase();

// The library a page at a time, newest first, so nothing past the first
// hundred is out of reach.
const MAX_PAGES = 20;
async function loadLibrary() {
  const all = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const response = await mediaAPI.list({ per_page: 100, page });
    all.push(...(response.data.data || []));
    if (page >= (response.data.meta?.last_page ?? 1)) break;
  }
  return all
    .filter((item) => item.mime_type?.startsWith('image/') || isFilm(item.url))
    .sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));
}

export default function MediaPicker({ isOpen, currentUrl = '', currentAlt = '', site = null, video = false, onClose, onSelect }) {
  // A photo kept as a path on the customer's own site (a cloud site that
  // ships some of its pictures itself) is shown from that site.
  const shown = (url) => (site && /^\/(?!storage\/)/.test(url || '') ? `${site.replace(/\/$/, '')}${url}` : url);
  const [library, setImages] = useState([]);
  // Videos are offered only where the page can play one.
  const images = useMemo(() => (video ? library : library.filter((item) => !isFilm(item.url))), [library, video]);
  const things = video ? 'images or videos' : 'images';
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploaded, flashUploaded] = useDone();
  const [selected, setSelected] = useState(null);
  const [altText, setAltText] = useState(currentAlt);
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);
  const currentRef = useRef(null);

  const loadImages = async () => {
    setLoading(true);
    try {
      setImages(await loadLibrary());
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Could not load the media library') });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setSelected(currentUrl ? { url: currentUrl, file_name: 'Current image' } : null);
    setAltText(currentAlt || '');
    setQuery('');
    loadImages();
  }, [isOpen, currentUrl, currentAlt]);

  const upload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setUploading(true);
    try {
      const response = await mediaAPI.upload(file, { altText: altText || file.name.replace(/\.[^.]+$/, '') });
      const item = response.data.data;
      setImages((existing) => [item, ...existing.filter((image) => image.id !== item.id)]);
      setSelected(item);
      if (!altText) setAltText(file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '));
      flashUploaded('Uploaded');
    } catch (error) {
      toast.add({ type: 'error', title: apiErrorMessage(error, 'Upload failed') });
    } finally {
      setUploading(false);
    }
  };

  // The image in use comes first, found in the library when it is there,
  // so it is never lost among the rest.
  const current = useMemo(() => (currentUrl
    ? images.find((image) => sameImage(image.url, currentUrl)) || { id: `current:${currentUrl}`, url: currentUrl, file_name: currentUrl.split('/').pop() || 'Current image', name: currentAlt }
    : null), [images, currentUrl, currentAlt]);
  const availableImages = useMemo(() => {
    const rest = images.filter((image) => !current || !sameImage(image.url, current.url));
    const ordered = current ? [current, ...rest] : rest;
    const words = query.trim().toLowerCase();
    return words ? ordered.filter((image) => searchText(image).includes(words)) : ordered;
  }, [images, current, query]);

  // Opened on an image in use, the grid starts there.
  useEffect(() => {
    if (isOpen && !loading) currentRef.current?.scrollIntoView({ block: 'nearest' });
  }, [isOpen, loading]);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent className="max-w-4xl">
      <DialogHeader>
        <div>
          <DialogTitle>{video ? 'Choose image or video' : 'Choose image'}</DialogTitle>
          <DialogDescription>{video ? 'Upload a new image or video (MP4 or WebM, up to 10 MB), or reuse one from the library.' : 'Upload a new image or reuse one from the library.'}</DialogDescription>
        </div>
      </DialogHeader>

      <DialogBody className="space-y-5">
        {current && (
          <div className="flex items-center gap-3">
            <MediaThumb src={shown(current.url)} className="h-14 w-20 shrink-0 rounded-md object-cover" />
            <div className="min-w-0">
              <p className="text-xs font-medium text-[var(--color-muted)]">In use now</p>
              <p className="truncate text-sm text-[var(--color-ink)]">{current.file_name}</p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1">
            <span className="mb-1 block text-xs font-medium text-[var(--color-muted)]">Alternative text</span>
            <Input
              className="text-sm"
              value={altText}
              onChange={(event) => setAltText(event.target.value)}
              placeholder={video ? 'Describe it for screen readers' : 'Describe the image for screen readers'}
            />
          </label>
          <input ref={inputRef} type="file" accept={video ? 'image/*,video/mp4,video/webm' : 'image/*'} className="hidden" onChange={upload} />
          <Button variant="outline" onClick={() => inputRef.current?.click()} disabled={uploading}>
            <ActionLabel icon={UploadSimple} label={video ? 'Upload image or video' : 'Upload image'} busy={uploading} busyLabel="Uploading…" done={uploaded} doneWords={['Uploaded']} />
          </Button>
        </div>

        <label className="relative block">
          <span className="sr-only">Search the library</span>
          <MagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted)]" />
          <Input
            type="search"
            className="pl-9 text-sm"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={video ? 'Search images and videos by name' : `Search ${images.length} ${images.length === 1 ? 'image' : 'images'} by name`}
          />
        </label>

        {loading ? (
          <div className="flex min-h-48 items-center justify-center"><Spinner className="size-6 text-[var(--color-muted)]" /></div>
        ) : query.trim() && !availableImages.length ? (
          <p className="py-10 text-center text-sm text-[var(--color-muted)]">{video ? 'Nothing' : 'No image'} matches “{query.trim()}”.</p>
        ) : availableImages.length ? (
          <div className="grid max-h-[52dvh] grid-cols-2 gap-3 overflow-y-auto p-1 sm:grid-cols-3 md:grid-cols-4">
            {availableImages.map((image) => {
              const active = sameImage(selected?.url, image.url);
              const inUse = current && sameImage(current.url, image.url);
              return (
                <button
                  key={image.id}
                  ref={inUse ? currentRef : undefined}
                  type="button"
                  onClick={() => {
                    setSelected(image);
                    if (!altText) setAltText(image.custom_properties?.alt_text || image.name || '');
                  }}
                  className={`overflow-hidden rounded-md bg-[var(--color-paper-2)] text-left ${active ? 'ring-2 ring-[var(--color-ink)]' : 'ring-1 ring-[var(--color-rule-2)] hover:ring-[var(--color-rule)]'}`}
                  aria-pressed={active}
                >
                  <MediaThumb src={shown(image.url)} className="aspect-[4/3] w-full object-cover" />
                  <span className="block truncate px-2.5 pt-2 text-xs text-[var(--color-ink)]">{image.file_name}</span>
                  <span className={`block px-2.5 pb-2 text-xs ${inUse ? 'font-medium text-[var(--color-ink-2)]' : 'text-transparent'}`} aria-hidden={!inUse}>
                    {inUse ? 'In use' : '·'}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex min-h-48 w-full flex-col items-center justify-center rounded-md border border-dashed border-[var(--color-rule)] text-[var(--color-muted)]"
          >
            <ImageSquare className="mb-3 h-8 w-8" />
            <span className="font-medium text-[var(--color-ink)]">No {things} in the library yet</span>
            <span className="mt-1 text-sm">Upload the first one</span>
          </button>
        )}
      </DialogBody>

      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button disabled={!selected?.url || uploading} onClick={() => onSelect(selected.url, altText)}>
          {isFilm(selected?.url) ? 'Use video' : 'Use image'}
        </Button>
      </DialogFooter>
    </DialogContent></Dialog>
  );
}
