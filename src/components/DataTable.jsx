// Re-export the unified ReusableTable component so all existing <DataTable /> imports
// share the exact same memoized, sortable, paginated, stale-while-revalidate table UI.
export { default } from './ReusableTable';
export { default as ReusableTable } from './ReusableTable';
