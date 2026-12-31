import { describe, expect, it } from "@jest/globals";
import { z } from "zod";
import { ConditionExpressionSchema, keyedBranchesOf, ModularGameSpecSchema } from "#gamedef/index.js";
import { validate } from "#gamedef/validator/index.js";
import { AUTHOR_KEYED_MAPS, EXPRESSION_FIELDS } from "#gamedef/validator/validators/expressions.js";

const META = { name: "Test Game", playerCount: { min: 2, max: 2 } };

const setScore = (value: unknown) => ({
  id: "setScore",
  effect: "set-state",
  path: "game.property.score",
  value,
});

const expressionErrors = (spec: Record<string, unknown>) => {
  const result = validate({ metadata: META, ...spec });
  expect(result.errors.filter((e) => e.code === "schema")).toEqual([]);
  return result.errors.filter((e) => e.code === "expression");
};

const flowWith = (loop: Record<string, unknown>) => ({
  flow: {
    root: {
      kind: "game",
      children: [
        { kind: "loop", children: [{ kind: "turn", actor: "all", grammar: { kind: "action", ref: "a" } }], ...loop },
      ],
    },
  },
});

describe("ExpressionsValidator", () => {
  it("reports a syntax error with its path", () => {
    expect(expressionErrors(flowWith({ endCondition: "game.property.x >" }))).toEqual([
      {
        path: "flow.root.children[0].endCondition",
        message: "Expected expression, got 'eof' at position 17 in \"game.property.x >\"",
        code: "expression",
      },
    ]);
  });

  it("reports function misuse in a value expression, however deep", () => {
    const effects = { effects: [setScore({ delta: { expr: "sum(players)" } })] };
    expect(expressionErrors({ effects })).toEqual([
      expect.objectContaining({
        path: "effects.effects[0].value.delta.expr",
        message: expect.stringContaining("sum() expects 2 or 3 arguments, got 1"),
      }),
    ]);
  });

  it("reports every bad expression", () => {
    const effects = { effects: [setScore({ expr: "nope()" })] };
    expect(expressionErrors({ effects, ...flowWith({ endCondition: "a &&" }) })).toHaveLength(2);
  });

  it("accepts valid expressions and the until-pass end condition", () => {
    expect(expressionErrors(flowWith({ endCondition: "count(game.inventory.deck) == 0" }))).toEqual([]);
    expect(expressionErrors(flowWith({ endCondition: "until-pass" }))).toEqual([]);
  });

  it("does not read literal strings as expressions", () => {
    expect(expressionErrors({ effects: { effects: [setScore("not (an expression")] } })).toEqual([]);
  });

  it("does not read a prose role condition as an expression", () => {
    const players = {
      roles: [{ id: "dealer", assignment: { method: "condition", condition: "player with fewest coins", at: "game-start" } }],
    };
    const result = validate({ metadata: META, players });
    expect(result.errors.filter((e) => e.code === "expression")).toEqual([]);
  });

  it("does not read a piece property named like an expression field as an expression", () => {
    const spec = {
      gamepieceTypes: { types: [{ id: "card", properties: [{ id: "condition", kind: "string" }] }] },
      catalog: { entries: [{ typeId: "card", properties: { condition: "slightly worn" } }] },
    };
    expect(validate({ metadata: META, ...spec }).errors.filter((e) => e.code === "expression")).toEqual([]);
  });
});

describe("expression fields match the schema", () => {
  const { conditionFields, recordFields } = scanSchema();

  it("lists every field holding a ConditionExpression, plus the value field expr", () => {
    expect([...EXPRESSION_FIELDS].sort()).toEqual([...conditionFields, "expr"].sort());
  });

  it("lists every field holding a map with author-chosen keys", () => {
    expect([...AUTHOR_KEYED_MAPS].sort()).toEqual([...recordFields].sort());
  });
});

/** Field names in the spec schema that hold a ConditionExpression, and those that hold a record. */
function scanSchema() {
  type Def = {
    type: string;
    shape?: Record<string, z.ZodType>;
    options?: z.ZodType[];
    getter?: () => z.ZodType;
  } & Partial<Record<"innerType" | "element" | "valueType" | "in" | "out", z.ZodType>>;

  // Registry metadata carries over to `.describe()` copies, which are different instances.
  const conditions = z.registry<{ isCondition: true }>();
  conditions.add(ConditionExpressionSchema, { isCondition: true });

  const conditionFields = new Set<string>();
  const recordFields = new Set<string>();
  const seen = new Map<Def, Set<string>>();

  const visit = (schema: z.ZodType, field: string): void => {
    if (conditions.get(schema)) {
      conditionFields.add(field);
      return;
    }
    const def = (schema as unknown as { _zod: { def: Def } })._zod.def;
    const fields = seen.get(def) ?? new Set<string>();
    if (fields.has(field)) return;
    seen.set(def, fields.add(field));

    const branches = keyedBranchesOf(schema);
    if (branches) {
      Object.values(branches).forEach((branch) => visit(branch, field));
      return;
    }
    if (def.type === "record") recordFields.add(field);
    for (const [key, child] of Object.entries(def.shape ?? {})) visit(child, key);
    for (const option of def.options ?? []) visit(option, field);
    for (const child of [def.innerType, def.element, def.valueType, def.in, def.out, def.getter?.()]) {
      if (child) visit(child, field);
    }
  };
  visit(ModularGameSpecSchema, "");
  return { conditionFields, recordFields };
}
