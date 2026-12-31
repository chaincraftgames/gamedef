import { parseExpression } from "#gamedef/expressions/parser.js";
import {
  GRID_MODES,
  paramAt,
  signatureOf,
  type ExpressionSignature,
} from "#gamedef/expressions/signatures.js";
import {
  ExpressionSyntaxError,
  type Expr,
} from "#gamedef/expressions/types.js";

type CallExpr = Extract<Expr, { kind: "call" }>;

const INVENTORY_ROOTS = ["game", "actor", "player"];
const POSITION_ROOTS = ["cell", "piece", "target", "source"];

/** True for the `players` collection; any other valid collection is an inventory path. */
export function isPlayersCollection(node: Expr): boolean {
  return (
    node.kind === "path" &&
    node.segments.length === 1 &&
    node.segments[0] === "players"
  );
}

function isCollection(node: Expr): boolean {
  if (isPlayersCollection(node)) return true;
  return (
    node.kind === "path" &&
    node.segments.length === 3 &&
    node.segments[1] === "inventory" &&
    INVENTORY_ROOTS.includes(node.segments[0])
  );
}

function isPosition(node: Expr): boolean {
  if (node.kind !== "path") return false;
  const [root] = node.segments;
  return node.segments.length === 1
    ? POSITION_ROOTS.includes(root)
    : node.segments.length === 2 && (root === "input" || root === "param");
}

function isMode(node: Expr): boolean {
  return (
    node.kind === "literal" &&
    (GRID_MODES as readonly unknown[]).includes(node.value)
  );
}

function expectedArgs({ minArgs, maxArgs }: ExpressionSignature): string {
  if (maxArgs === undefined) return `at least ${minArgs} arguments`;
  if (minArgs !== maxArgs) return `${minArgs} or ${maxArgs} arguments`;
  return `exactly ${minArgs} argument${minArgs === 1 ? "" : "s"}`;
}

/** The first problem with a call's own name and arguments, ignoring calls nested inside them. */
function callProblem({ fn, args }: CallExpr): string | undefined {
  const signature = signatureOf(fn);
  if (!signature) return `Unknown function '${fn}'`;

  const { minArgs, maxArgs, params } = signature;
  if (
    args.length < minArgs ||
    (maxArgs !== undefined && args.length > maxArgs)
  ) {
    if (
      args.length === 1 &&
      params[0].kind === "collection" &&
      !isCollection(args[0])
    ) {
      return `${fn}() needs a collection: ${fn}(players, <expr>)`;
    }
    return `${fn}() expects ${expectedArgs(signature)}, got ${args.length}`;
  }

  for (const [i, arg] of args.entries()) {
    const param = paramAt(fn, i)!;
    if (param.kind === "collection" && !isCollection(arg)) {
      return `first argument of ${fn}() must be 'players' or an inventory path like actor.inventory.hand`;
    }
    if (param.kind === "position" && !isPosition(arg)) {
      return `${fn}() argument '${param.name}' must be a position: cell, piece, target, source or input.<id>`;
    }
    if (param.kind === "mode" && !isMode(arg)) {
      return `${fn}() mode must be the literal ${GRID_MODES.map((m) => `"${m}"`).join(" or ")}`;
    }
  }
  return undefined;
}

/**
 * Parse an expression and check every function call against the signature table.
 * Which path roots are readable depends on where the expression is used, so that is not checked.
 *
 * @throws ExpressionSyntaxError on the first problem found.
 */
export function validateExpression(input: string): Expr {
  const visit = (node: Expr): void => {
    switch (node.kind) {
      case "compare":
      case "arithmetic":
      case "logical":
        visit(node.left);
        visit(node.right);
        return;
      case "not":
        visit(node.operand);
        return;
      case "call": {
        const problem = callProblem(node);
        if (problem) throw new ExpressionSyntaxError(problem, node.pos, input);
        node.args.forEach(visit);
        return;
      }
      case "path":
      case "literal":
        return;
    }
  };
  const ast = parseExpression(input);
  visit(ast);
  return ast;
}
