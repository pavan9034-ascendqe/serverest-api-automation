/** JSON schemas for response contracts (aligned with the OpenAPI specification). */
const id = { type: 'string', pattern: '^[a-zA-Z0-9]{16}$' } as const;

export const messageSchema = {
  type: 'object',
  required: ['message'],
  properties: { message: { type: 'string', minLength: 1 } },
} as const;

export const createdSchema = {
  type: 'object',
  required: ['message', '_id'],
  properties: { message: { type: 'string' }, _id: id },
} as const;

export const loginSchema = {
  type: 'object',
  required: ['message', 'authorization'],
  additionalProperties: false,
  properties: {
    message: { type: 'string' },
    authorization: { type: 'string', pattern: '^Bearer [\\w-]+\\.[\\w-]+\\.[\\w-]+$' },
  },
} as const;

export const userSchema = {
  type: 'object',
  required: ['nome', 'email', 'password', 'administrador', '_id'],
  additionalProperties: false,
  properties: {
    nome: { type: 'string' },
    email: { type: 'string', format: 'email' },
    password: { type: 'string' },
    administrador: { enum: ['true', 'false'] },
    _id: id,
  },
} as const;

export const productSchema = {
  type: 'object',
  required: ['nome', 'preco', 'descricao', 'quantidade', '_id'],
  properties: {
    nome: { type: 'string' },
    preco: { type: 'integer', minimum: 1 },
    descricao: { type: 'string' },
    quantidade: { type: 'integer', minimum: 0 },
    imagem: { type: 'string' },
    _id: id,
  },
} as const;

export const cartSchema = {
  type: 'object',
  required: ['produtos', 'precoTotal', 'quantidadeTotal', 'idUsuario', '_id'],
  additionalProperties: false,
  properties: {
    produtos: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        required: ['idProduto', 'quantidade', 'precoUnitario'],
        additionalProperties: false,
        properties: {
          idProduto: id,
          quantidade: { type: 'integer', minimum: 1 },
          precoUnitario: { type: 'integer', minimum: 1 },
        },
      },
    },
    precoTotal: { type: 'integer', minimum: 1 },
    quantidadeTotal: { type: 'integer', minimum: 1 },
    idUsuario: id,
    _id: id,
  },
} as const;

export const listSchema = (key: 'usuarios' | 'produtos' | 'carrinhos', item: object) => ({
  type: 'object',
  required: ['quantidade', key],
  properties: { quantidade: { type: 'integer', minimum: 0 }, [key]: { type: 'array', items: item } },
});

export const validationErrorSchema = {
  type: 'object',
  minProperties: 1,
  additionalProperties: { type: 'string' },
} as const;
