/**
 * Période couverte par une archive d'acteurs « historique » (AMO30), qui contient
 * tous les mandats depuis la 11e législature : seul ce qui chevauche la période de
 * la législature est lu. Dates au format AAAA-MM-JJ.
 */
export interface ArchivePeriod {
    start: string;
    end: string;
}

/** Une borne absente est ouverte : un mandat sans date de fin est toujours en cours. */
export function overlaps(period: ArchivePeriod, start: string | null, end: string | null): boolean {
    return (!start || start.slice(0, 10) <= period.end) && (!end || end.slice(0, 10) >= period.start);
}