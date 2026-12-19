import test from "node:test";
import assert from "node:assert/strict";
import { serializeLibrary } from "../src/transactions.js";
test("an edit waits for synchronization then reads the committed version", async () => {
  let state = { cards: ["original"] };
  let release;
  const network = new Promise((r) => (release = r));
  const sync = serializeLibrary(
    "same-owner",
    async () => {
      await network;
      state = { cards: [...state.cards, "cloud"] };
    },
    null,
  );
  const edit = serializeLibrary(
    "same-owner",
    async () => {
      state = { cards: [...state.cards, "edit"] };
    },
    null,
  );
  release();
  await Promise.all([sync, edit]);
  assert.deepEqual(state.cards, ["original", "cloud", "edit"]);
});
test("failed transaction does not block the next edit", async () => {
  await assert.rejects(
    serializeLibrary(
      "retry",
      () => {
        throw Error("offline");
      },
      null,
    ),
  );
  assert.equal(await serializeLibrary("retry", () => 42, null), 42);
});
test("uses the same cross-tab Web Lock for each operation on one owner", async () => {
  const names = [];
  const locks = {
    request: (name, work) => {
      names.push(name);
      return work();
    },
  };
  await serializeLibrary("user-a", () => {}, locks);
  await serializeLibrary("user-a", () => {}, locks);
  assert.deepEqual(names, ["tenkuru-library:user-a", "tenkuru-library:user-a"]);
});
