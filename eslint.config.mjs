import { noLegislatureSnapshot, sqlProcessor } from './eslint/no-legislature-snapshot.mjs';

// SQL qui calcule. Le reste (sync, projections, cleanup) relève de l'import,
// où legislature_snapshot a sa place.
const computed = 'src/sql/scripts/**/{aggregations,enrichment,referentials}/**/*.sql';

// Recopient la colonne d'une table importée à l'autre, sans rien en déduire.
const copyImportColumn = [
    'src/sql/scripts/acteurs/enrichment/acteurs_groupes.sql',
    'src/sql/scripts/scrutins/enrichment/scrutins_groupes_sans_nom.sql',
];

export default [
    { ignores: copyImportColumn },
    { files: [computed], processor: sqlProcessor },
    {
        files: [`${computed}/*.js`],
        plugins: { data: { rules: { 'no-legislature-snapshot': noLegislatureSnapshot } } },
        rules: { 'data/no-legislature-snapshot': 'error' },
    },
];
