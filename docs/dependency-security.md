# Dependency security maintenance

Run `npm run test:dependencies`, `npm audit`, `npm audit --omit=dev`, and
`npm --prefix artifacts/mockup-sandbox audit` after dependency updates. The
design sandbox has its own lockfile; root npm overrides do not apply to it.

## Temporary braces replacement

Upstream `braces` has no patched release for GHSA-vfj7-8cjw-p6xm (latest
upstream release checked: 3.0.3). Both projects therefore override it with the
exact npm alias `npm:@dieub/braces-depth-guard@3.0.3-pn.3`.

This is a third-party MIT-licensed derivative, not an upstream release.
The published runtime was compared against braces 3.0.3 before adoption:
it retains the public entry points and range expansion dependency, adds a
hard maximum nesting depth of 100 to parsing and recursive AST walkers,
validates length/depth options, and detects expansion parent-chain cycles.
It contains no install scripts. The lockfiles pin the registry artifact's
integrity. Its README has stale “unpublished candidate” wording, so the
published runtime code and regression tests, not that wording or an empty
audit result, are the basis for this mitigation.

Regression tests exercise normal brace/range/glob behavior, deeply nested
braces and parentheses, attempts to increase the hard depth cap, and direct
AST entry points in time-limited subprocesses. Depth errors are intentional
for pathological inputs. This is not a claim to prevent every kind of
expansion-related resource exhaustion.

Replace the alias with an audited official release once upstream ships the
fix. Do not restore upstream 3.0.3 merely because parent version ranges
still request it.

## Selector parser compatibility

The patched `postcss-selector-parser` requires version 7 rather than the
version 6 requested by Tailwind 3 and its plugins. A root override selects
7.1.7 without migrating Tailwind itself. Validate this override with the
full client production build (including typography/nested CSS processing).
