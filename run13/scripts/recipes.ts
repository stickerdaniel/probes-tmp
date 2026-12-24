import { Recipes } from "./accounts.ts";
import { type CompiledRecipe, validateRecipe } from "@ownmcp/format/document";
import { Layer, Option, Result } from "effect";
import logo from "../../../fixtures/site/recipe/icon.svg" with { type: "text" };
import document from "../../../fixtures/site/recipe/recipe.json" with { type: "json" };

const recipe: CompiledRecipe = Result.getOrThrow(validateRecipe(new TextEncoder().encode(JSON.stringify(document))));

const known = <A>(named: string, value: A) => (named === document.id ? Option.some(value) : Option.none());

export const layerFixtureRecipes = Layer.succeed(Recipes)({ ids: () => [document.id], of: (named) => known(named, recipe), logoOf: (named) => known(named, String(logo)) });
