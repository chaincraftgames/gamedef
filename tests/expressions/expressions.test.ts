import { describe, expect, it } from "@jest/globals";
import {
  EXPRESSION_FUNCTIONS,
  EXPRESSION_SIGNATURES,
  ExpressionSyntaxError,
  paramAt,
  parseExpression,
  signatureOf,
  validateExpression,
} from "#gamedef/expressions/index.js";

describe("parseExpression", () => {
  it("returns a path node", () => {
    const ast = parseExpression("game.property.score");
    expect(ast).toEqual({ kind: "path", segments: ["game", "property", "score"] });
  });

  it("returns a comparison node", () => {
    const ast = parseExpression("game.property.score >= 3");
    expect(ast.kind).toBe("compare");
  });

  it("returns a call node for count()", () => {
    const ast = parseExpression("count(game.inventory.deck)");
    expect(ast.kind).toBe("call");
    if (ast.kind === "call") {
      expect(ast.fn).toBe("count");
      expect(ast.args).toHaveLength(1);
    }
  });

  it("binds 'and' tighter than 'or', and 'not' looser than a comparison", () => {
    expect(parseExpression("a or b and c")).toMatchObject({
      kind: "logical",
      op: "or",
      right: { kind: "logical", op: "and" },
    });
    expect(parseExpression("not a == b")).toMatchObject({ kind: "not", operand: { kind: "compare" } });
  });

  it("reads '-' as a sign only where a value is expected", () => {
    expect(parseExpression("-1")).toEqual({ kind: "literal", value: -1 });
    expect(parseExpression("3 -1")).toMatchObject({ kind: "arithmetic", op: "-" });
  });

  it("does not check function calls", () => {
    expect(() => parseExpression("unknown(1)")).not.toThrow();
  });

  it.each([
    ['"unterminated', "Unterminated string literal", 0],
    ["foo @ bar", "Unexpected character '@'", 4],
    ["3 4", "Unexpected token '4'", 2],
    ["", "Expected expression, got 'eof'", 0],
    ["a.", "Expected identifier after \".\"", 2],
    ["count(a", "Expected 'rparen', got 'eof'", 7],
    ["a && b", "Unexpected character '&'", 2],
  ])("rejects %p with the reason, position and source", (source, reason, pos) => {
    let error: unknown;
    try {
      parseExpression(source);
    } catch (err) {
      error = err;
    }
    expect(error).toBeInstanceOf(ExpressionSyntaxError);
    expect(error).toMatchObject({ reason, pos, source });
    expect((error as Error).message).toBe(`${reason} at position ${pos} in "${source}"`);
  });
});

describe("validateExpression", () => {
  it.each([
    "game.property.score >= 3",
    "count(game.inventory.deck) == 0",
    "count(players, not player.property.eliminated) == 1",
    "sum(players, count(player.inventory.cup, piece.faceValue == 6))",
    "sum(actor.inventory.hand, piece.property.value, piece.faceUp)",
    "all(players, player.property.ready) or any(players, player.property.won)",
    "if(actor.property.shielded, 0, game.property.damage)",
    "max(0, abs(input.a - input.b), 3, 4)",
    'distance(input.unit, cell, "any") == 1',
    'distance(source, target, "orthogonal")',
    'reachable(param.unit, cell, 2, "orthogonal", cell.empty)',
    'pathLength(piece, cell, "any", true)',
  ])("accepts %s and returns its AST", (input) => {
    expect(validateExpression(input)).toEqual(parseExpression(input));
  });

  it.each([
    ["countPlayers(true)", "Unknown function 'countPlayers'"],
    ["constructor(1)", "Unknown function 'constructor'"],
    ["count()", "count() expects 1 or 2 arguments, got 0"],
    ["count(players, true, true)", "count() expects 1 or 2 arguments, got 3"],
    ["sum(players)", "sum() expects 2 or 3 arguments, got 1"],
    ["all(players)", "all() expects exactly 2 arguments, got 1"],
    ["any(players, true, true)", "any() expects exactly 2 arguments, got 3"],
    ["if(true, 1)", "if() expects exactly 3 arguments, got 2"],
    ["abs(1, 2)", "abs() expects exactly 1 argument, got 2"],
    ["min(1)", "min() expects at least 2 arguments, got 1"],
    ['distance(cell, piece)', "distance() expects exactly 3 arguments, got 2"],
  ])("rejects %s", (input, message) => {
    expect(() => validateExpression(input)).toThrow(message);
  });

  it.each(["all", "any", "sum"])("%s() without a collection says how to add one", (fn) => {
    expect(() => validateExpression(`${fn}(player.property.x)`)).toThrow(
      `${fn}() needs a collection: ${fn}(players, <expr>)`,
    );
  });

  it.each([
    "count(game.property.x)",
    "count(piece.inventory.x)",
    "count(actor.inventory.hand.count)",
    "count(3)",
  ])("rejects a collection argument that is not a collection: %s", (input) => {
    expect(() => validateExpression(input)).toThrow("first argument of count() must be 'players' or an inventory path");
  });

  it.each([
    ['distance(game.property.x, cell, "any")', "argument 'from' must be a position"],
    ['distance(cell, 3, "any")', "argument 'to' must be a position"],
    ['distance(input.unit.row, cell, "any")', "argument 'from' must be a position"],
    ['distance(input, cell, "any")', "argument 'from' must be a position"],
    ['distance(piece, cell, "diagonal")', 'mode must be the literal "orthogonal" or "any"'],
    ['reachable(piece, cell, 2, game.property.mode, true)', "mode must be the literal"],
  ])("rejects %s", (input, message) => {
    expect(() => validateExpression(input)).toThrow(message);
  });

  it("finds a bad call nested in any operand or argument, at its own position", () => {
    for (const input of [
      "1 + abs()",
      "true and not abs()",
      "count(players, player.property.x > abs())",
      'reachable(piece, cell, abs(), "any", true)',
    ]) {
      expect(() => validateExpression(input)).toThrow(expect.objectContaining({ pos: input.indexOf("abs") }));
    }
  });

  it("leaves argument types that depend on evaluation unchecked", () => {
    expect(() => validateExpression('abs("x")')).not.toThrow();
  });
});

describe("signature table", () => {
  it.each(EXPRESSION_FUNCTIONS)("%s: params cover the argument range", (fn) => {
    const { minArgs, maxArgs, params } = signatureOf(fn)!;
    expect(params).toHaveLength(maxArgs ?? minArgs);
  });

  it("repeats the last param of a function without an argument limit", () => {
    expect(paramAt("min", 5)).toBe(EXPRESSION_SIGNATURES.min.params[1]);
    expect(paramAt("abs", 1)).toBeUndefined();
    expect(paramAt("unknown", 0)).toBeUndefined();
  });
});
