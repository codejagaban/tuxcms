import { CaretLeft, CaretRight } from '../../lib/icons';
import { Button } from '@/components/shadcn/button';

const Table = ({ className = '', children, ...props }) => {
  return (
    // One flat sheet: no tinted heading band and no fill behind the rows, only
    // a hairline between them.
    <div className="overflow-x-auto rounded-[inherit] bg-[var(--color-paper)]">
      <table
        className={`w-full text-left text-sm text-[var(--color-neutral)] ${className}`}
        {...props}
      >
        {children}
      </table>
    </div>
  );
};

const TableHeader = ({ className = '', children, ...props }) => {
  return (
    <thead
      className={`border-b border-[var(--color-rule-2)] text-[13px] text-[var(--color-muted)] [&_tr:hover]:bg-transparent ${className}`}
      {...props}
    >
      {children}
    </thead>
  );
};

const TableBody = ({ className = '', children, ...props }) => {
  return (
    <tbody className={className} {...props}>
      {children}
    </tbody>
  );
};

const TableRow = ({ className = '', children, ...props }) => {
  return (
    <tr
      className={`border-b border-[var(--color-rule-2)] transition-colors duration-150 last:border-b-0 hover:bg-[var(--color-hover)] ${className}`}
      {...props}
    >
      {children}
    </tr>
  );
};

const TableCell = ({ className = '', children, isHeader = false, ...props }) => {
  const Tag = isHeader ? 'th' : 'td';
  return (
    <Tag className={`px-5 ${isHeader ? 'h-11 font-normal' : 'h-14 py-3'} ${className}`} {...props}>
      {children}
    </Tag>
  );
};

const TableHeadCell = ({ className = '', children, ...props }) => {
  return (
    <TableCell isHeader className={className} {...props}>
      {children}
    </TableCell>
  );
};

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

export {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableCell,
  TableHeadCell,
  Pagination,
};
export default Table;
