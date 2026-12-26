import { noLegislatureSnapshot, sqlProcessor } from './eslint/no-legislature-snapshot.mjs';

// SQL qui calcule. Le reste (sync, projections, cleanup) relève de l'import,
// où legislature_snapshot a sa place.
const computed = 'src/sql/scripts/**/{aggregations,enrichment,referentials}/**/*.sql';

export default [
    { files: [computed], processor: sqlProcessor },
    {
        files: [`${computed}/*.js`],
        plugins: { data: { rules: { 'no-legislature-snapshot': noLegislatureSnapshot } } },
        rules: { 'data/no-legislature-snapshot': 'error' },
    },
];
