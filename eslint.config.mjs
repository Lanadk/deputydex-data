import { noLegislatureSnapshot, sqlProcessor } from './eslint/no-legislature-snapshot.mjs';

// SQL qui calcule. Le reste (sync, projections, cleanup) relève de l'import,
// où legislature_snapshot a sa place.
const computed = 'src/sql/scripts/**/{aggregations,enrichment,referentials}/**/*.sql';

// Recopie la colonne d'une table importée à l'autre, sans rien en déduire.
const copiesImportColumn = 'src/sql/scripts/acteurs/enrichment/acteurs_groupes.sql';

export default [
    { ignores: [copiesImportColumn] },
    { files: [computed], processor: sqlProcessor },
    {
        files: [`${computed}/*.js`],
        plugins: { data: { rules: { 'no-legislature-snapshot': noLegislatureSnapshot } } },
        rules: { 'data/no-legislature-snapshot': 'error' },
    },
];
