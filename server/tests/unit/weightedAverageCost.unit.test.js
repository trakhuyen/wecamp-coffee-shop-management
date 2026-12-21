import { computeWeightedAverageCost } from "../../src/utils/weightedAverageCost.js";

describe("computeWeightedAverageCost", () => {
  it("uses the import cost when there is no stock", () => {
    expect(
      computeWeightedAverageCost({
        currentStock: 0,
        currentUnitCost: 100,
        quantityIn: 20,
        importUnitCost: 150,
      })
    ).toBe(150);
  });

  it("uses the import cost when the old unit cost is zero", () => {
    expect(
      computeWeightedAverageCost({
        currentStock: 10,
        currentUnitCost: 0,
        quantityIn: 20,
        importUnitCost: 150,
      })
    ).toBe(150);
  });

  it("weights both costs by quantity", () => {
    expect(
      computeWeightedAverageCost({
        currentStock: 2,
        currentUnitCost: 320000,
        quantityIn: 20,
        importUnitCost: 298000,
      })
    ).toBe(300000);
  });

  it("rounds to 2 decimal places", () => {
    expect(
      computeWeightedAverageCost({
        currentStock: 1,
        currentUnitCost: 10,
        quantityIn: 2,
        importUnitCost: 11,
      })
    ).toBe(10.67);
  });

  it("averages a free delivery into the existing cost", () => {
    expect(
      computeWeightedAverageCost({
        currentStock: 10,
        currentUnitCost: 100,
        quantityIn: 10,
        importUnitCost: 0,
      })
    ).toBe(50);
  });

  it("keeps the average correct across several deliveries", () => {
    const deliveries = [
      { quantityIn: 10, importUnitCost: 100 },
      { quantityIn: 10, importUnitCost: 200 },
      { quantityIn: 2.5, importUnitCost: 90.5 },
    ];

    let currentStock = 0;
    let currentUnitCost = 0;
    const costs = deliveries.map(({ quantityIn, importUnitCost }) => {
      currentUnitCost = computeWeightedAverageCost({
        currentStock,
        currentUnitCost,
        quantityIn,
        importUnitCost,
      });
      currentStock += quantityIn;
      return currentUnitCost;
    });

    expect(costs).toEqual([100, 150, 143.39]);
  });
});
