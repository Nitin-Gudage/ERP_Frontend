// React-Toastify backed toast adapter preserving clean imports across all pages
export { useToast } from '../store/hooks';
export { toast } from 'react-toastify';

export function ToastProvider({ children }) {
  return children;
}
