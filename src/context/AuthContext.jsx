// Redux-backed Auth adapter preserving clean imports across all pages
export { useAuth } from '../store/hooks';

export function AuthProvider({ children }) {
  return children;
}
