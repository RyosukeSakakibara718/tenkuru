import { emptyLibrary, newDeck, normalize } from "./model.js";
import { neuronSource } from "./neuron-url.js";

export function neuronLibrary(recipe, catalog) {
  if (!recipe?.title || !recipe?.cards)
    throw Error("デッキを読み込めませんでした。");
  const deck = newDeck(recipe.title),
    unknown = [];
  const names = new Map(catalog.map((c) => [normalize(c.name), c.name]));
  for (const zone of ["deck", "extra", "side"]) {
    if (!Array.isArray(recipe.cards[zone]))
      throw Error("カード情報が不足しています。");
    deck.recipe.cards[zone] = recipe.cards[zone].map((row) => {
      if (
        typeof row.name !== "string" ||
        !row.name.trim() ||
        !Number.isInteger(row.count) ||
        row.count < 1 ||
        row.count > 100
      )
        throw Error("カード情報を確認してください。");
      const name = names.get(normalize(row.name));
      if (!name) unknown.push(row.name);
      return { name: name || row.name, count: row.count };
    });
  }
  deck.recipe.source = neuronSource(recipe);
  if (!deck.recipe.source) throw Error("取り込み元のURLを確認してください。");
  return {
    library: { ...emptyLibrary(), decks: [deck] },
    unknown: [...new Set(unknown)],
  };
}
