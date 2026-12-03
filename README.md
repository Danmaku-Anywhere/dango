<div align="center">

<img src="assets/dango.svg" width="160" alt="A skewer of three dango: pink, cream and mint">

<h1>dango</h1>

<p>Declarative danmaku source manifests, run by one small engine.</p>

[![npm: dango](https://img.shields.io/npm/v/@danmaku-anywhere/dango?label=dango&color=f27aa0)](https://www.npmjs.com/package/@danmaku-anywhere/dango)
[![npm: dango-manifests](https://img.shields.io/npm/v/@danmaku-anywhere/dango-manifests?label=dango-manifests&color=9fe3d0)](https://www.npmjs.com/package/@danmaku-anywhere/dango-manifests)
[![CI](https://github.com/Danmaku-Anywhere/dango/actions/workflows/ci.yml/badge.svg)](https://github.com/Danmaku-Anywhere/dango/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-121a3d)](LICENSE)

</div>

A danmaku source is described by a JSON manifest that the engine interprets at runtime, so adding or fixing a source needs no per-source fetch code. dango powers the danmaku sources in [Danmaku Anywhere](https://github.com/Danmaku-Anywhere/danmaku-anywhere).

## How it works

A dango is a stack of items on a skewer. Each source is a stack of pipeline steps, and each stack produces one of three outputs:

- **Search results** for a title
- **An episode list** for a season
- **Danmaku comments** for an episode

## Usage

```bash
npm install @danmaku-anywhere/dango @danmaku-anywhere/dango-manifests
```

```ts
import { ManifestRunner, zManifest } from '@danmaku-anywhere/dango'
import bilibili from '@danmaku-anywhere/dango-manifests/manifests/bilibili.json' with { type: 'json' }

const runner = new ManifestRunner(zManifest.parse(bilibili))
const seasons = await runner.runSearch({ q: 'frieren' })
```

## Packages

| Package                                                         | Description                                                                                                                                |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| [`@danmaku-anywhere/dango`](packages/dango)                     | The engine. `ManifestRunner`, the manifest schema, the JSONata pipeline, http/proto/url-match. Library-shippable, no platform assumptions. |
| [`@danmaku-anywhere/dango-manifests`](packages/dango-manifests) | Built-in manifests (JSON) for the danmaku sources, plus fixtures and per-source tests.                                                     |

## Development

```bash
bun install
bun run build      # tsc emit for the engine
bun run check      # build + type-check + lint + format:check + test
```

bun is the package manager, runtime and test runner; `tsc` builds, oxlint lints and oxfmt formats. See [CLAUDE.md](CLAUDE.md) for the full contributor guide.

## License

[MIT](LICENSE)
