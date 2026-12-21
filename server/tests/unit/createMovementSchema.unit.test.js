import {
  MAX_STOCK,
  MAX_UNIT_COST,
  createMovementBodySchema,
} from "../../src/modules/movements/movement.schemas.js";

const ITEM_ID = "8b1c9d1e-1111-4a2b-9c3d-000000000001";
const SUPPLIER_ID = "8b1c9d1e-4444-4a2b-9c3d-000000000004";

const IN = { itemId: ITEM_ID, movementType: "IN", reason: "DELIVERY", quantity: 20 };
const OUT = { itemId: ITEM_ID, movementType: "OUT", reason: "DAILY_USAGE", quantity: 8 };
const ADJUST = { itemId: ITEM_ID, movementType: "ADJUST", reason: "CORRECTION" };

const validate = (body) => createMovementBodySchema.validate(body);

describe("createMovementBodySchema", () => {
  it.each([
    ["IN with only the required fields", IN],
    ["IN with supplier and unit cost", { ...IN, supplierId: SUPPLIER_ID, unitCost: 298000.5 }],
    ["IN with a unit cost of 0", { ...IN, unitCost: 0 }],
    ["IN with the largest allowed values", { ...IN, quantity: MAX_STOCK, unitCost: MAX_UNIT_COST }],
    ["OUT for daily usage", OUT],
    ["OUT for waste", { ...OUT, reason: "WASTE" }],
    ["OUT for spoilage", { ...OUT, reason: "SPOILAGE" }],
    ["OUT with 3 decimals", { ...OUT, quantity: 0.125 }],
    ["ADJUST with actualCounted", { ...ADJUST, actualCounted: 7.5 }],
    ["ADJUST with actualCounted of 0", { ...ADJUST, actualCounted: 0 }],
    ["ADJUST with a negative quantityDelta", { ...ADJUST, quantityDelta: -2.5 }],
    ["ADJUST with a quantityDelta of 0", { ...ADJUST, quantityDelta: 0 }],
    ["an empty note", { ...OUT, note: "" }],
    ["a null note", { ...OUT, note: null }],
  ])("accepts %s", (_label, body) => {
    const { error, value } = validate(body);
    expect(error).toBeUndefined();
    expect(value).toEqual(body);
  });

  it("trims the note", () => {
    expect(validate({ ...OUT, note: "  Morning shift  " }).value.note).toBe("Morning shift");
  });

  it.each([
    ["a missing itemId", { ...IN, itemId: undefined }, "itemId"],
    ["a non-UUID itemId", { ...IN, itemId: "abc" }, "itemId"],
    ["a missing movementType", { ...IN, movementType: undefined }, "movementType"],
    ["an unknown movementType", { ...IN, movementType: "TRANSFER" }, "movementType"],
    ["a missing reason", { ...IN, reason: undefined }, "reason"],
    ["an unknown reason", { ...IN, reason: "GIFT" }, "reason"],
    ["INITIAL_STOCK on IN", { ...IN, reason: "INITIAL_STOCK" }, "reason"],
    ["an OUT reason on IN", { ...IN, reason: "WASTE" }, "reason"],
    ["an IN reason on OUT", { ...OUT, reason: "DELIVERY" }, "reason"],
    ["an OUT reason on ADJUST", { ...ADJUST, reason: "SPOILAGE", actualCounted: 1 }, "reason"],
    ["IN without quantity", { ...IN, quantity: undefined }, "quantity"],
    ["OUT without quantity", { ...OUT, quantity: undefined }, "quantity"],
    ["a quantity of 0", { ...OUT, quantity: 0 }, "quantity"],
    ["a negative quantity", { ...IN, quantity: -1 }, "quantity"],
    ["a quantity with 4 decimals", { ...OUT, quantity: 0.1234 }, "quantity"],
    ["a quantity in exponent form below 3 decimals", { ...OUT, quantity: 1e-7 }, "quantity"],
    ["a quantity above the column limit", { ...IN, quantity: MAX_STOCK + 1 }, "quantity"],
    ["a quantity sent as text", { ...IN, quantity: "20" }, "quantity"],
    ["a negative unitCost", { ...IN, unitCost: -1 }, "unitCost"],
    ["a unitCost with 3 decimals", { ...IN, unitCost: 10.125 }, "unitCost"],
    ["a unitCost above the column limit", { ...IN, unitCost: MAX_UNIT_COST + 1 }, "unitCost"],
    ["a non-UUID supplierId", { ...IN, supplierId: "abc" }, "supplierId"],
    ["a supplierId on OUT", { ...OUT, supplierId: SUPPLIER_ID }, "supplierId"],
    ["a unitCost on OUT", { ...OUT, unitCost: 10 }, "unitCost"],
    ["actualCounted on OUT", { ...OUT, actualCounted: 5 }, "actualCounted"],
    ["quantityDelta on IN", { ...IN, quantityDelta: 5 }, "quantityDelta"],
    ["quantity on ADJUST", { ...ADJUST, actualCounted: 5, quantity: 5 }, "quantity"],
    ["a supplierId on ADJUST", { ...ADJUST, actualCounted: 5, supplierId: SUPPLIER_ID }, "supplierId"],
    ["a unitCost on ADJUST", { ...ADJUST, actualCounted: 5, unitCost: 10 }, "unitCost"],
    ["a negative actualCounted", { ...ADJUST, actualCounted: -1 }, "actualCounted"],
    ["an actualCounted with 4 decimals", { ...ADJUST, actualCounted: 1.0001 }, "actualCounted"],
    ["ADJUST without actualCounted or quantityDelta", ADJUST, "actualCounted"],
    ["ADJUST with both values", { ...ADJUST, actualCounted: 5, quantityDelta: 1 }, "actualCounted"],
    ["an unknown field", { ...IN, createdBy: ITEM_ID }, "createdBy"],
  ])("rejects %s", (_label, body, field) => {
    const { error } = validate(body);
    expect(error).toBeDefined();
    expect(error.message).toContain(field);
  });
});
