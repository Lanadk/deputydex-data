/** Ce que le bilan lit du suivi d'une source (table monitor_data_download). */
export interface MonitoredDownload {
    fileName: string | null;
    lastDownloadAt: Date | null; // date de la dernière tentative, réussie ou non
    source: { domain: { code: string }; legislature: { number: number } };
}

export interface UpdateSummary {
    level: "success" | "warn";
    message: string;
}

/**
 * Dernière ligne de l'update. Un téléchargement en échec n'arrête pas l'update :
 * sans ce bilan, un run sans aucune donnée nouvelle se terminait comme un succès.
 */
export function buildUpdateSummary(
    durationSeconds: number,
    startedAt: Date,
    failed: MonitoredDownload[],
    downloaded: MonitoredDownload[]
): UpdateSummary {
    // Le suivi garde l'état de chaque source d'un run à l'autre : seules les
    // tentatives de ce run comptent.
    const isFromThisRun = (d: MonitoredDownload) => d.lastDownloadAt !== null && d.lastDownloadAt >= startedAt;
    const failedNow = failed.filter(isFromThisRun);
    const downloadedNow = downloaded.filter(isFromThisRun);

    if (failedNow.length === 0) {
        return { level: "success", message: `🎉 Update completed in ${durationSeconds}s` };
    }

    const files = failedNow
        .map(d => `${d.fileName ?? "fichier inconnu"} (${d.source.domain.code}, L${d.source.legislature.number})`)
        .join(", ");
    const outcome =
        downloadedNow.length === 0
            ? "AUCUNE donnée nouvelle"
            : `données partielles, ${downloadedNow.length} fichier(s) à jour`;

    return {
        level: "warn",
        message:
            `Update completed in ${durationSeconds}s — ${outcome} : ${failedNow.length} téléchargement(s) en échec, ` +
            `données de la dernière collecte réussie conservées : ${files}`,
    };
}
