import httpClient, { cleanParams, createCrudService, unwrap } from './httpClient';

export const categoriesApi = createCrudService('categories');
export const unitsApi = createCrudService('units');

export const productsApi = {
  ...createCrudService('products'),
  families: (productType) =>
    unwrap(httpClient.get('/products/families', { params: cleanParams({ productType }) })),
};

export const customersApi = createCrudService('customers');
export const suppliersApi = createCrudService('suppliers');
export const employeesApi = createCrudService('employees');
export const warehousesApi = createCrudService('warehouses');
