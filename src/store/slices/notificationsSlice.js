import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { notificationsApi } from '../../services';

export const fetchNotificationsThunk = createAsyncThunk(
  'notifications/fetch',
  async (_, { rejectWithValue }) => {
    try {
      const data = await notificationsApi.list();
      return {
        items: data?.notifications || [],
        unreadCount: data?.unreadCount || 0,
        pendingApprovalCount: data?.pendingApprovalCount || 0,
      };
    } catch (err) {
      return rejectWithValue(err.response?.data?.message || 'Failed to load notifications');
    }
  }
);

export const markNotificationReadThunk = createAsyncThunk(
  'notifications/markRead',
  async (id) => {
    await notificationsApi.markRead(id);
    return id;
  }
);

export const markAllNotificationsReadThunk = createAsyncThunk(
  'notifications/markAllRead',
  async () => {
    await notificationsApi.markAllRead();
    return true;
  }
);

function buildNotificationSignature(items = [], unreadCount = 0, pendingApprovalCount = 0) {
  const topIds = items
    .slice(0, 30)
    .map((n) => `${n.id}:${n.isRead ? 1 : 0}:${n.actionStatus || ''}`)
    .join('|');
  return `${unreadCount}#${pendingApprovalCount}#${items.length}#${topIds}`;
}

const notificationsSlice = createSlice({
  name: 'notifications',
  initialState: {
    items: [],
    unreadCount: 0,
    pendingApprovalCount: 0,
    signature: '',
    loading: false,
    lastFetchedAt: null,
  },
  reducers: {
    clearNotifications(state) {
      state.items = [];
      state.unreadCount = 0;
      state.pendingApprovalCount = 0;
      state.signature = '';
      state.lastFetchedAt = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchNotificationsThunk.pending, (state) => {
        if (!state.lastFetchedAt) state.loading = true;
      })
      .addCase(fetchNotificationsThunk.fulfilled, (state, action) => {
        const nextSig = buildNotificationSignature(
          action.payload.items,
          action.payload.unreadCount,
          action.payload.pendingApprovalCount
        );
        // Only update state references when notification payload actually changed
        if (nextSig !== state.signature) {
          state.items = action.payload.items;
          state.unreadCount = action.payload.unreadCount;
          state.pendingApprovalCount = action.payload.pendingApprovalCount;
          state.signature = nextSig;
        }
        state.loading = false;
        state.lastFetchedAt = Date.now();
      })
      .addCase(fetchNotificationsThunk.rejected, (state) => {
        state.loading = false;
      })
      .addCase(markNotificationReadThunk.fulfilled, (state, action) => {
        const target = state.items.find((n) => n.id === action.payload);
        if (target && !target.isRead) {
          target.isRead = true;
          state.unreadCount = Math.max(0, state.unreadCount - 1);
          state.signature = buildNotificationSignature(state.items, state.unreadCount, state.pendingApprovalCount);
        }
      })
      .addCase(markAllNotificationsReadThunk.fulfilled, (state) => {
        state.items.forEach((n) => {
          n.isRead = true;
        });
        state.unreadCount = 0;
        state.signature = buildNotificationSignature(state.items, 0, state.pendingApprovalCount);
      });
  },
});

export const { clearNotifications } = notificationsSlice.actions;
export const selectNotifications = (state) => state.notifications.items;
export const selectUnreadCount = (state) => state.notifications.unreadCount;
export const selectPendingApprovalCount = (state) => state.notifications.pendingApprovalCount;
export const selectNotificationsLoading = (state) => state.notifications.loading;

export default notificationsSlice.reducer;
