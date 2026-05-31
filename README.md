# realdigit-shared

Internal shared tooling for realdigit Deno projects, published to JSR under the
`@realdigit` scope. A Deno **workspace** monorepo — each package is versioned
and published independently.

## Packages

| Package | JSR | Purpose |
|---------|-----|---------|
| [`packages/db`](./packages/db) | `@realdigit/db` | Postgres migration runner + connection helper |

_Planned: `@realdigit/test-reporting`, `@realdigit/deploy` (TBD — extract from existing repos)._

## Develop

```bash
deno task check        # fmt check + lint + typecheck (all members)
deno task publish:dry  # validate JSR publishing locally
```

## Release

Publishing is automated via GitHub Actions on a version tag (JSR OIDC, no
tokens). Bump a package's `version` in its `deno.json`, then:

```bash
git tag db-v0.1.0 && git push --tags
```

(One-time: create the `@realdigit` scope on [jsr.io](https://jsr.io) and link
each package to this repo.)
