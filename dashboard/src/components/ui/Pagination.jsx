import { CaretLeft, CaretRight } from '../../lib/icons';
import { Button } from '@/components/shadcn/button';

// The strip under a long list: which page this is, and Previous and Next.
const Pagination = ({
  currentPage = 1,
  totalPages = 1,
  onPageChange,
  className = '',
}) => {
  return (
    <div
      className={`flex items-center justify-between border-t border-[var(--color-rule-2)] px-6 py-4 ${className}`}
    >
      <div className="text-sm text-[var(--color-muted)]">
        Page {currentPage} of {totalPages}
      </div>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={currentPage === 1}
          onClick={() => onPageChange(currentPage - 1)}
        >
          <CaretLeft className="h-4 w-4" weight="bold" />
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={currentPage === totalPages}
          onClick={() => onPageChange(currentPage + 1)}
        >
          Next
          <CaretRight className="h-4 w-4" weight="bold" />
        </Button>
      </div>
    </div>
  );
};

export { Pagination };
export default Pagination;
