bun packages/actions/clients-document.ts
bun packages/format/schema.ts
bun scripts/action-schema.ts --base "$1"
bun scripts/check-boundaries-api.ts --write-api-reports
