import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { categoriesApi, productsApi, unitsApi, warehousesApi } from '../../services';

export const fetchWarehousesThunk = createAsyncThunk('lookups/fetchWarehouses', async () => {
  const res = await warehousesApi.list({ page: 0, size: 100, active: true });
  return res?.content || [];
});

export const fetchMasterLookupsThunk = createAsyncThunk('lookups/fetchMasterLookups', async () => {
  const [whRes, catRes, unitRes, fgRes, rmRes] = await Promise.allSettled([
    warehousesApi.list({ page: 0, size: 100, active: true }),
    categoriesApi.list({ page: 0, size: 100, active: true }),
    unitsApi.list({ page: 0, size: 100, active: true }),
    productsApi.list({ page: 0, size: 200, productType: 'FINISHED_GOOD', active: true }),
    productsApi.list({ page: 0, size: 200, productType: 'RAW_MATERIAL', active: true }),
  ]);

  return {
    warehouses: whRes.status === 'fulfilled' ? whRes.value?.content || [] : [],
    categories: catRes.status === 'fulfilled' ? catRes.value?.content || [] : [],
    units: unitRes.status === 'fulfilled' ? unitRes.value?.content || [] : [],
    finishedGoods: fgRes.status === 'fulfilled' ? fgRes.value?.content || [] : [],
    rawMaterials: rmRes.status === 'fulfilled' ? rmRes.value?.content || [] : [],
  };
});

const lookupsSlice = createSlice({
  name: 'lookups',
  initialState: {
    warehouses: [],
    categories: [],
    units: [],
    finishedGoods: [],
    rawMaterials: [],
    loaded: false,
    loading: false,
  },
  reducers: {
    invalidateLookups(state) {
      state.loaded = false;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchWarehousesThunk.fulfilled, (state, action) => {
        state.warehouses = action.payload;
      })
      .addCase(fetchMasterLookupsThunk.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchMasterLookupsThunk.fulfilled, (state, action) => {
        state.warehouses = action.payload.warehouses;
        state.categories = action.payload.categories;
        state.units = action.payload.units;
        state.finishedGoods = action.payload.finishedGoods;
        state.rawMaterials = action.payload.rawMaterials;
        state.loaded = true;
        state.loading = false;
      })
      .addCase(fetchMasterLookupsThunk.rejected, (state) => {
        state.loading = false;
      });
  },
});

export const { invalidateLookups } = lookupsSlice.actions;
export const selectWarehouses = (state) => state.lookups.warehouses;
export const selectCategories = (state) => state.lookups.categories;
export const selectUnits = (state) => state.lookups.units;
export const selectFinishedGoods = (state) => state.lookups.finishedGoods;
export const selectRawMaterials = (state) => state.lookups.rawMaterials;

export default lookupsSlice.reducer;
