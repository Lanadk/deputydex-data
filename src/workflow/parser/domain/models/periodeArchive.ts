/**
 * Période couverte par une archive d'acteurs « historique » (AMO30), qui contient
 * tous les mandats depuis la 11e législature : seul ce qui chevauche la période de
 * la législature est lu. Dates au format AAAA-MM-JJ.
 */
export interface PeriodeArchive {
    debut: string;
    fin: string;
}

/** Une borne absente est ouverte : un mandat sans date de fin est toujours en cours. */
export function chevauche(periode: PeriodeArchive, debut: string | null, fin: string | null): boolean {
    return (!debut || debut.slice(0, 10) <= periode.fin) && (!fin || fin.slice(0, 10) >= periode.debut);
}