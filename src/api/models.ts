/** Request/response models, matching the OpenAPI specification. */

export type AdminFlag = 'true' | 'false';

export interface UserPayload {
  nome: string;
  email: string;
  password: string;
  administrador: AdminFlag;
}
export interface User extends UserPayload {
  _id: string;
}

export interface ProductPayload {
  nome: string;
  preco: number;
  descricao: string;
  quantidade: number;
  imagem?: string;
}
export interface Product extends ProductPayload {
  _id: string;
}

export interface CartItemPayload {
  idProduto: string;
  quantidade: number;
}
export interface CartItem extends CartItemPayload {
  precoUnitario: number;
}
export interface Cart {
  _id: string;
  idUsuario: string;
  produtos: CartItem[];
  precoTotal: number;
  quantidadeTotal: number;
}

export interface MessageResponse {
  message: string;
}
export interface CreatedResponse extends MessageResponse {
  _id: string;
}
export interface LoginResponse extends MessageResponse {
  authorization: string;
}
export interface UserList {
  quantidade: number;
  usuarios: User[];
}
export interface ProductList {
  quantidade: number;
  produtos: Product[];
}
export interface CartList {
  quantidade: number;
  carrinhos: Cart[];
}
/** Field validation errors: one property per invalid field. */
export type ValidationErrors = Record<string, string>;
