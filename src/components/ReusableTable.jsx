import React, { memo, useMemo, useState } from 'react';
import { HelpCircle, Loader2, Search } from 'lucide-react';
import Pagination from './Pagination';

const SIZE_PRESETS = {
  md: {
    table: 'text-[13.5px]',
    th: 'px-5 py-3.5 text-[13px]',
    td: 'px-5 py-4',
  },
  sm: {
    table: 'text-sm',
    th: 'px-3.5 py-2.5 text-xs',
    td: 'px-3.5 py-2.5',
  },
  xs: {
    table: 'text-xs',
    th: 'px-2.5 py-2 text-[11px]',
    td: 'px-2.5 py-2',
  },
};

function alignClass(align) {
  if (align === 'right') return 'text-right';
  if (align === 'center') return 'text-center';
  return 'text-left';
}

function getRowKey(row, idx, rowKey) {
  if (typeof rowKey === 'function') return rowKey(row, idx);
  return row?.[rowKey] ?? idx;
}

/** Crisp stacked dual-triangle sort indicator matching clean SaaS table design */
function SortTriangles({ active, dir }) {
  const upColor = active && dir === 'asc' ? 'text-slate-800 dark:text-indigo-300' : 'text-slate-300';
  const downColor = active && dir === 'desc' ? 'text-slate-800 dark:text-indigo-300' : 'text-slate-300';
  return (
    <span className="inline-flex flex-col items-center justify-center ml-1.5 gap-[2px] shrink-0" aria-hidden="true">
      <svg viewBox="0 0 8 5" className={`w-2 h-[5px] fill-current transition-colors ${upColor}`}>
        <path d="M4 0L7.5 4.5H0.5L4 0Z" />
      </svg>
      <svg viewBox="0 0 8 5" className={`w-2 h-[5px] fill-current transition-colors ${downColor}`}>
        <path d="M4 5L0.5 0.5H7.5L4 5Z" />
      </svg>
    </span>
  );
}

/**
 * Reusable Table Component for the entire ERP UI.
 *
 * Clean, airy SaaS table aesthetic:
 * - Pure surface card with crisp hairline border and subtle horizontal row dividers
 * - Clean white header with title-case medium labels & built-in dual-triangle sort controls
 * - Generous row breathing room, stale-while-revalidate refresh indicator, and seamless pagination
 */
