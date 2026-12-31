import { Logger, LogLevel } from "../../../utils/logger";
import { writerPool } from "../infrastructure/db/pool";
import { readArchiveState } from "./archiveSkip";

// À lancer uniquement après un parsing et un import complets réussis : retient
// les archives de législatures closes désormais en base (cf. archiveSkip.ts).
export async function main(): Promise<void> {
    const logger = new Logger(LogLevel.INFO);
    const { sources, current } = await readArchiveState();

    const imported = sources.filter(
        (s) => current !== null && s.legislature < current && s.hasFiles && s.downloaded && s.checksum
    );
    const { rowCount } = await writerPool.query(
        `UPDATE monitor_data_download m
         SET imported_checksum = i.checksum, imported_at = now()
         FROM unnest($1::int[], $2::text[]) AS i(source_id, checksum)
         WHERE m.source_id = i.source_id AND m.imported_checksum IS DISTINCT FROM i.checksum`,
        [imported.map((s) => s.sourceId), imported.map((s) => s.checksum)]
    );

    logger.success(`✓ ${rowCount ?? 0} archive(s) de législature close marquée(s) comme importée(s)`);
}

if (require.main === module) {
    main()
        .catch((error) => {
            console.error("[ERROR  ❌ ]:", error);
            process.exitCode = 1;
        })
        .finally(() => writerPool.end());
}
