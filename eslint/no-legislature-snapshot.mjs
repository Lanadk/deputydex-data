// `legislature_snapshot` dit dans quelle archive de l'AN une ligne a été trouvée,
// pas à quelle législature elle appartient.

// Commentaires SQL remplacés par des espaces : positions conservées, chaînes intactes.
const maskComments = (sql) =>
    sql.replace(/('(?:[^']|'')*')|--[^\n]*|\/\*[\s\S]*?\*\//g, (match, string) =>
        string ?? match.replace(/[^\n]/g, ' '));

const position = (text, index) => {
    const lines = text.slice(0, index).split('\n');
    return { line: lines.length, column: lines.at(-1).length };
};

// ESLint ne lit pas le SQL : chaque fichier est présenté comme un commentaire JS,
// que la règle rouvre.
export const sqlProcessor = {
    meta: { name: 'sql' },
    preprocess: (text) => [{ text: `/*${text.replaceAll('*/', '* ')}*/`, filename: 'sql.js' }],
    postprocess: (messages) => messages.flat(),
    supportsAutofix: false,
};

export const noLegislatureSnapshot = {
    meta: {
        type: 'problem',
        docs: { description: 'Interdit legislature_snapshot dans les calculs (vues, enrichissement, référentiels)' },
        schema: [],
        messages: {
            forbidden:
                'legislature_snapshot est un champ technique d\'import (archive où la ligne a été trouvée), ' +
                'pas la législature de la donnée. Utiliser une législature métier.',
        },
    },
    create: (context) => ({
        Program() {
            const sql = maskComments(context.sourceCode.text.slice(2, -2));

            for (const { 0: name, index } of sql.matchAll(/legislature_snapshot/gi)) {
                context.report({
                    loc: { start: position(sql, index), end: position(sql, index + name.length) },
                    messageId: 'forbidden',
                });
            }
        },
    }),
};