function ReusableTable({
  columns = [],
  data = [],
  loading = false,
  emptyText = 'No records found.',
  pageData,
  onPageChange,
  clientPageSize = 0,
  rowKey = 'id',
  size = 'md',
  title,
  subtitle,
  toolbar,
  searchable = false,
  searchPlaceholder = 'Filter rows...',
  sortable,
  striped = false,
  hoverable = true,
  stickyHeader = false,
  maxHeight = '',
  rowClassName,
  onRowClick,
  footer,
  className = '',
}) {
  const [localSearch, setLocalSearch] = useState('');
  const [sortState, setSortState] = useState({ key: null, dir: null });
  const [clientPage, setClientPage] = useState(0);

  const preset = SIZE_PRESETS[size] || SIZE_PRESETS.md;
  // Enable clean column sorting by default on primary ('md') tables unless explicitly disabled
  const effectiveSortable = sortable !== undefined ? sortable : size === 'md';

  const filteredData = useMemo(() => {
    const q = localSearch.trim().toLowerCase();
    if (!searchable || !q) return data;
    return data.filter((row) =>
      columns.some((col) => {
        const raw = col.sortValue ? col.sortValue(row) : row?.[col.key];
        return raw !== undefined && raw !== null && String(raw).toLowerCase().includes(q);
      })
    );
  }, [data, columns, searchable, localSearch]);

  const sortedData = useMemo(() => {
    if (!sortState.key || !sortState.dir) return filteredData;
    const col = columns.find((c) => c.key === sortState.key);
    if (!col) return filteredData;

    const getVal = (row) => (col.sortValue ? col.sortValue(row) : row?.[col.key]);
    const dirMul = sortState.dir === 'asc' ? 1 : -1;

    return [...filteredData].sort((a, b) => {
      const va = getVal(a);
      const vb = getVal(b);
      if (va == null && vb == null) return 0;
      if (va == null) return 1;
      if (vb == null) return -1;
      const na = Number(va);
      const nb = Number(vb);
      if (!Number.isNaN(na) && !Number.isNaN(nb) && va !== '' && vb !== '') {
        return (na - nb) * dirMul;
      }
      return String(va).localeCompare(String(vb), undefined, { numeric: true, sensitivity: 'base' }) * dirMul;
    });
  }, [filteredData, columns, sortState]);

  const effectiveClientPagination = clientPageSize > 0 && !pageData;
  const totalClientPages = effectiveClientPagination
    ? Math.max(1, Math.ceil(sortedData.length / clientPageSize))
    : 1;
  const safeClientPage = Math.min(clientPage, totalClientPages - 1);

  const visibleRows = useMemo(() => {
    if (!effectiveClientPagination) return sortedData;
    const start = safeClientPage * clientPageSize;
    return sortedData.slice(start, start + clientPageSize);
  }, [sortedData, effectiveClientPagination, safeClientPage, clientPageSize]);

  const handleSortToggle = (col) => {
    if (!(effectiveSortable || col.sortable) || col.sortable === false) return;
    setSortState((prev) => {
      if (prev.key !== col.key) return { key: col.key, dir: 'asc' };
      if (prev.dir === 'asc') return { key: col.key, dir: 'desc' };
      return { key: null, dir: null };
    });
  };

  const showInitialSpinner = loading && data.length === 0;
  const showSubtleRefresh = loading && data.length > 0;
  const hasTopBar = Boolean(title || subtitle || toolbar || searchable);

  return (
    <div className={`relative rounded-xl border border-slate-200/90 bg-white overflow-hidden ${className}`}>
      {showSubtleRefresh && (
        <div className="absolute top-0 left-0 right-0 h-0.5 bg-indigo-100 overflow-hidden z-20">
          <div className="h-full w-1/3 bg-[#673de6] animate-pulse" />
        </div>
      )}

      {hasTopBar && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-slate-200/80 bg-white">
          <div>
            {title && <h4 className="text-sm font-semibold text-slate-800">{title}</h4>}
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {searchable && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={localSearch}
                  onChange={(e) => {
                    setLocalSearch(e.target.value);
                    setClientPage(0);
                  }}
                  placeholder={searchPlaceholder}
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                />
              </div>
            )}
            {toolbar}
          </div>
        </div>
      )}

      <div className={`overflow-x-auto ${maxHeight ? `${maxHeight} overflow-y-auto` : ''}`}>
        <table className={`min-w-full border-collapse ${preset.table}`}>
          <thead className={`bg-white border-b border-slate-200/90 ${stickyHeader ? 'sticky top-0 z-10' : ''}`}>
            <tr>
              {columns.map((col) => {
                const isActionCol = col.key === 'actions' || col.key === '_actions';
                const isSortable = (effectiveSortable || col.sortable) && col.sortable !== false && !isActionCol;
                const isActiveSort = sortState.key === col.key;
                return (
                  <th
                    key={col.key}
                    onClick={isSortable ? () => handleSortToggle(col) : undefined}
                    className={`${preset.th} font-medium text-slate-500 whitespace-nowrap ${alignClass(col.align)} ${
                      col.width || ''
                    } ${isSortable ? 'cursor-pointer select-none hover:text-slate-900 transition-colors' : ''} ${col.headerClassName || ''}`}
                  >
                    <span
                      className={`inline-flex items-center ${
                        col.align === 'right' ? 'justify-end' : col.align === 'center' ? 'justify-center' : ''
                      }`}
                    >
                      <span>{col.header}</span>
                      {col.tooltip && (
                        <span title={col.tooltip} className="ml-1.5 text-slate-400 hover:text-slate-600 inline-flex">
                          <HelpCircle className="w-3.5 h-3.5" />
                        </span>
                      )}
                      {isSortable && <SortTriangles active={isActiveSort} dir={sortState.dir} />}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody
            className={`divide-y divide-slate-100 bg-white transition-opacity duration-150 ${
              showSubtleRefresh ? 'opacity-65' : 'opacity-100'
            }`}
          >
            {showInitialSpinner ? (
              <tr>
                <td colSpan={columns.length} className="px-5 py-12 text-center text-slate-500">
                  <div className="inline-flex items-center gap-2.5 text-sm">
                    <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                    <span>Loading data...</span>
                  </div>
                </td>
              </tr>
            ) : visibleRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-5 py-10 text-center text-sm text-slate-400">
                  {emptyText}
                </td>
              </tr>
            ) : (
              visibleRows.map((row, idx) => {
                const customRowCls = typeof rowClassName === 'function' ? rowClassName(row, idx) : rowClassName || '';
                const zebraCls = striped && idx % 2 === 1 ? 'bg-slate-50/40' : '';
                const interactiveCls = onRowClick ? 'cursor-pointer' : '';
                return (
                  <tr
                    key={getRowKey(row, idx, rowKey)}
                    onClick={onRowClick ? () => onRowClick(row, idx) : undefined}
                    className={`${hoverable ? 'hover:bg-slate-50/80' : ''} transition-colors ${zebraCls} ${interactiveCls} ${customRowCls}`}
                  >
                    {columns.map((col) => {
                      const customCellCls =
                        typeof col.cellClassName === 'function' ? col.cellClassName(row, idx) : col.cellClassName || '';
                      return (
                        <td
                          key={col.key}
                          className={`${preset.td} text-slate-800 ${col.wrap ? '' : 'whitespace-nowrap'} ${alignClass(col.align)} ${customCellCls}`}
                        >
                          {col.render ? col.render(row, idx) : row?.[col.key] ?? '—'}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>

          {footer && <tfoot className="bg-slate-50/50 border-t border-slate-200/80">{footer}</tfoot>}
        </table>
      </div>

      {pageData && onPageChange && (
        <Pagination
          page={pageData.page}
          totalPages={pageData.totalPages}
          totalElements={pageData.totalElements}
          onPageChange={onPageChange}
        />
      )}

      {effectiveClientPagination && sortedData.length > clientPageSize && (
        <Pagination
          page={safeClientPage}
          totalPages={totalClientPages}
          totalElements={sortedData.length}
          onPageChange={setClientPage}
        />
      )}
    </div>
  );
}

export default memo(ReusableTable);
