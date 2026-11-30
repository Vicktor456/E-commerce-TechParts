import type { Product } from "./catalog";

export type Cart = {
  id: string | null;
  expired: boolean;
  expiresAt: string | null;
  items: { id: number; quantity: number; product: Product | null }[];
};

type PurchaseHistory = {
  purchases: {
    id: string;
    completedAt: string;
    items: {
      code: number;
      name: string | null;
      quantity: number;
      unitPrice: string | null;
      recoveredName: boolean;
      recoveredPrice: boolean;
    }[];
    total: string | null;
  }[];
  nextCursor: string | null;
};
type Stock = Pick<Product, "total" | "baseReserved">;

export class CartError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request(path: string, options?: RequestInit) {
  const response = await fetch(path, { cache: "no-store", ...options });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new CartError(
      response.status,
      typeof data?.detail === "string" ? data.detail : "Não foi possível acessar compras e estoque.",
    );
  }
  return response;
}

const put = (body: object): RequestInit => ({
  method: "PUT",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const purchases = {
  cart: async (signal: AbortSignal): Promise<Cart> =>
    (await request("/api/carrinho", { signal })).json(),
  history: async (cursor: string | null, signal: AbortSignal): Promise<PurchaseHistory> => {
    const query = cursor ? `?${new URLSearchParams({ cursor })}` : "";
    return (await request(`/api/carrinho/historico${query}`, { signal })).json();
  },
  setQuantity: (cartId: string | null, id: number, quantity: number) =>
    request(`/api/carrinho/itens/${id}`, put({ cartId, quantity })),
  touch: (cartId: string) => request("/api/carrinho/atividade", put({ cartId })),
  start: () => request("/api/carrinho/iniciar", { ...put({}), method: "POST" }),
  checkout: (cartId: string, items: Cart["items"]) => request("/api/carrinho/concluir", {
    ...put({ cartId, items: Object.fromEntries(items.map(({ id, quantity }) => [id, quantity])) }),
    method: "POST",
  }),
  setStock: async (id: number, total: number): Promise<Stock> =>
    (await request(`/api/estoque/${id}`, put({ total }))).json(),
};
