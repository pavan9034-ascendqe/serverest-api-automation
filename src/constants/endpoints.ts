export const ENDPOINTS = {
  LOGIN: '/login',
  USERS: '/usuarios',
  USER_BY_ID: (id: string) => `/usuarios/${id}`,
  PRODUCTS: '/produtos',
  PRODUCT_BY_ID: (id: string) => `/produtos/${id}`,
  CARTS: '/carrinhos',
  CART_BY_ID: (id: string) => `/carrinhos/${id}`,
  CART_COMPLETE: '/carrinhos/concluir-compra',
  CART_CANCEL: '/carrinhos/cancelar-compra',
} as const;
