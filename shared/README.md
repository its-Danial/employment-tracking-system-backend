# shared

The API contract shared with the frontend: constants (permissions, statuses) and the types of
what the API sends and receives. The frontend copies this folder with `npm run sync:shared`.

Rules, so the files work in both projects unchanged:

- No imports from outside this folder (no Adonis, Lucid, Vue...). Enforced by `tests/unit/shared.spec.ts`.
- Relative imports use the `.js` extension, e.g. `import { ObjectValues } from './utils.js'`.
- Only plain TypeScript: `as const` objects, types and interfaces.
