import { Recipes } from "./accounts.ts";
import { type CompiledRecipe, validateRecipe } from "@ownmcp/format/document";
import { Layer, Option, Result } from "effect";
import document from "../../../fixtures/site/recipe/recipe.json" with { type: "json" };

const recipe: CompiledRecipe = Result.getOrThrow(validateRecipe(new TextEncoder().encode(JSON.stringify(document))));

export const layerFixtureRecipes = Layer.succeed(Recipes)({ of: (named) => (named === document.id ? Option.some(recipe) : Option.none()), logoOf: () => Option.none() });
