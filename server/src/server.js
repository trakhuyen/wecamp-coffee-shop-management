import app from "./app.js";
import env, { assertRequiredEnv } from "./config/env.js";

assertRequiredEnv();

app.listen(env.port, () => {
  console.log(`Server running on port ${env.port}`);
});
