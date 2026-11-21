# ETS backend

AdonisJS API. Node 24 (`nvm use`), Postgres.

```sh
cp .env.example .env && node ace generate:key   # then fill in the DB settings
npm install
npm run db:reset   # fresh database with sample data
npm run dev
npm test           # needs an ets_test database: createdb ets_test
```

Open the frontend at http://al-hazam.localhost:5173. Every seeded login uses `Password@123`:
`admin@`, `manager@`, `data-entry@` and `viewer@al-hazam.test` (or `@demo.test`).

## Things to remember

- Tenant scoping is automatic for models extending `BaseTenantModel`, except bulk
  `Model.query().update()/.delete()` and `.pojo()`. Wrap `OR`s in a sub-where.
- `shared/` is the contract with the frontend. After changing it, run `npm run sync:shared` in
  the frontend.
- Passport, CNIC, phone numbers and uploaded documents are encrypted with `APP_KEY`. Losing the
  key means losing that data, so back it up separately.
- Companies are created on the frontend's `/platform` page with `PLATFORM_ADMIN_KEY`.
- Deploying: `deploy/README.md`.
