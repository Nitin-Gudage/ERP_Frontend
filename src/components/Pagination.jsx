import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function Pagination({ page, totalPages, totalElements, onPageChange }) {
  if (!totalPages || totalPages <= 1) {
    return totalElements > 0 ? (
      <div className="px-5 py-3 border-t border-slate-100 bg-white text-xs text-slate-500">
        Showing <span className="font-semibold text-slate-800">{totalElements}</span> record{totalElements === 1 ? '' : 's'}
      </div>
    ) : null;
  }

  return (
    <div className="flex items-center justify-between px-5 py-3.5 border-t border-slate-100 bg-white text-xs text-slate-500">
      <span>
        Page <span className="font-semibold text-slate-800">{page + 1}</span> of{' '}
        <span className="font-semibold text-slate-800">{totalPages}</span>{' '}
        <span className="text-slate-400">({totalElements} total)</span>
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 0}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
        >
          <ChevronLeft className="w-3.5 h-3.5" /> Prev
        </button>
        <button
          type="button"
          disabled={page + 1 >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
        >
          Next <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
