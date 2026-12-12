import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { TOKEN_KEY } from '../services';
import { useAppDispatch } from '../store/hooks';
import { clearSession, fetchMeThunk, setAuthLoaded } from '../store/slices/authSlice';

export default function AuthBootstrap({ children }) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  useEffect(() => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      dispatch(setAuthLoaded());
      return;
    }
    dispatch(fetchMeThunk());
  }, [dispatch]);

  useEffect(() => {
    const handleUnauthorized = () => {
      dispatch(clearSession());
      navigate('/login', { replace: true });
    };
    window.addEventListener('erp:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('erp:unauthorized', handleUnauthorized);
  }, [dispatch, navigate]);

  return children;
}
