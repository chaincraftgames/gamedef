/**
 * ExpressionsValidator — every condition and value expression must parse and call functions correctly.
 *
 * Rules:
 *   - the expression follows the grammar
 *   - each function exists and gets the right number and shape of arguments
 *
 * Not checked: whether the paths an expression reads are available where it is used.
 */

import type { ModularGameSpec } from "#gamedef/index.js";
import {
  ExpressionSyntaxError,
  validateExpression,
} from "#gamedef/expressions/index.js";
import {
  ValidationCode,
  type SpecValidator,
  type ValidationError,
} from "#gamedef/validator/types.js";

/** Fields that hold an expression wherever they appear. A test keeps this equal to the schema. */
export const EXPRESSION_FIELDS: ReadonlySet<string> = new Set([
  "condition",
  "endCondition",
  "expr",
  "filter",
  "preconditions",
  "until",
  "validation",
  "where",
]);

/**
 * Fields holding a map with author-chosen keys, which may coincide with an expression field name.
 * A test keeps this equal to the schema.
 */
export const AUTHOR_KEYED_MAPS: ReadonlySet<string> = new Set([
  "actionBindings",
  "beats",
  "passiveBindings",
  "properties",
  "templateVars",
]);

export class ExpressionsValidator implements SpecValidator {
  readonly name = "Expressions";

  validate(spec: ModularGameSpec): ValidationError[] {
    const errors: ValidationError[] = [];

    const check = (input: string, path: string): void => {
      try {
        validateExpression(input);
      } catch (err) {
        if (!(err instanceof ExpressionSyntaxError)) throw err;
        errors.push({
          path,
          message: err.message,
          code: ValidationCode.Expression,
        });
      }
    };

    const walk = (node: unknown, path: string, authorKeyed = false): void => {
      if (Array.isArray(node)) {
        node.forEach((child, i) => walk(child, `${path}[${i}]`));
        return;
      }
      if (node === null || typeof node !== "object") return;
      for (const [key, child] of Object.entries(node)) {
        const childPath = path === "" ? key : `${path}.${key}`;
        if (typeof child !== "string") {
          walk(child, childPath, !authorKeyed && AUTHOR_KEYED_MAPS.has(key));
        } else if (!authorKeyed && EXPRESSION_FIELDS.has(key)) {
          if (key === "endCondition" && child === "until-pass") continue;
          check(child, childPath);
        }
      }
    };

    // A role assignment's `condition` is prose, and the players module has no expressions.
    const { players: _players, ...rest } = spec;
    walk(rest, "");
    return errors;
  }
}
