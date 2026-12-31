/**
 * What an argument must be. `collection`, `position` and `mode` are checked from the expression
 * text; the other kinds accept any expression, whose type is only known when it is evaluated.
 */
export type ExpressionParamKind =
  | "collection"
  | "position"
  | "mode"
  | "number"
  | "predicate"
  | "value";

export interface ExpressionParam {
  name: string;
  kind: ExpressionParamKind;
  /**
   * Set when the argument is evaluated repeatedly: per `item` of the first argument's collection
   * (read as `player` or `piece`), or per `cell` of a path (read as `cell`).
   */
  binds?: "item" | "cell";
}

export interface ExpressionSignature {
  minArgs: number;
  /** Absent when there is no limit; the last param then repeats. */
  maxArgs?: number;
  params: readonly ExpressionParam[];
}

/** Values of a `mode` argument. */
export const GRID_MODES = ["orthogonal", "any"] as const;
export type GridMode = (typeof GRID_MODES)[number];

const COLLECTION = { name: "collection", kind: "collection" } as const;
const ITEM_PREDICATE = {
  name: "predicate",
  kind: "predicate",
  binds: "item",
} as const;
const ITEM_FILTER = {
  name: "filter",
  kind: "predicate",
  binds: "item",
} as const;
const FROM = { name: "from", kind: "position" } as const;
const TO = { name: "to", kind: "position" } as const;
const MODE = { name: "mode", kind: "mode" } as const;
const PASS = { name: "pass", kind: "predicate", binds: "cell" } as const;
const NUMBERS = [
  { name: "a", kind: "number" },
  { name: "b", kind: "number" },
] as const;

/** Every function an expression may call. */
export const EXPRESSION_SIGNATURES = {
  count: { minArgs: 1, maxArgs: 2, params: [COLLECTION, ITEM_FILTER] },
  sum: {
    minArgs: 2,
    maxArgs: 3,
    params: [
      COLLECTION,
      { name: "value", kind: "number", binds: "item" },
      ITEM_FILTER,
    ],
  },
  all: { minArgs: 2, maxArgs: 2, params: [COLLECTION, ITEM_PREDICATE] },
  any: { minArgs: 2, maxArgs: 2, params: [COLLECTION, ITEM_PREDICATE] },
  if: {
    minArgs: 3,
    maxArgs: 3,
    params: [
      { name: "condition", kind: "predicate" },
      { name: "then", kind: "value" },
      { name: "else", kind: "value" },
    ],
  },
  abs: { minArgs: 1, maxArgs: 1, params: [{ name: "x", kind: "number" }] },
  min: { minArgs: 2, params: NUMBERS },
  max: { minArgs: 2, params: NUMBERS },
  distance: { minArgs: 3, maxArgs: 3, params: [FROM, TO, MODE] },
  reachable: {
    minArgs: 5,
    maxArgs: 5,
    params: [FROM, TO, { name: "steps", kind: "number" }, MODE, PASS],
  },
  pathLength: { minArgs: 4, maxArgs: 4, params: [FROM, TO, MODE, PASS] },
} as const satisfies Record<string, ExpressionSignature>;

export type ExpressionFunction = keyof typeof EXPRESSION_SIGNATURES;

export const EXPRESSION_FUNCTIONS = Object.keys(
  EXPRESSION_SIGNATURES,
) as ExpressionFunction[];

export function signatureOf(fn: string): ExpressionSignature | undefined {
  return (EXPRESSION_FUNCTIONS as string[]).includes(fn)
    ? EXPRESSION_SIGNATURES[fn as ExpressionFunction]
    : undefined;
}

/** The parameter an argument fills, or undefined for an unknown function or a surplus argument. */
export function paramAt(
  fn: string,
  index: number,
): ExpressionParam | undefined {
  const signature = signatureOf(fn);
  if (!signature) return undefined;
  const { params, maxArgs } = signature;
  return (
    params[index] ??
    (maxArgs === undefined ? params[params.length - 1] : undefined)
  );
}
