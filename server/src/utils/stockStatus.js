// computeStockStatus(currentStock, reorderLevel)
export function computeStockStatus(currentStock, reorderLevel) {
  if (currentStock <= 0) return "OUT";
  return currentStock <= reorderLevel ? "LOW" : "OK";
}