import { configureStore, createListenerMiddleware, isAnyOf } from '@reduxjs/toolkit';
import authReducer, { clearSession, logoutThunk } from './slices/authSlice';
import settingsReducer, {
  applySettingsToDom,
  resetSettings,
  SETTINGS_KEY,
  toggleTheme,
  updateSettings,
} from './slices/settingsSlice';
import uiReducer from './slices/uiSlice';
import notificationsReducer, { clearNotifications } from './slices/notificationsSlice';
import lookupsReducer, { invalidateLookups } from './slices/lookupsSlice';
import { ENV } from '../config/env';

const appListenerMiddleware = createListenerMiddleware();

// Persist settings and sync DOM theme/density/font-scale automatically
appListenerMiddleware.startListening({
  matcher: isAnyOf(updateSettings, toggleTheme, resetSettings),
  effect: (_, listenerApi) => {
    const nextSettings = listenerApi.getState().settings;
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(nextSettings));
    } catch {
      // ignore storage quota errors
    }
    applySettingsToDom(nextSettings);
  },
});

// Clear cached user notifications & lookups when session terminates
appListenerMiddleware.startListening({
  matcher: isAnyOf(clearSession, logoutThunk.fulfilled),
  effect: (_, listenerApi) => {
    listenerApi.dispatch(clearNotifications());
    listenerApi.dispatch(invalidateLookups());
  },
});

export const store = configureStore({
  reducer: {
    auth: authReducer,
    settings: settingsReducer,
    ui: uiReducer,
    notifications: notificationsReducer,
    lookups: lookupsReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: true,
    }).prepend(appListenerMiddleware.middleware),
  devTools: ENV.IS_DEV,
});

export default store;
