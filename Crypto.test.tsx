import { expect, open, test } from "nsh/test";

test("native P-256 key persists and signs the Ovis authentication domain", async () => {
  const app = await open("./fixtures/CryptoFixture.tsx");
  await app.waitFor("Native P-256 persisted and signed successfully");
  expect(app.texts()).toContain("Native P-256 persisted and signed successfully");
});
