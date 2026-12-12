import { useCallback, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { toast as toastify } from 'react-toastify';
import {
  clearSession,
  fetchMeThunk,
  loginThunk,
  logoutThunk,
  selectAuthLoading,
  selectIsAuthenticated,
  selectIsSalesOnly,
  selectUser,
  selectUserRoles,
} from './slices/authSlice';
import {
  resetSettings as resetSettingsAction,
  selectSettings,
  toggleTheme as toggleThemeAction,
  updateSettings as updateSettingsAction,
} from './slices/settingsSlice';
import {
  fetchNotificationsThunk,
  markAllNotificationsReadThunk,
  markNotificationReadThunk,
  selectNotifications,
  selectNotificationsLoading,
  selectPendingApprovalCount,
  selectUnreadCount,
} from './slices/notificationsSlice';

export const useAppDispatch = () => useDispatch();
export const useAppSelector = useSelector;

export function useAuth() {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const user = useSelector(selectUser);
  const roles = useSelector(selectUserRoles);
  const loading = useSelector(selectAuthLoading);
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const isSalesOnly = useSelector(selectIsSalesOnly);

  const hasAnyRole = useCallback(
    (...allowedRoles) => {
      if (!roles || roles.length === 0) return false;
      if (allowedRoles.length === 0) return true;
      return allowedRoles.some((r) => roles.includes(r));
    },
    [roles]
  );

  const login = useCallback(
    async (username, password) => {
      const result = await dispatch(loginThunk({ username, password })).unwrap();
      return result.user;
    },
    [dispatch]
  );

  const logout = useCallback(async () => {
    await dispatch(logoutThunk());
    navigate('/login', { replace: true });
  }, [dispatch, navigate]);

  const refreshUser = useCallback(async () => {
    return dispatch(fetchMeThunk()).unwrap();
  }, [dispatch]);

  const resetSession = useCallback(() => {
    dispatch(clearSession());
  }, [dispatch]);

  return {
    user,
    roles,
    loading,
    isAuthenticated,
    isSalesOnly,
    hasAnyRole,
    login,
    logout,
    refreshUser,
    clearSession: resetSession,
  };
}

export function useSettings() {
  const dispatch = useDispatch();
  const settings = useSelector(selectSettings);

  const updateSettings = useCallback((patch) => dispatch(updateSettingsAction(patch)), [dispatch]);
  const toggleTheme = useCallback(() => dispatch(toggleThemeAction()), [dispatch]);
  const resetSettings = useCallback(() => dispatch(resetSettingsAction()), [dispatch]);

  return { settings, updateSettings, toggleTheme, resetSettings };
}

export function useToast() {
  const showToastAlerts = useSelector((s) => s.settings.showToastAlerts);

  const notify = useCallback(
    (type, message, options) => {
      if (!message) return;
      if (showToastAlerts === false && type !== 'error') return;
      if (type === 'success') {
        toastify.success(message, options);
      } else if (type === 'error') {
        toastify.error(message, options);
      } else if (type === 'warning' || type === 'warn') {
        toastify.warn(message, options);
      } else {
        toastify.info(message, options);
      }
    },
    [showToastAlerts]
  );

  return useMemo(
    () => ({
      success: (msg, opts) => notify('success', msg, opts),
      error: (msg, opts) => notify('error', msg, opts),
      info: (msg, opts) => notify('info', msg, opts),
      warning: (msg, opts) => notify('warning', msg, opts),
      warn: (msg, opts) => notify('warning', msg, opts),
      dismiss: (id) => toastify.dismiss(id),
    }),
    [notify]
  );
}

export function useNotifications() {
  const dispatch = useDispatch();
  const items = useSelector(selectNotifications);
  const unreadCount = useSelector(selectUnreadCount);
  const pendingApprovalCount = useSelector(selectPendingApprovalCount);
  const loading = useSelector(selectNotificationsLoading);

  const fetchNotifications = useCallback(() => dispatch(fetchNotificationsThunk()), [dispatch]);
  const markRead = useCallback((id) => dispatch(markNotificationReadThunk(id)), [dispatch]);
  const markAllRead = useCallback(() => dispatch(markAllNotificationsReadThunk()), [dispatch]);

  return { items, unreadCount, pendingApprovalCount, loading, fetchNotifications, markRead, markAllRead };
}
