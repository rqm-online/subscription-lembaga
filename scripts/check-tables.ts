import { db } from "../src/db";
import { sql } from "drizzle-orm";

async function run() {
  try {
    const tables = await db.all(sql.raw(`SELECT name FROM sqlite_master WHERE type='table';`));
    console.log("Tables in DB:", tables.map(t => (t as any).name).join(", "));
  } catch (error) {
    console.error("DB Error:", error);
  }
}

run();
