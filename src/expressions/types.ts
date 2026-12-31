/** Comparison operators. */
export type CompareOp = "==" | "!=" | ">=" | "<=" | ">" | "<";
/** Arithmetic operators. */
export type ArithOp = "+" | "-" | "*" | "/" | "%";

/** Expression AST node. */
export type Expr =
  | { kind: "literal"; value: number | string | boolean }
  | { kind: "path"; segments: string[] }
  | { kind: "compare"; op: CompareOp; left: Expr; right: Expr }
  | { kind: "arithmetic"; op: ArithOp; left: Expr; right: Expr }
  | { kind: "logical"; op: "and" | "or"; left: Expr; right: Expr }
  | { kind: "not"; operand: Expr }
  | { kind: "call"; fn: string; args: Expr[]; pos: number };

/** Thrown for an expression that does not parse or misuses a function. */
export class ExpressionSyntaxError extends Error {
  constructor(
    /** The problem alone; `message` adds the position and source. */
    public readonly reason: string,
    /** 0-based offset into `source`. */
    public readonly pos: number,
    public readonly source: string,
  ) {
    super(`${reason} at position ${pos} in "${source}"`);
    this.name = "ExpressionSyntaxError";
  }
}
