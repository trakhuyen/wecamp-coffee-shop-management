import { computeCostPerServing, computeMaxServings } from "../../src/services/recipe.service.js";
import {
  createRecipeBodySchema,
  prepareRecipeBodySchema,
  updateRecipeBodySchema,
} from "../../src/validations/recipe.validation.js";

const line = (currentStock, quantity, available = true) => ({ currentStock, quantity, available });
const ITEM = "16000000-0000-4000-8000-000000000201";

describe("computeMaxServings", () => {
  it("is limited by the scarcest ingredient", () => {
    expect(computeMaxServings([line(2, 0.2), line(1, 0.018), line(100, 1)])).toBe(10);
  });

  it("does not lose a serving to floating point (0.6 / 0.2)", () => {
    expect(computeMaxServings([line(0.6, 0.2)])).toBe(3);
  });

  it("is 0 with no lines, an empty ingredient or a deleted ingredient", () => {
    expect(computeMaxServings([])).toBe(0);
    expect(computeMaxServings([line(0, 0.03), line(5, 1)])).toBe(0);
    expect(computeMaxServings([line(5, 1, false)])).toBe(0);
  });
});

describe("computeCostPerServing", () => {
  it("sums quantity x unit cost, rounded to 2 decimals", () => {
    expect(computeCostPerServing([{ quantity: 0.018, unit_cost: 320000 }, { quantity: 0.2, unit_cost: 38000 }])).toBe(13360);
    expect(computeCostPerServing([{ quantity: 0.333, unit_cost: 1.005 }])).toBe(0.33);
  });
});

describe("recipe schemas", () => {
  it("requires a name and at least one line", () => {
    expect(createRecipeBodySchema.validate({ name: "Latte", lines: [] }).error).toBeDefined();
    expect(createRecipeBodySchema.validate({ lines: [{ itemId: ITEM, quantity: 1 }] }).error).toBeDefined();
    expect(createRecipeBodySchema.validate({ name: "Latte", lines: [{ itemId: ITEM, quantity: 1 }] }).error).toBeUndefined();
  });

  it("rejects zero, negative, string or 4-decimal quantities", () => {
    for (const quantity of [0, -1, "1", 0.0001]) {
      expect(createRecipeBodySchema.validate({ name: "X", lines: [{ itemId: ITEM, quantity }] }).error).toBeDefined();
    }
  });

  it("rejects the same ingredient twice", () => {
    const { error } = createRecipeBodySchema.validate({
      name: "X",
      lines: [{ itemId: ITEM, quantity: 1 }, { itemId: ITEM, quantity: 2 }],
    });
    expect(error.message).toContain("only once");
  });

  it("needs at least one field on update", () => {
    expect(updateRecipeBodySchema.validate({}).error).toBeDefined();
    expect(updateRecipeBodySchema.validate({ imageUrl: "" }).error).toBeUndefined();
  });

  it("accepts whole servings from 1 to 1000", () => {
    expect(prepareRecipeBodySchema.validate({ servings: 1 }).error).toBeUndefined();
    for (const servings of [0, 1.5, 1001, "2"]) {
      expect(prepareRecipeBodySchema.validate({ servings }).error).toBeDefined();
    }
  });
});
