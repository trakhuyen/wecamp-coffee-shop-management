import fs from "node:fs/promises";
import request from "supertest";
import { setupTestApp } from "../helpers/testDatabase.js";

const readSeed = (name) => fs.readFile(new URL(`../../database/seeds/${name}`, import.meta.url), "utf8");

describe("Recipes API", () => {
  let app;
  let pool;
  let milkId;
  let beansId;
  let cupId;
  let latteId;

  const createItem = async (name, unitCode, stock, reorderLevel, unitCost) => {
    const { rows } = await pool.query(
      `INSERT INTO inventory_items (category_id, unit_id, sku, name, current_stock, reorder_level, unit_cost)
       SELECT c.id, u.id, $1, $2, $3, $4, $5 FROM categories c, units u WHERE u.code = $6 LIMIT 1
       RETURNING id`,
      [name.toUpperCase().replace(/\s+/g, "-"), name, stock, reorderLevel, unitCost, unitCode]
    );
    return rows[0].id;
  };
  const stockOf = async (id) =>
    (await pool.query("SELECT current_stock FROM inventory_items WHERE id = $1", [id])).rows[0].current_stock;
  const movementCount = async () => (await pool.query("SELECT COUNT(*)::int AS n FROM stock_movements")).rows[0].n;

  beforeAll(async () => {
    ({ app, pool } = await setupTestApp("freshbrew_test_recipes"));
    await pool.query("INSERT INTO users (full_name, email, role) VALUES ('Owner', 'owner@test.local', 'OWNER')");
    await pool.query("INSERT INTO categories (name) VALUES ('Coffee')");
    await pool.query("INSERT INTO units (code, name) VALUES ('kg', 'Kilogram'), ('L', 'Liter'), ('pcs', 'Pieces')");
    beansId = await createItem("Arabica Beans", "kg", 1, 0.2, 300000);
    milkId = await createItem("Fresh Milk", "L", 2, 0.5, 40000);
    cupId = await createItem("Cups", "pcs", 100, 10, 1000);
  });

  afterAll(async () => {
    await pool?.end();
  });

  it("creates a recipe with cost per serving and servings the stock allows", async () => {
    const res = await request(app)
      .post("/api/v1/recipes")
      .send({
        name: "Caffe Latte",
        description: "Espresso and milk",
        lines: [
          { itemId: beansId, quantity: 0.018 },
          { itemId: milkId, quantity: 0.2 },
          { itemId: cupId, quantity: 1 },
        ],
      });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      name: "Caffe Latte",
      imageUrl: null,
      costPerServing: 14400, // 0.018*300000 + 0.2*40000 + 1*1000
      maxServings: 10, // milk: 2 / 0.2
    });
    expect(res.body.data.lines).toHaveLength(3);
    latteId = res.body.data.id;
  });

  it("rejects a duplicate active name with 409", async () => {
    const res = await request(app)
      .post("/api/v1/recipes")
      .send({ name: "caffe latte", lines: [{ itemId: cupId, quantity: 1 }] });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("DUPLICATE_RECIPE");
  });

  it("rejects an unknown ingredient with 404 and a repeated ingredient with 400", async () => {
    const unknown = await request(app)
      .post("/api/v1/recipes")
      .send({ name: "Ghost", lines: [{ itemId: "00000000-0000-4000-8000-000000000000", quantity: 1 }] });
    expect(unknown.status).toBe(404);

    const repeated = await request(app)
      .post("/api/v1/recipes")
      .send({ name: "Twice", lines: [{ itemId: cupId, quantity: 1 }, { itemId: cupId, quantity: 2 }] });
    expect(repeated.status).toBe(400);
    expect(repeated.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("accepts an ingredient id written in upper case", async () => {
    const res = await request(app)
      .post("/api/v1/recipes")
      .send({ name: "Upper Case", lines: [{ itemId: cupId.toUpperCase(), quantity: 1 }] });
    expect(res.status).toBe(201);
    expect(res.body.data.lines[0].itemId).toBe(cupId);
    expect((await request(app).delete(`/api/v1/recipes/${res.body.data.id}`)).status).toBe(200);
  });

  it("prepares servings: one OUT movement per ingredient and a LOW alert", async () => {
    const before = await movementCount();
    const res = await request(app).post(`/api/v1/recipes/${latteId}/prepare`).send({ servings: 8, note: "Morning rush" });

    expect(res.status).toBe(201);
    expect(res.body.data.movements).toHaveLength(3);
    expect(res.body.data.movements[0]).toMatchObject({ movementType: "OUT", reason: "DAILY_USAGE", note: "Caffe Latte x 8: Morning rush" });
    expect(await movementCount()).toBe(before + 3);
    expect(await stockOf(milkId)).toBe(0.4);
    expect(await stockOf(beansId)).toBe(0.856);
    expect(await stockOf(cupId)).toBe(92);
    expect(res.body.data.alertTriggered).toBe(true);
    expect(res.body.data.alerts).toEqual([expect.objectContaining({ itemName: "Fresh Milk", stockStatus: "LOW" })]);
  });

  it("deducts nothing when one ingredient is short", async () => {
    const before = await movementCount();
    const res = await request(app).post(`/api/v1/recipes/${latteId}/prepare`).send({ servings: 3 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INSUFFICIENT_STOCK");
    expect(res.body.error.message).toContain("Fresh Milk");
    expect(await movementCount()).toBe(before);
    expect(await stockOf(cupId)).toBe(92);
  });

  it("never oversells when two prepares race for the same ingredients", async () => {
    // Milk left: 0.4 L = exactly 2 servings, so only one of two 2-serving prepares can pass.
    const results = await Promise.all([
      request(app).post(`/api/v1/recipes/${latteId}/prepare`).send({ servings: 2 }),
      request(app).post(`/api/v1/recipes/${latteId}/prepare`).send({ servings: 2 }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 400]);
    expect(await stockOf(milkId)).toBe(0);
  });

  it("does not deadlock when a recipe is edited while another one sharing ingredients is prepared", async () => {
    const [low, high] = [await createItem("Race Sugar", "kg", 1000, 0, 1000), await createItem("Race Ice", "kg", 1000, 0, 1000)].sort();
    const create = (name) =>
      request(app).post("/api/v1/recipes").send({ name, lines: [{ itemId: low, quantity: 0.001 }, { itemId: high, quantity: 0.001 }] });
    const prepared = (await create("Race Prepared")).body.data.id;
    const edited = (await create("Race Edited")).body.data.id;

    for (let round = 0; round < 10; round += 1) {
      // Opposite order to prepare, which locks the lowest id first.
      const results = await Promise.all([
        request(app).post(`/api/v1/recipes/${prepared}/prepare`).send({ servings: 1 }),
        request(app).put(`/api/v1/recipes/${edited}`).send({ lines: [{ itemId: high, quantity: 0.002 }, { itemId: low, quantity: 0.002 }] }),
      ]);
      expect(results.map((r) => r.status)).toEqual([201, 200]);
    }

    for (const id of [prepared, edited]) expect((await request(app).delete(`/api/v1/recipes/${id}`)).status).toBe(200);
  });

  it("updates lines and reports 0 servings when stock runs out", async () => {
    const res = await request(app)
      .put(`/api/v1/recipes/${latteId}`)
      .send({ imageUrl: "/images/recipes/caffe-latte.jpg", lines: [{ itemId: milkId, quantity: 0.25 }, { itemId: cupId, quantity: 1 }] });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ imageUrl: "/images/recipes/caffe-latte.jpg", maxServings: 0 });
    expect(res.body.data.lines.map((l) => l.itemName)).toEqual(["Cups", "Fresh Milk"]);
  });

  it("soft deletes a recipe and returns 404 afterwards", async () => {
    expect((await request(app).delete(`/api/v1/recipes/${latteId}`)).status).toBe(200);
    expect((await request(app).get(`/api/v1/recipes/${latteId}`)).status).toBe(404);
    expect((await request(app).post(`/api/v1/recipes/${latteId}/prepare`).send({ servings: 1 })).status).toBe(404);
    expect((await request(app).get("/api/v1/recipes")).body.data).toEqual([]);
  });

  it("loads the demo seed: 7 recipes, caramel macchiato blocked by empty caramel syrup", async () => {
    await pool.query("TRUNCATE recipes, recipe_lines, stock_movements, inventory_items, suppliers, categories, units, users CASCADE");
    await pool.query(await readSeed("001_dev_seed.sql"));
    await pool.query(await readSeed("002_recipes_seed.sql"));

    const res = await request(app).get("/api/v1/recipes");
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(7);
    expect(res.body.data.flatMap((r) => r.lines)).toHaveLength(25);
    const macchiato = res.body.data.find((r) => r.name === "Caramel Macchiato");
    expect(macchiato.maxServings).toBe(0);
    expect(res.body.data.filter((r) => r.maxServings > 0).length).toBeGreaterThan(3);
  });

  it("runs the demo seed again without undoing edits or failing on a taken name", async () => {
    const recipes = (await request(app).get("/api/v1/recipes")).body.data;
    const macchiato = recipes.find((r) => r.name === "Caramel Macchiato");
    const mocha = recipes.find((r) => r.name === "Mocha");
    const cup = macchiato.lines.find((l) => l.itemSku === "PK-C16");
    expect((await request(app).put(`/api/v1/recipes/${macchiato.id}`).send({ lines: [{ itemId: cup.itemId, quantity: 1 }] })).status).toBe(200);

    // A shop-made "Mocha" takes the name of the demo one.
    expect((await request(app).delete(`/api/v1/recipes/${mocha.id}`)).status).toBe(200);
    await pool.query("DELETE FROM recipes WHERE id = $1", [mocha.id]);
    const own = await request(app).post("/api/v1/recipes").send({ name: "Mocha", lines: [{ itemId: cup.itemId, quantity: 1 }] });
    expect(own.status).toBe(201);

    await pool.query(await readSeed("002_recipes_seed.sql"));

    const after = (await request(app).get("/api/v1/recipes")).body.data;
    expect(after).toHaveLength(7);
    expect(after.find((r) => r.name === "Caramel Macchiato").lines).toHaveLength(1);
    expect(after.find((r) => r.name === "Mocha")).toMatchObject({ id: own.body.data.id, lines: [expect.objectContaining({ itemSku: "PK-C16" })] });
  });
});
