import { createAsyncThunk, createSelector, createSlice } from '@reduxjs/toolkit';
import { authApi, TOKEN_KEY, USER_KEY } from '../../services';

const readStoredUser = () => {
  try {
    const saved = localStorage.getItem(USER_KEY);
    return saved ? JSON.parse(saved) : null;
  } catch {
    return null;
  }
};

export const loginThunk = createAsyncThunk(
  'auth/login',
  async ({ username, password }, { rejectWithValue }) => {
    try {
      const data = await authApi.login({ username, password });
      localStorage.setItem(TOKEN_KEY, data.accessToken);
      localStorage.setItem(USER_KEY, JSON.stringify(data.user));
      return { token: data.accessToken, user: data.user };
    } catch (err) {
      return rejectWithValue(err.response?.data?.message || err.message || 'Login failed');
    }
  }
);

export const fetchMeThunk = createAsyncThunk('auth/fetchMe', async (_, { rejectWithValue }) => {
  try {
    const profile = await authApi.me();
    localStorage.setItem(USER_KEY, JSON.stringify(profile));
    return profile;
  } catch (err) {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    return rejectWithValue(err.response?.data?.message || 'Session expired');
  }
});

export const logoutThunk = createAsyncThunk('auth/logout', async () => {
  try {
    await authApi.logout();
  } catch {
    // ignore if token already expired
  } finally {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }
});

const initialToken = localStorage.getItem(TOKEN_KEY);

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: readStoredUser(),
    token: initialToken,
    loading: Boolean(initialToken),
    error: null,
  },
  reducers: {
    clearSession(state) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      state.user = null;
      state.token = null;
      state.loading = false;
      state.error = null;
    },
    setAuthLoaded(state) {
      state.loading = false;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loginThunk.pending, (state) => {
        state.error = null;
      })
      .addCase(loginThunk.fulfilled, (state, action) => {
        state.token = action.payload.token;
        state.user = action.payload.user;
        state.loading = false;
        state.error = null;
      })
      .addCase(loginThunk.rejected, (state, action) => {
        state.error = action.payload || 'Login failed';
      })
      .addCase(fetchMeThunk.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchMeThunk.fulfilled, (state, action) => {
        state.user = action.payload;
        state.loading = false;
      })
      .addCase(fetchMeThunk.rejected, (state) => {
        state.user = null;
        state.token = null;
        state.loading = false;
      })
      .addCase(logoutThunk.fulfilled, (state) => {
        state.user = null;
        state.token = null;
        state.loading = false;
      });
  },
});

export const { clearSession, setAuthLoaded } = authSlice.actions;

export const selectAuthState = (state) => state.auth;
export const selectUser = (state) => state.auth.user;
export const selectToken = (state) => state.auth.token;
export const selectAuthLoading = (state) => state.auth.loading;
export const selectIsAuthenticated = (state) => Boolean(state.auth.user && state.auth.token);
export const selectUserRoles = createSelector([selectUser], (user) => user?.roles || []);
export const selectIsSalesOnly = createSelector([selectUserRoles], (roles) => {
  const hasSales = roles.includes('SALES');
  const hasElevated = ['ADMIN', 'MANAGER', 'PRODUCTION', 'QA', 'WAREHOUSE'].some((r) => roles.includes(r));
  return hasSales && !hasElevated;
});

export default authSlice.reducer;
