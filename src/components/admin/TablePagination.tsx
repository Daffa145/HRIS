"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

export type PageSizeOption = 5 | 10 | 15;

interface TablePaginationProps {
  totalItems: number;
  pageSize: PageSizeOption;
  currentPage: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: PageSizeOption) => void;
}

export function paginateItems<T>(
  items: readonly T[],
  currentPage: number,
  pageSize: PageSizeOption,
): { pageItems: T[]; safePage: number; totalPages: number } {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    pageItems: items.slice(start, start + pageSize),
    safePage,
    totalPages,
  };
}

export function TablePagination({
  totalItems,
  pageSize,
  currentPage,
  onPageChange,
  onPageSizeChange,
}: TablePaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(safePage * pageSize, totalItems);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 bg-slate-50/60 px-5 py-3 text-xs">
      <div className="flex items-center gap-2.5">
        <label className="text-[11px] font-medium text-slate-500">Tampilkan:</label>
        <select
          value={pageSize}
          onChange={(e) => {
            onPageSizeChange(Number(e.target.value) as PageSizeOption);
            onPageChange(1);
          }}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 shadow-2xs focus:border-slate-400 focus:outline-none cursor-pointer tabular-nums"
          aria-label="Jumlah baris per halaman"
        >
          <option value={5}>5</option>
          <option value={10}>10</option>
          <option value={15}>15</option>
        </select>
        <span className="text-[11px] text-slate-500 tabular-nums">
          {totalItems === 0 ? "0 data" : `${startIdx}–${endIdx} dari ${totalItems}`}
        </span>
      </div>

      <div className="inline-flex items-center gap-1.5">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          aria-label="Halaman sebelumnya"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        <span
          className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg bg-slate-900 px-2.5 text-xs font-bold text-white tabular-nums"
          aria-current="page"
        >
          {safePage}
        </span>
        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          aria-label="Halaman berikutnya"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
