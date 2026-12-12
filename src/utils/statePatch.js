import { useEffect, useState } from 'react';

/**
 * Debounce rapidly changing input values (e.g. search boxes) so typing
 * fires a single API request instead of one per keystroke.
 */
export function useDebouncedValue(value, delayMs = 250) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}

/**
 * Surgical single-row update inside a paginated Spring PageResponse.
 * Updates ONLY the changed record in memory (0ms) without blanking or reloading the full table.
 */
export function patchPageRow(setPageData, updatedRow, keyField = 'id') {
  if (!updatedRow || updatedRow[keyField] === undefined) return false;
  let patched = false;
  setPageData((prev) => {
    if (!prev || !Array.isArray(prev.content)) return prev;
    const idx = prev.content.findIndex((r) => r[keyField] === updatedRow[keyField]);
    if (idx === -1) return prev;
    patched = true;
    const nextContent = prev.content.slice();
    nextContent[idx] = { ...nextContent[idx], ...updatedRow };
    return { ...prev, content: nextContent };
  });
  return patched;
}

/**
 * Surgical single-row removal inside a paginated Spring PageResponse.
 */
export function removePageRow(setPageData, id, keyField = 'id') {
  if (id === undefined || id === null) return;
  setPageData((prev) => {
    if (!prev || !Array.isArray(prev.content)) return prev;
    const nextContent = prev.content.filter((r) => r[keyField] !== id);
    if (nextContent.length === prev.content.length) return prev;
    return {
      ...prev,
      content: nextContent,
      totalElements: Math.max(0, (prev.totalElements ?? nextContent.length) - 1),
    };
  });
}

/**
 * Surgical single-row update inside a plain array list state.
 */
export function patchArrayRow(setList, updatedRow, keyField = 'id') {
  if (!updatedRow || updatedRow[keyField] === undefined) return;
  setList((prev) => {
    if (!Array.isArray(prev)) return prev;
    const idx = prev.findIndex((r) => r[keyField] === updatedRow[keyField]);
    if (idx === -1) return prev;
    const copy = prev.slice();
    copy[idx] = { ...copy[idx], ...updatedRow };
    return copy;
  });
}
