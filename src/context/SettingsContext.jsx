// Redux-backed Settings adapter preserving clean imports across all pages
export { DEFAULT_SETTINGS } from '../store/slices/settingsSlice';
export { useSettings } from '../store/hooks';

export function SettingsProvider({ children }) {
  return children;
}
