/**
 * Idempotent seed for "Counter Demo Kitchen" (local/staging only).
 *
 * Prerequisites: fixtures/counter-demo-kitchen-menu.xlsx
 *   npm run demo:workbook
 *
 * Usage: npm run demo:seed
 * Or via Next (uses app Mongo connection): curl -X POST http://localhost:3000/api/dev/seed-demo-kitchen
 */
import { seedCounterDemoKitchen } from "../lib/demo/seed-demo-kitchen";

seedCounterDemoKitchen()
  .then((result) => {
    console.log(
      JSON.stringify(
        {
          ...result,
          note: "Password documented in DEMO_RESTAURANT_GUIDE.md (local only)",
        },
        null,
        2,
      ),
    );
    process.exit(0);
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
