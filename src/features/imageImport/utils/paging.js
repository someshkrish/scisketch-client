/**
 * paging.js -- pure helpers for the paginated import lists and the Pagination control.
 * Pages are 0-based everywhere (same as the server's `page` parameter); only the labels are 1-based.
 * Keep this file free of `@/` alias imports so `node --test` can load it directly.
 */

/**
 * The page buttons to show: first and last always, a window around the current page, and `null`
 * where pages are skipped (rendered as "..."). Returns 0-based page indexes.
 *   pageWindow(0, 3)   -> [0, 1, 2]
 *   pageWindow(5, 20)  -> [0, null, 4, 5, 6, null, 19]
 */
export function pageWindow(page, totalPages, siblings = 1) {
  if (totalPages <= 0) return [];
  const current = Math.min(Math.max(page, 0), totalPages - 1);
  const wanted = new Set([0, totalPages - 1]);
  for (let p = current - siblings; p <= current + siblings; p++) {
    if (p >= 0 && p < totalPages) wanted.add(p);
  }
  const sorted = [...wanted].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0) {
      const gap = sorted[i] - sorted[i - 1];
      if (gap === 2) out.push(sorted[i - 1] + 1);   // a single skipped page is shown, not hidden behind "..."
      else if (gap > 2) out.push(null);
    }
    out.push(sorted[i]);
  }
  return out;
}

/** 1-based "from-to of total" for the page; {from: 0, to: 0} when the list is empty. */
export function rangeLabel(page, size, total) {
  if (!total || total <= 0) return { from: 0, to: 0, total: 0 };
  const from = page * size + 1;
  return { from: Math.min(from, total), to: Math.min((page + 1) * size, total), total };
}

/** Clamp a page index into [0, totalPages-1] (e.g. after the last item on the last page is removed). */
export function clampPage(page, totalPages) {
  if (!(totalPages > 0)) return 0;
  return Math.min(Math.max(page, 0), totalPages - 1);
}
