import { createSlice } from '@reduxjs/toolkit';

const uiSlice = createSlice({
  name: 'ui',
  initialState: {
    toasts: [],
    activeRequests: 0,
    sidebarOpen: false,
  },
  reducers: {
    pushToast(state, action) {
      const { id, type = 'info', message } = action.payload;
      state.toasts.push({ id, type, message });
      if (state.toasts.length > 5) {
        state.toasts.shift();
      }
    },
    dismissToast(state, action) {
      state.toasts = state.toasts.filter((t) => t.id !== action.payload);
    },
    clearToasts(state) {
      state.toasts = [];
    },
    requestStarted(state) {
      state.activeRequests += 1;
    },
    requestFinished(state) {
      state.activeRequests = Math.max(0, state.activeRequests - 1);
    },
    setSidebarOpen(state, action) {
      state.sidebarOpen = Boolean(action.payload);
    },
    toggleSidebar(state) {
      state.sidebarOpen = !state.sidebarOpen;
    },
  },
});

export const {
  pushToast,
  dismissToast,
  clearToasts,
  requestStarted,
  requestFinished,
  setSidebarOpen,
  toggleSidebar,
} = uiSlice.actions;

export const selectToasts = (state) => state.ui.toasts;
export const selectIsHttpLoading = (state) => state.ui.activeRequests > 0;
export const selectSidebarOpen = (state) => state.ui.sidebarOpen;

export default uiSlice.reducer;
