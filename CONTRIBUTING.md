# Contributing

The contribution terms are still being decided, so **we aren't accepting outside pull
requests yet**. Issues are welcome.

## Requesting a feature

Open an issue that includes:

- the game rule or mechanic you can't express today, with an example game that uses it
- the closest you can get with the current spec
- the YAML you would like to write, if you have a proposal

If only one game needs the rule, a `custom` effect may already cover it.

## Proposing a change to the spec

Changes to what a game definition can say, such as new modules, effects, expression
functions or mechanics, go through an RFC. Bug fixes, documentation and new examples
don't need one.

1. Open an issue first to check that the idea fits.
2. Copy [docs/rfcs/0000-template.md](docs/rfcs/0000-template.md) and fill it in.
3. Submit it as a pull request once outside pull requests are open.

An accepted RFC changes the spec. A game that uses the new construct runs only once an
engine supports it.

## Working on the code

See the Development section of the [README](README.md). Every change needs passing tests.
If you change a schema on purpose, run `npm run corpus:record -- --write` and review the
changes to the golden files.
