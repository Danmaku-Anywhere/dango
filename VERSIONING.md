# Versioning policy

dango has two independent version axes. Do not conflate them.

| Axis                  | What it versions                                                      | Where it lives                                   | Form                                     |
| --------------------- | --------------------------------------------------------------------- | ------------------------------------------------ | ---------------------------------------- |
| Engine version        | The npm package's JS/TS API (the exports you import)                  | `version` in each `package.json`                 | semver `MAJOR.MINOR.PATCH`               |
| Manifest `apiVersion` | The data-format contract of a manifest document the engine interprets | the `apiVersion` field inside each manifest JSON | single monotonic integer (`1`, `2`, ...) |

Both packages are pre-1.0: the JS/TS API is not frozen and may change in minor (`0.x`) bumps until `1.0.0`.

## Manifest `apiVersion` (data format)

`apiVersion` is the contract between a manifest author and the engine. The engine
declares the versions it understands in `SUPPORTED_API_VERSIONS` (`packages/dango/src/manifest/schema.ts`),
currently `new Set([1])`. The `zManifest` schema validates the field with
`.refine((v) => SUPPORTED_API_VERSIONS.has(v))`, so a manifest whose `apiVersion`
is not in the set fails `zManifest.parse`.

Bump `apiVersion` only on an incompatible schema change.

### Additive changes do NOT bump `apiVersion`

`zManifest` and its sub-schemas (`zRequestSpec`, the step objects, `zPipeline`)
are plain `z.object(...)` in strip mode, so unknown top-level keys are dropped,
not rejected. That makes the following additive and version-stable:

- New optional fields (`.optional()` / `.default(...)`) on the manifest, request
  spec, or a step. Old manifests omit them; the engine reads them when present.
- New JSONata helpers in the closed helper namespace. Strictly adds capability;
  old manifests are unaffected.
- A new step type added to the `zStep` discriminated union plus its branch in the
  runner. Old manifests never carry the new `type`, so they keep parsing and
  running identically.
- New `configSchema` JSON Schema keywords. `zConfigSchema` is `.passthrough()`,
  so unknown keywords already flow through to downstream consumers.

Additive means old manifests keep working on a new engine. The other direction,
a new manifest on an older engine, depends on the kind of addition:

- A new step type, or a new value for an enum such as `format` or `decompress`,
  fails `zManifest` on the older engine. The manifest is rejected as malformed.
- A new helper is unknown to the older engine's JSONata, so the expression that
  calls it throws when the pipeline runs.
- A new optional field is stripped by the older engine's schema, and the manifest
  runs without it. Nothing fails; the output is just wrong. This is the case
  `minEngineVersion` exists for.

### Minimum engine version

A manifest may declare `minEngineVersion`, a `MAJOR.MINOR.PATCH` engine release.
The engine exposes its own release as `ENGINE_VERSION` (equal to the package
`version`; `bun run bump` keeps them together) and rejects the manifest in
`zManifest` when it is older than the requirement. A manifest without it loads on
every engine that accepts its `apiVersion`. `loadManifest(raw)` returns `ok`,
`incompatible` (with the failed requirement) or `malformed` (with the issues), and
checks compatibility first, so a manifest written for a newer engine reads as
incompatible even when this engine cannot parse it.

The lowest value to declare is computed, not chosen. `ENGINE_FEATURES`
(`packages/dango/src/manifest/features.ts`) lists the surface added after the
field itself shipped (0.10.0): fields at any depth, enum values, step types and
helpers, each with the release that ships it. `requiredMinEngineVersion(manifest)`
returns the newest release among the ones the manifest uses. The manifests test
fails when a manifest declares less than that; it may declare more, for example
to require a release that fixed behaviour it relies on. An engine test walks the
schema and the helper registry and fails when they gain surface that is neither
in the 0.10.0 baseline nor in `ENGINE_FEATURES`.

Between releases, main carries the next minor release as a `-dev` prerelease
(`0.11.0-dev`), which counts as that release, so a feature added on main is dated
with the release it will ship in. It is the next minor, not the next patch: new
surface is a minor change, and a patch release cut from the release branch must
never satisfy a requirement for surface it does not have.

`catalog.json` copies the field into the manifest's entry, and
`checkManifestCompatibility({ apiVersion, minEngineVersion })` applies the same
rules as `zManifest`, so a host can skip an entry from the index without fetching
the file. The result says which requirement failed (`api-version` or
`engine-version`).

Engines before `0.10.0` do not know the field: they strip it and load the manifest.
Use `apiVersion` for a change those engines must not run.

### Incompatible changes DO bump `apiVersion`

A bump means authors set `apiVersion: 2` and the engine adds `2` to
`SUPPORTED_API_VERSIONS`. Required when:

- Removing or renaming an existing field, helper, or step type.
- Changing the semantics or default of an existing field or step (e.g. the
  `concurrency` default, `forEach` flattening behavior, what `acceptStatus` or
  `breakOn` mean).
- Making a currently-optional field required, or tightening a regex/enum so a
  previously-valid manifest fails to parse.
- Any change to runtime evaluation semantics (JSONata context shape, variant
  `when` resolution order) that alters existing manifests' output.

A bump is all-or-nothing: until the host's engine adds the new integer, every manifest carrying it fails to parse. `apiVersion: 1` manifests keep working on both old and new engines.

### Forward incompatibility (manifest newer than the engine)

`zManifest.parse` throws a `ZodError` (`unsupported apiVersion`) and `safeParse`
returns `{ success: false }`. A host that skips failed manifests silently drops
the source until it ships a newer engine. Hosts should report this as "update the
host", not as a malformed manifest. Authors should target the lowest `apiVersion`
that has the features they need.

## The free-form manifest `version` field

`zManifest` also has a required free-form `version` string (`z.string()`, no
semver or regex enforcement). It is registry/debug metadata only. The engine never
reads it: `ManifestRunner` exposes `id` and `name` getters but no `version` getter,
and nothing in the engine consumes `manifest.version`. It is not a compatibility
signal; `apiVersion` and `minEngineVersion` are what the engine enforces.

Each manifest's `version` is **independent and bumped per manifest**, only when
that manifest's own content changes — it is not tied to the npm package version,
and a package release must not bulk-bump it. `catalog.json` surfaces it per entry,
so a host can use it to detect that a specific manifest changed.

## Engine npm semver (the API)

Only exports from the package root (`packages/dango/src/index.ts`) are public.
The surface `1.0.0` is intended to freeze is `ManifestRunner`,
`ManifestRunnerOptions`, `FetchLike`, `Manifest`, `zManifest`,
`checkManifestCompatibility`, `ENGINE_VERSION`, and the output row schemas
(`zSearchRow`, `zSeasonRow`, `zEpisodeRow`, `zParseUrlOutput`, `zCommentRow`)
with their inferred types. Every other root export may change in a minor release.

Pre-1.0, a `0.MINOR` bump (`0.10.0` to `0.11.0`) may carry breaking changes and
`0.x.PATCH` carries fixes; a `^0.10.0` range stops before the next minor. Tag
breaking changes `**BREAKING:**` in `CHANGELOG.md`. After `1.0.0`, accepting a
newer manifest format (adding an integer to `SUPPORTED_API_VERSIONS`) is minor and
dropping an old one is major.

Deep imports (`@danmaku-anywhere/dango/dist/...`), anything marked `@internal`, names
prefixed `_`, and undocumented behavior are never public API. Do not import them.

The manifest format is the more stable of the two contracts and is versioned
independently by `apiVersion`. A v1 manifest is supported until a major engine
release drops it (announced via `SUPPORTED_API_VERSIONS` plus a changelog entry).

## Release procedure

Both published packages share one npm version and are released together on a
single `vX.Y.Z` tag. Per-manifest `version` fields are not part of this (see
above).

1. `bun run bump <version>` — sets the npm `version` of both `package.json`s and
   `ENGINE_VERSION` in `packages/dango/src/version.ts`, and regenerates
   `catalog.json`.
2. Move the `CHANGELOG.md` `[Unreleased]` entries into a dated `[X.Y.Z]` section.
3. `bun run check` — confirm the tree is green.
4. `git commit -am "chore: release vX.Y.Z"` and land it on `main` through a PR,
   or on a `release/*` branch for a patch release.
5. Fetch, then tag the commit that actually landed on `origin/main` (or the
   `release/*` branch), not a local one, and push only that tag:
   `git fetch origin && git tag -a vX.Y.Z -m vX.Y.Z <landed-sha> && git push origin vX.Y.Z`.
6. Start the next release on main: `bun run bump X.(Y+1).0-dev` and commit it as
   `chore: start vX.(Y+1).0 development`. Never tag a `-dev` version; the release
   workflow rejects any tag with a prerelease suffix.

Pushing the tag triggers `.github/workflows/release.yml`, which first fails if
the tagged commit is not on `main` or a `release/*` branch or the tag does not
match both `package.json` versions, then publishes both packages
to npm via OIDC trusted publishing (provenance is automatic; no `NPM_TOKEN`).
Prerequisites are a `release` GitHub environment and a trusted publisher on npm
for each package. GitHub runs the workflow from the tagged revision, so a tag on
a commit that predates the gate is not checked. After a partial publish, rerun
the workflow for the same tag; versions already on npm are skipped.

## Changelog

Mark every breaking change with a `**BREAKING:**` prefix. Call out `apiVersion`
changes as their own entries and state the resulting supported range, e.g.
`Added: manifest apiVersion 2 (engine now accepts 1-2)`.
