import { useState, useEffect } from 'react';
import { Plus, PencilSimple, Trash, FileText } from '../../lib/icons';
import { Link, useNavigate } from 'react-router-dom';
import { openOnRowClick } from '../../lib/rowOpen';
import { toast } from '@/components/shadcn/toast';
import { DoneNote } from '../../components/ui/Done';
import { useDone } from '../../lib/useDone';
import { Button } from '@/components/shadcn/button';
import { Spinner } from '@/components/shadcn/spinner';
import Input from '../../components/ui/Input';
import { Badge } from '@/components/shadcn/badge';
import { ListSkeleton } from '../../components/ui/Skeleton';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/shadcn/alert-dialog';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/shadcn/card';
import { Table, TableHeader, TableBody, TableRow, TableCell, TableHead } from '@/components/shadcn/table';
import { Pagination } from '../../components/ui/Pagination';
import { pageAPI } from '../../lib/api';
import PageThumb from '../../components/PageThumb';
import ViewSwitch from '../../components/ui/ViewSwitch';
import { useSavedView } from '../../lib/useSavedView';
import { showDate } from '../../lib/dates';

const Pages = () => {
  const navigate = useNavigate();
  const [pages, setPages] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [deleteModal, setDeleteModal] = useState({ isOpen: false, pageId: null, pageTitle: '' });
  const [isDeleting, setIsDeleting] = useState(false);
  const [done, flash] = useDone();
  const [view, chooseView] = useSavedView('tux_pages_view');

  const pathOf = (page) => (page.is_homepage ? '/' : page.path || `/${page.slug}`);
  const statusOf = (page) => <Badge variant={getStatusBadge(page.status)}>{page.status || 'draft'}</Badge>;

  // 12 fills whole rows at every width: the gallery is 1 to 4 across.
  const itemsPerPage = 12;

  useEffect(() => {
      fetchPages();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, searchTerm]);

  const fetchPages = async () => {
    try {
      setIsLoading(true);
      const response = await pageAPI.list({
        page: currentPage,
        per_page: itemsPerPage,
        search: searchTerm,
      });

      const data = response.data.data || [];
      setPages(data);

      const total = response.data.meta?.total || data.length;
      setTotalPages(Math.ceil(total / itemsPerPage));
    } catch (error) {
      console.error('Error fetching pages:', error);
      if (error.response?.status !== 400) {
        toast.add({ type: 'error', title: 'Failed to load pages' });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteClick = (page) => {
    setDeleteModal({
      isOpen: true,
      pageId: page.id,
      pageTitle: page.title,
    });
  };

  const handleConfirmDelete = async () => {
    try {
      setIsDeleting(true);
      await pageAPI.delete(deleteModal.pageId);
      flash('Page deleted');
      setDeleteModal({ isOpen: false, pageId: null, pageTitle: '' });
      setCurrentPage(1);
      fetchPages();
    } catch (error) {
      console.error('Error deleting page:', error);
      toast.add({ type: 'error', title: 'Failed to delete page' });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCloseDeleteModal = () => {
    setDeleteModal({ isOpen: false, pageId: null, pageTitle: '' });
  };

  const getStatusBadge = (status) => {
    const statusMap = {
      published: 'published',
      draft: 'draft',
      archived: 'archived',
    };
    return statusMap[status] || 'default';
  };

  // A date alone hides same-day edits, which makes it look like a save didn't
  // land. Show recency for anything from the last day.
  const formatDate = (dateString) => {
    if (!dateString) return '—';

    const date = new Date(dateString);
    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);

    if (seconds < 60) return 'just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)} hr ago`;

    return showDate(date);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-heading">Pages</h1>
          <p className="page-deck">Find, edit, and check the publishing state of every page.</p>
        </div>
        <div className="flex items-center gap-3">
          <DoneNote>{done}</DoneNote>
          <Button nativeButton={false} render={<Link to="/dashboard/pages/create" />}>
              <Plus className="h-4 w-4" weight="bold" />
              New page
          </Button>
        </div>
      </div>

      {/* Search, and how to look at the results */}
      <div className="flex items-center gap-3">
        <Input
          type="text"
          aria-label="Search pages"
          placeholder="Search by title or path"
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value);
            setCurrentPage(1);
          }}
          containerClassName="w-full"
        />
        <ViewSwitch view={view} onChange={chooseView} id="pages-view" />
      </div>

      {/* Loading State */}
      {isLoading && (
        <ListSkeleton rows={7} />
      )}

      {/* Empty State */}
      {!isLoading && pages.length === 0 && (
        <Card>
          <CardContent className="pt-12">
            <div className="text-center">
              <div className="text-[var(--color-muted)] mb-4">
                <FileText className="mx-auto h-9 w-9" />
              </div>
              <h3 className="text-lg font-medium text-[var(--color-ink)]">
                {searchTerm ? 'No pages found' : 'No pages yet'}
              </h3>
              <p className="text-[var(--color-muted)] mt-2">
                {searchTerm ? 'Try adjusting your search' : 'Create your first page to get started'}
              </p>
              {!searchTerm && (
                <Button className="mt-4" nativeButton={false} render={<Link to="/dashboard/pages/create" />}>Create page</Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Gallery: each page as a small picture of itself */}
      {!isLoading && pages.length > 0 && view === 'gallery' && (
        <>
          <ul className="grid gap-5 [grid-template-columns:repeat(auto-fill,minmax(max(17rem,calc((100%-3.75rem)/4)),1fr))]">
            {pages.map((page) => (
              <li key={page.id} className="work-surface group overflow-hidden">
                <Link to={`/dashboard/pages/${page.id}/edit`} aria-label={`Edit ${page.title}`} className="block">
                  <PageThumb page={page} />
                </Link>
                <div className="flex items-start justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <Link to={`/dashboard/pages/${page.id}/edit`} className="block truncate font-medium text-[var(--color-ink)] hover:underline">
                      {page.title}
                    </Link>
                    <div className="font-data mt-0.5 truncate text-xs text-[var(--color-muted)]">{pathOf(page)}</div>
                    <div className="mt-2.5 flex items-center gap-2.5">
                      {statusOf(page)}
                      <span className="text-xs text-[var(--color-muted)]">{formatDate(page.updated_at)}</span>
                    </div>
                  </div>
                  <Button
                    variant="destructive-ghost"
                    size="icon"
                    aria-label={`Delete ${page.title}`}
                    title="Delete"
                    onClick={() => handleDeleteClick(page)}
                  >
                    <Trash className="h-4 w-4" weight="bold" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          {totalPages > 1 && (
            <Card>
              <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={setCurrentPage} />
            </Card>
          )}
        </>
      )}

      {/* Pages Table */}
      {!isLoading && pages.length > 0 && view === 'list' && (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead className="hidden md:table-cell">Path</TableHead>
                <TableHead className="hidden lg:table-cell">Template</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden lg:table-cell">Author</TableHead>
                <TableHead className="hidden md:table-cell">Updated</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pages.map((page) => (
                <TableRow key={page.id} {...openOnRowClick(() => navigate(`/dashboard/pages/${page.id}/edit`))}>
                  <TableCell className="w-full max-w-0 font-medium md:w-auto md:max-w-none">
                    <Link
                      to={`/dashboard/pages/${page.id}/edit`}
                      className="block truncate text-[var(--color-ink)] hover:underline pointer-coarse:-my-3 pointer-coarse:py-3"
                    >
                      {page.title}
                    </Link>
                    {/* On a phone the path sits under the title and the cell
                        cuts long text, so the row fits the screen with its
                        status and delete button in view. The title opens the
                        page, so the pencil is left out there. */}
                    <div className="font-data mt-0.5 truncate font-normal text-[var(--color-muted)] md:hidden">{pathOf(page)}</div>
                  </TableCell>
                  <TableCell className="font-data hidden text-[var(--color-muted)] md:table-cell">{pathOf(page)}</TableCell>
                  <TableCell className="hidden text-[var(--color-muted)] capitalize lg:table-cell">{page.template || 'default'}</TableCell>
                  <TableCell>{statusOf(page)}</TableCell>
                  <TableCell className="hidden text-[var(--color-muted)] lg:table-cell">{page.author?.name || '—'}</TableCell>
                  <TableCell className="hidden text-[var(--color-muted)] md:table-cell">{formatDate(page.updated_at)}</TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        className="hidden md:inline-flex"
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit ${page.title}`}
                        title="Edit"
                        nativeButton={false}
                        render={<Link to={`/dashboard/pages/${page.id}/edit`} />}
                      >
                        <PencilSimple className="h-4 w-4" weight="bold" />
                      </Button>
                      <Button
                        variant="destructive-ghost"
                        size="icon"
                        aria-label={`Delete ${page.title}`}
                        title="Delete"
                        onClick={() => handleDeleteClick(page)}
                      >
                        <Trash className="h-4 w-4" weight="bold" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {totalPages > 1 && (
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
            />
          )}
        </Card>
      )}

      {/* Delete Confirmation Modal */}
      <AlertDialog open={deleteModal.isOpen} onOpenChange={(open) => { if (!open) handleCloseDeleteModal(); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Page</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{deleteModal.pageTitle}</strong>? This action cannot be undone.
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

export default Pages;
