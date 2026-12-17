// The cart converts prices itself so that it can run without the rest of the shop.
export function cartCents(items) {
  return items.reduce((sum, item) => sum + Math.floor(item.price * 100) * item.quantity, 0);
}
