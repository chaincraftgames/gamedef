# ChainCraft Game DSL: Decentralized Game Definitions with Web3 Integration

This repo contains the schemas, examples, and validator for ChainCraft Game Definitions.

ChainCraft Game Definitions provide a domain-specific language (DSL) for games, from which we can generate code for playable games. The intent is that the creation of a game definition is a collaborative process between ChainCraft AI agents and human creators. By giving the AI a target DSL, we can reduce or eliminate quality issues that occur when asking an AI to generate all the code for a game. Additionally, this allows the AI to create platform-independent definitions, which can be translated into platform-specific code on any platform. This approach forms a key part of the open architecture of ChainCraft, intentionally avoiding the creation of walled gardens common in many low-code and no-code game creation platforms.

ChainCraft's integration with Web3 technology allows for decentralized ownership and distribution of game assets and definitions. By leveraging smart contracts and NFTs, creators and contributors can maintain provenance and rights over their work, ensuring a more equitable and transparent ecosystem. This Web3-native approach also enables seamless integration with blockchain elements like on-chain game assets, making it possible to build interoperable and community-driven game experiences.

The ChainCraft Game Definition is designed to evolve over time to broaden the types of games that can be generated with ChainCraft. It currently targets turn-based tabletop games, such as card, dice, and board games.

## Overview

A game definition is a `ModularGameSpec`, usually written in YAML. It describes *what* a
game is, not how any specific engine implements it.

The spec is **modular**: include only the sections your game needs. Each module has its
own schema, and the validator checks references between modules. All modules are optional
at the top level, and an absent module is treated as empty.

This package defines and validates game definitions. It does not run them.

## Installation

```bash
npm install @chaincraftgames/gamedef
```

## Package exports

```ts
// Schemas, types, and top-level spec
import { ModularGameSpecSchema, type ModularGameSpec } from "@chaincraftgames/gamedef";

// Individual module schemas
import { FlowModuleSchema, ActionsModuleSchema } from "@chaincraftgames/gamedef";

// Mechanic schemas
import { ScoreTrackMechanicSchema, ChargesMechanicSchema } from "@chaincraftgames/gamedef";

// Expression language
import { parseExpression, validateExpression } from "@chaincraftgames/gamedef";

// Validator
import { validate } from "@chaincraftgames/gamedef/validator";
```

## Spec modules

| Module | Purpose |
|--------|---------|
| `metadata` | Game title, player count, RNG configuration |
| `players` | Role definitions, assignment rules, player-scoped properties |
| `gamepieceTypes` | Piece type definitions — properties, inventory slots, action slots, mechanics |
| `inventories` | Inventory type declarations — structure, scope, capacity, visibility |
| `state` | Game and per-player properties with no physical piece, such as a score or the current bid |
| `effects` | Named reusable effects referenced by actions and flow hooks |
| `actions` | Player-facing actions — inputs, preconditions, effect sequences |
| `flow` | Game structural skeleton — loop/turn/simultaneous nodes, hooks, interrupts |
| `catalog` | Piece registry — declares piece instances and initial property values |
| `mechanics` | Game-level mechanic declarations (score tracks, dominant-gamepiece evaluation, etc.) |

### System inventories

`game:unassigned` is a reserved system inventory automatically created by the engine.
All catalog pieces start here. Setup effects in the root flow loop's `onEnter` hooks
move pieces into their starting inventories before the first turn begins.

## Expressions

Conditions and computed values are written as infix expressions:

```
count(actor.inventory.hand) < 5
any(players, player.property.score >= 100)
sum(game.inventory.table, piece.property.value, piece.property.owner == actor.id)
```

| Functions | Purpose |
|-----------|---------|
| `count`, `sum`, `all`, `any` | Aggregate over `players` or an inventory |
| `if` | Choose between two values |
| `abs`, `min`, `max` | Arithmetic |
| `distance`, `reachable`, `pathLength` | Grid positions and movement |

