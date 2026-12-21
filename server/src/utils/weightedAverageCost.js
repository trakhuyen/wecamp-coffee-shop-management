export function computeWeightedAverageCost({
  currentStock,
  currentUnitCost,
  quantityIn,
  importUnitCost,
}) {
  if (currentStock === 0 || currentUnitCost === 0) return importUnitCost;

  const totalCost = currentStock * currentUnitCost + quantityIn * importUnitCost;
  return Number((totalCost / (currentStock + quantityIn)).toFixed(2));
}
