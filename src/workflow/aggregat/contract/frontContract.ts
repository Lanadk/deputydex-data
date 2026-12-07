import { Pool, PoolClient } from "pg";
import { runSqlFile, SqlExecutor } from "../../_common/infrastructure/db/sqlRunner";
import { ViewEntry } from "../registry";

// ==============================================================================
// CONTRAT DE DONNÉES AVEC LE FRONT (deputydex-data#60)
// ==============================================================================
// Le front lit les vues agg_* / mv_* en SQL brut ($queryRaw) : elles ne sont pas
// dans schema.prisma, donc renommer une colonne ou changer son type ne casse ni
// la CI data ni le build front. front-views.contract.json liste, pour chaque vue
// lue par le front, les colonnes qu'il lit et leur type Postgres (format_type).
// frontContract.it.spec.ts recrée toutes les vues depuis leur .sql et échoue si
// une colonne du contrat manque ou a changé de type. Les colonnes en plus sont
// libres. Voir aggregat/repo.md > "Contrat avec le front".
// ==============================================================================

/** Vue → colonne → type Postgres, tel que renvoyé par format_type(type, NULL). */
export type ViewColumns = Record<string, Record<string, string>>;

/** Colonnes et types des vues matérialisées `viewNames` visibles dans le search_path. */
export async function readViewColumns(executor: SqlExecutor, viewNames: readonly string[]): Promise<ViewColumns> {
    const { rows } = await executor.query<{ view_name: string; column_name: string; column_type: string }>(
        // Type sans modificateur (varchar(50) → character varying) : élargir une
        // longueur ou une précision ne change rien pour le front.
        `SELECT c.relname AS view_name, a.attname AS column_name, format_type(a.atttypid, NULL) AS column_type
         FROM pg_class c
         JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
         WHERE c.relkind = 'm' AND c.relname = ANY($1::text[]) AND pg_table_is_visible(c.oid)
         ORDER BY c.relname, a.attnum`,
        [viewNames]
    );
    const columns: ViewColumns = {};
    for (const row of rows) {
        (columns[row.view_name] ??= {})[row.column_name] = row.column_type;
    }
    return columns;
}

/**
 * Crée toutes les vues du registre depuis leur .sql actuel, dans l'ordre du
 * registre, dans un schéma jetable placé en tête du search_path, appelle `use`,
 * puis annule tout (ROLLBACK). Les vues existantes de `public`, éventuellement en
 * retard sur leur .sql, ne sont ni lues ni modifiées.
 *
 * Le schéma jetable contient une copie VIDE de chaque table de `public` : les
 * vues sont créées sans données (en quelques secondes au lieu de minutes sur une
 * base remplie). Le type des colonnes d'une vue ne dépend que de sa requête.
 */
export async function withFreshViews<T>(
    pool: Pool,
    registry: Record<string, ViewEntry>,
    use: (client: PoolClient) => Promise<T>
): Promise<T> {
    const schema = `contract_${process.pid}_${Date.now()}`;
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await client.query(`CREATE SCHEMA ${schema}`);
        const { rows: tables } = await client.query<{ name: string }>(
            "SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public'"
        );
        for (const { name } of tables) {
            await client.query(`CREATE TABLE ${schema}.${quoteIdent(name)} (LIKE public.${quoteIdent(name)})`);
        }
        await client.query(`SET LOCAL search_path = ${schema}, public`);
        for (const { sqlPath } of Object.values(registry)) {
            await runSqlFile(client, sqlPath);
        }
        return await use(client);
    } finally {
        await client.query("ROLLBACK");
        client.release();
    }
}

const quoteIdent = (name: string) => `"${name.replace(/"/g, '""')}"`;

/** Écarts entre le contrat et les vues en base, en français ; vide si le contrat est respecté. */
export function contractViolations(contract: ViewColumns, actual: ViewColumns): string[] {
    const violations: string[] = [];
    for (const [viewName, expectedColumns] of Object.entries(contract)) {
        const actualColumns = actual[viewName];
        if (!actualColumns) {
            violations.push(`${viewName} : vue absente`);
            continue;
        }
        for (const [column, expectedType] of Object.entries(expectedColumns)) {
            const actualType = actualColumns[column];
            if (actualType === undefined) {
                violations.push(`${viewName}.${column} : colonne absente (attendue en ${expectedType})`);
            } else if (actualType !== expectedType) {
                violations.push(`${viewName}.${column} : type ${actualType}, le front attend ${expectedType}`);
            }
        }
    }
    return violations;
}
