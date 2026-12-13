import { useState, useEffect } from 'react';
import { Input } from '@/components/shadcn/input';
import { UploadSimple, Trash, Copy, File, ImageSquare, MusicNote, VideoCamera } from '../../lib/icons';
import { toast } from '@/components/shadcn/toast';
import { ActionLabel, DoneNote } from '../../components/ui/Done';
import { useDone } from '../../lib/useDone';
import { Button } from '@/components/shadcn/button';
import { Spinner } from '@/components/shadcn/spinner';
import { GridSkeleton } from '../../components/ui/Skeleton';
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/shadcn/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/shadcn/alert-dialog';
import { Card, CardContent } from '@/components/shadcn/card';
import { Pagination } from '../../components/ui/Pagination';
import { mediaAPI } from '../../lib/api';

const Media = () => {
  const [media, setMedia] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [deleteModal, setDeleteModal] = useState({ isOpen: false, mediaId: null, mediaName: '' });
  const [isDeleting, setIsDeleting] = useState(false);
  const [detailsModal, setDetailsModal] = useState({ isOpen: false, media: null });
  const itemsPerPage = 16;
  const [done, flash] = useDone();
  // The URL just copied, so its button can say so.
  const [copied, flashCopied] = useDone();

  useEffect(() => {
      fetchMedia();
    // fetchMedia is intentionally tied to the current page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage]);

  const fetchMedia = async () => {
    try {
      setIsLoading(true);
      const response = await mediaAPI.list({
        page: currentPage,
        per_page: itemsPerPage,
      });

      const data = response.data.data || [];
      setMedia(data);

      const total = response.data.meta?.total || data.length;
      setTotalPages(Math.ceil(total / itemsPerPage));
    } catch (error) {
      console.error('Error fetching media:', error);
      if (error.response?.status !== 400) {
        toast.add({ type: 'error', title: 'Failed to load media' });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const uploadFiles = async (files) => {
    if (files.length === 0) return;

    const uploaded = [];
    for (const file of files) {
      try {
        setIsUploading(true);
        await mediaAPI.upload(file);
        uploaded.push(file.name);
      } catch (error) {
        console.error('Error uploading file:', error);
        toast.add({ type: 'error', title: `Failed to upload ${file.name}` });
      }
    }

    setIsUploading(false);
    if (uploaded.length === 1) flash(`${uploaded[0]} uploaded`, 4000);
    else if (uploaded.length > 1) flash(`${uploaded.length} files uploaded`, 4000);
    setCurrentPage(1);
    fetchMedia();
  };

  const handleFileSelect = async (e) => {
    await uploadFiles(Array.from(e.target.files || []));

    e.target.value = '';
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.currentTarget.classList.add('bg-[var(--color-paper-3)]', 'border-[var(--color-ink)]');
  };

  const handleDragLeave = (e) => {
    e.currentTarget.classList.remove('bg-[var(--color-paper-3)]', 'border-[var(--color-ink)]');
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.currentTarget.classList.remove('bg-[var(--color-paper-3)]', 'border-[var(--color-ink)]');

    uploadFiles(Array.from(e.dataTransfer.files || []));
  };

  const handleDeleteClick = (mediaItem) => {
    setDeleteModal({
      isOpen: true,
      mediaId: mediaItem.id,
      mediaName: mediaItem.filename,
    });
  };

  const handleConfirmDelete = async () => {
    try {
      setIsDeleting(true);
      await mediaAPI.delete(deleteModal.mediaId);
      flash('Media deleted');
      setDeleteModal({ isOpen: false, mediaId: null, mediaName: '' });
      setCurrentPage(1);
      fetchMedia();
    } catch (error) {
      console.error('Error deleting media:', error);
      toast.add({ type: 'error', title: 'Failed to delete media' });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCloseDeleteModal = () => {
    setDeleteModal({ isOpen: false, mediaId: null, mediaName: '' });
  };

  const copyToClipboard = (url) => {
    navigator.clipboard.writeText(url);
    flashCopied(url);
  };

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const getMediaIcon = (mimeType) => {
    if (mimeType.startsWith('image/')) return <ImageSquare className="h-6 w-6 text-[var(--color-ink)]" />;
    if (mimeType.startsWith('audio/')) return <MusicNote className="h-6 w-6 text-[var(--color-ink)]" />;
    if (mimeType.startsWith('video/')) return <VideoCamera className="h-6 w-6 text-[var(--color-ink)]" />;
    return <File className="h-6 w-6 text-[var(--color-muted)]" />;
  };

  const isImageMedia = (mimeType) => mimeType.startsWith('image/');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-heading">Media</h1>
          <p className="page-deck">Upload files, inspect details, and copy a public URL.</p>
        </div>
        <DoneNote>{done}</DoneNote>
      </div>

      {/* Upload Area */}
      <Card>
        <CardContent className="pt-6">
          <label
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className="cursor-pointer block"
          >
            <div className="rounded-lg border border-dashed border-[var(--color-rule)] p-8 text-center transition-colors sm:p-12">
              <UploadSimple className="mx-auto mb-4 h-9 w-9 text-[var(--color-muted)]" />
              <h3 className="font-semibold text-[var(--color-ink)]">Drop files here</h3>
              <p className="mt-2 text-[var(--color-muted)]">or select files from your device</p>
              <p className="text-xs text-[var(--color-muted)] mt-1">PNG, JPG, GIF, PDF, and other formats</p>
            </div>
            <input
              type="file"
              multiple
              onChange={handleFileSelect}
              disabled={isUploading}
              className="hidden"
            />
          </label>
        </CardContent>
      </Card>

      {isLoading && (
        <GridSkeleton />
      )}

      {!isLoading && media.length === 0 && (
        <Card>
          <CardContent className="pt-12">
            <div className="text-center">
              <div className="text-[var(--color-muted)] mb-4">
                <ImageSquare className="mx-auto h-9 w-9" />
              </div>
              <h3 className="text-lg font-medium text-[var(--color-ink)]">No media files</h3>
              <p className="text-[var(--color-muted)] mt-2">
                Upload your first file using the area above
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {!isLoading && media.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">
            {media.map((item) => (
              <MediaCard
                key={item.id}
                media={item}
                isImageMedia={isImageMedia(item.mime_type)}
                onDelete={() => handleDeleteClick(item)}
                onViewDetails={() => setDetailsModal({ isOpen: true, media: item })}
                onCopyUrl={() => copyToClipboard(item.url)}
                copied={copied === item.url}
                getMediaIcon={getMediaIcon}
              />
            ))}
          </div>
          {totalPages > 1 && (
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
            />
          )}
        </>
      )}

      <MediaDetailsModal
        isOpen={detailsModal.isOpen}
        media={detailsModal.media}
        onClose={() => setDetailsModal({ isOpen: false, media: null })}
        onCopyUrl={() => copyToClipboard(detailsModal.media?.url)}
        copied={!!copied && copied === detailsModal.media?.url}
        onDelete={() => {
          handleDeleteClick(detailsModal.media);
          setDetailsModal({ isOpen: false, media: null });
        }}
        formatFileSize={formatFileSize}
        formatDate={formatDate}
      />

      <AlertDialog open={deleteModal.isOpen} onOpenChange={(open) => { if (!open) handleCloseDeleteModal(); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Media</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{deleteModal.mediaName}</strong>? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={handleConfirmDelete} disabled={isDeleting}>
              {isDeleting && <Spinner data-icon="inline-start" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

const MediaCard = ({ media, isImageMedia, onDelete, onViewDetails, onCopyUrl, copied, getMediaIcon }) => {
  return (
    <div className="overflow-hidden rounded-md bg-[var(--color-paper)] ring-1 ring-inset ring-[var(--color-rule-2)]">
      {isImageMedia ? (
        <div className="aspect-[4/3] overflow-hidden bg-[var(--color-paper-2)]">
          <img
            src={media.url}
            alt={media.file_name}
            className="h-full w-full cursor-pointer object-cover transition-opacity hover:opacity-80"
            onClick={onViewDetails}
          />
        </div>
      ) : (
        <div
          className="flex aspect-[4/3] cursor-pointer items-center justify-center bg-[var(--color-paper-2)] transition-colors hover:bg-[var(--color-rule-2)]"
          onClick={onViewDetails}
        >
          {getMediaIcon(media.mime_type)}
        </div>
      )}

      <div className="space-y-2.5 p-3">
        <div>
          <p className="truncate text-sm font-medium text-[var(--color-ink)]">{media.file_name}</p>
          <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">{media.mime_type}</p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={onCopyUrl}
            className="flex-1"
          >
            <ActionLabel icon={Copy} label="Copy URL" done={copied && 'Copied'} doneWords={['Copied']} />
          </Button>
          <Button
            variant="destructive-ghost"
            size="icon"
            aria-label="Delete file"
            title="Delete"
            onClick={onDelete}
          >
            <Trash className="h-4 w-4" weight="bold" />
          </Button>
        </div>
      </div>
    </div>
  );
};

const MediaDetailsModal = ({ isOpen, media, onClose, onCopyUrl, copied, onDelete, formatFileSize, formatDate }) => {
  if (!isOpen || !media) return null;

  const isImageMedia = media.mime_type.startsWith('image/');

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent className="max-w-2xl">
      <DialogHeader>
        <DialogTitle>Media Details</DialogTitle>
      </DialogHeader>

      <DialogBody className="space-y-4">
        {isImageMedia && (
          <div className="bg-[var(--color-paper-3)] rounded-lg p-4 aspect-video flex items-center justify-center">
            <img
              src={media.url}
              alt={media.file_name}
              className="max-w-full max-h-full"
            />
          </div>
        )}

        <div className="space-y-3 border-t pt-4">
          <div>
            <p className="text-xs font-medium text-[var(--color-muted)] uppercase">Filename</p>
            <p className="text-sm text-[var(--color-ink)] mt-1 break-words">{media.file_name}</p>
          </div>

          <div>
            <p className="text-xs font-medium text-[var(--color-muted)] uppercase">URL</p>
            <div className="flex items-center gap-2 mt-1">
              <Input
                type="text"
                value={media.url}
                readOnly
                className="flex-1 text-sm bg-[var(--color-paper-2)]"
              />
              <Button variant="outline" size="sm" onClick={onCopyUrl}>
                <ActionLabel icon={Copy} label="Copy" done={copied && 'Copied'} doneWords={['Copied']} />
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 p-4 bg-[var(--color-paper-2)] rounded-lg">
            <div>
              <p className="text-xs font-medium text-[var(--color-muted)] uppercase">Size</p>
              <p className="text-sm text-[var(--color-ink)] mt-1">{formatFileSize(media.size)}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-[var(--color-muted)] uppercase">Type</p>
              <p className="text-sm text-[var(--color-ink)] mt-1">{media.mime_type}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-[var(--color-muted)] uppercase">Uploaded</p>
              <p className="text-sm text-[var(--color-ink)] mt-1">{formatDate(media.created_at)}</p>
            </div>
          </div>
        </div>
      </DialogBody>

      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
        <Button variant="destructive" onClick={onDelete}>
          <Trash className="h-4 w-4" weight="bold" />
          Delete
        </Button>
      </DialogFooter>
    </DialogContent></Dialog>
  );
};

export default Media;
