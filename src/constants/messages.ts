/**
 * Expected API messages. ServeRest answers in Portuguese; the English meaning is in each comment.
 * Keeping them here means a wording change on the server is a one-line fix.
 */
export const MSG = {
  POST_SUCCESS: 'Cadastro realizado com sucesso', // Created successfully
  PUT_SUCCESS: 'Registro alterado com sucesso', // Updated successfully
  DELETE_SUCCESS: 'Registro excluído com sucesso', // Deleted successfully
  DELETE_NONE: 'Nenhum registro excluído', // Nothing was deleted
  LOGIN_SUCCESS: 'Login realizado com sucesso', // Login successful
  LOGIN_FAIL: 'Email e/ou senha inválidos', // Invalid email and/or password
  EMAIL_ALREADY_USED: 'Este email já está sendo usado', // Email already in use
  NAME_ALREADY_USED: 'Já existe produto com esse nome', // A product with this name exists
  REQUIRED_ADMIN: 'Rota exclusiva para administradores', // Admin-only route
  INVALID_TOKEN: 'Token de acesso ausente, inválido, expirado ou usuário do token não existe mais', // Token missing/invalid/expired/user gone
  LIMIT_JUST_ONE_CART: 'Não é permitido ter mais de 1 carrinho', // Only one cart per user
  INSUFFICIENT_STOCK: 'Produto não possui quantidade suficiente', // Not enough stock
  DELETE_USER_WITH_CART: 'Não é permitido excluir usuário com carrinho cadastrado', // User has a cart
  DELETE_PRODUCT_WITH_CART: 'Não é permitido excluir produto que faz parte de carrinho', // Product is in a cart
  CART_WITH_DUPLICATE_PRODUCT: 'Não é permitido possuir produto duplicado', // Duplicate product in cart
  NO_CART: 'Não foi encontrado carrinho para esse usuário', // No cart for this user
  REPLENISHED_STOCK: 'Estoque dos produtos reabastecido', // Product stock replenished
  USER_NOT_FOUND: 'Usuário não encontrado', // User not found
  PRODUCT_NOT_FOUND: 'Produto não encontrado', // Product not found
  CART_NOT_FOUND: 'Carrinho não encontrado', // Cart not found
  CART_TOTAL_TOO_LARGE: 'precoTotal ou quantidadeTotal do carrinho não pode passar de 9007199254740991', // Cart totals exceed Number.MAX_SAFE_INTEGER
} as const;