`src/expressions/signatures.ts` lists every function with its arguments.
`validateExpression` parses an expression and checks its function calls, and throws an
`ExpressionSyntaxError` at the first problem. The validator runs it on the expressions
in a spec.

## Built-in mechanics

Mechanics are first-class abstractions that synthesize inventories, action slots,
preconditions, and flow wiring from a compact declaration. The engine knows what
each mechanic `kind` injects; spec authors only provide configuration values.

**Piece-level** (declared in `gamepieceTypes[].mechanics[]`):

| Kind | Purpose |
|------|---------|
| `chaincraft:charges` | Gates an action behind a charge cost (energy counters, exhaustion, etc.) |
| `chaincraft:conversion` | Spend N resources to produce M resources |

**Game-level** (declared in `mechanics[]`):

| Kind | Purpose |
|------|---------|
| `chaincraft:score-track` | Player/team score tracking on a line inventory |
| `chaincraft:dominant-gamepiece` | Who-beats-whom resolution: dominant-gamepiece suits, highest-wins, and Rock-Paper-Scissors |

See `src/mechanics/WISHLIST.md` for mechanics in design.

## Validator

The validator checks the schema first. If that passes, it runs every `SpecValidator` and
collects all the errors and warnings:

| Validator | Checks |
|-----------|--------|
| `ResolveRefs` | References between modules resolve |
| `DuplicateIds` | IDs are unique within each module and the flow tree |
| `FlowIntegrity` | Loops terminate and the flow is well-formed |
| `FaceTables` | Dice use either `faceCount` or `faces` |
| `ActorContext` | Effects in flow hooks without an actor name their players |
| `MessageTemplate` | Message templates use only supported tokens |
| `SpecVersion` | `metadata.specVersion` is supported |
| `UnusedContent` | Warns about effects, actions and passives that nothing references |
| `FaceState` | Revealed properties and flip effects use a type with `hasFaceState` |
| `HiddenPieceIds` | Warns when a catalog ID gives away a piece with hidden properties |
| `Expressions` | Expressions parse and call functions correctly |

To add a new validator: implement `SpecValidator` in `src/validator/validators/` and append an instance to the `VALIDATORS` list in `src/validator/index.ts`.

```ts
import { validate } from "@chaincraftgames/gamedef/validator";

const result = validate(rawSpec); // rawSpec: unknown (JSON/YAML parse output)
if (!result.valid) {
  for (const error of result.errors) {
    console.error(`${error.path}: ${error.message}`);
  }
} else {
  const spec = result.spec; // typed as ModularGameSpec
}
```

## Examples

`examples/` contains complete game definitions. Good starting points:

- `high-card.yaml`: a small, commented card game
- `liars-dice.yaml`: dice, bidding and hidden information
- `tic-tac-toe.yaml`: a two-player game on a 3x3 board

## Development

```bash
npm install
npm run build           # tsc → dist/
npm test                # all tests
npm run test:spec       # schema tests only
npm run test:validator  # validator tests only
npm run corpus:record   # preview golden-file changes; add `-- --write` to save them
```

## Structure

```
src/
  index.ts       # public API: ModularGameSpecSchema and all re-exports
  modules/       # one schema file per spec module, plus shared primitives in common.ts
  mechanics/     # one schema file per built-in mechanic
  expressions/   # expression tokenizer, parser, function signatures and validation
  validator/     # validate(), with one file per check in validators/
examples/        # example game definitions
docs/            # design notes
tests/           # schema, expression and validator tests, plus the golden-file corpus
scripts/         # corpus recording
```

## Contributing

The contribution process is still being set up, and we aren't accepting outside pull
requests yet. To request a feature or propose syntax, open an issue describing the game
rule you can't express today and, if you have one, the YAML you would like to write.
See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Apache-2.0. See [LICENSE](LICENSE).
