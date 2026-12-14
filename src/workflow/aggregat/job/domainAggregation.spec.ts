jest.mock('../../_common/infrastructure/db/pool', () => ({ writerPool: {} }));

import * as fs from 'fs';
import * as path from 'path';
import { aggregationScriptsDir, aggregationSteps } from './domainAggregation';
import { VIEWS as REUNIONS_VIEWS } from './reunions/aggregation-oneshot';
import { VIEWS as DEBATS_VIEWS } from './debats/aggregation-oneshot';
import { VIEWS as SCRUTINS_VIEWS } from './scrutins/aggregation-oneshot';
import { VIEWS as PRESENCE_VIEWS } from './presence/aggregation-oneshot';
import { VIEWS as REMUNERATION_VIEWS } from './remuneration/aggregation-oneshot';
import { VIEWS as SCORE_VIEWS } from './score/aggregation-oneshot';

describe('aggregationSteps', () => {
    it('create : une étape createView par vue, avec le .sql du domaine, dans l\'ordre donné', () => {
        expect(aggregationSteps('create', 'presence', ['a', 'b'])).toEqual([
            { kind: 'createView', label: '[CREATE] a', viewName: 'a', path: path.join(aggregationScriptsDir('presence'), 'a.sql') },
            { kind: 'createView', label: '[CREATE] b', viewName: 'b', path: path.join(aggregationScriptsDir('presence'), 'b.sql') },
        ]);
    });

    it('refresh : une étape refreshView par vue, dans l\'ordre donné', () => {
        expect(aggregationSteps('refresh', 'presence', ['a', 'b'])).toEqual([
            { kind: 'refreshView', label: '[REFRESH] a', viewName: 'a' },
            { kind: 'refreshView', label: '[REFRESH] b', viewName: 'b' },
        ]);
    });
});

describe('domaines de la présence', () => {
    it.each([
        ['reunions', REUNIONS_VIEWS],
        ['debats', DEBATS_VIEWS],
        ['scrutins', SCRUTINS_VIEWS],
        ['presence', PRESENCE_VIEWS],
    ])('chaque vue du domaine %s a son fichier .sql', (domain, views) => {
        for (const view of views) {
            expect(fs.existsSync(path.join(aggregationScriptsDir(domain), `${view}.sql`))).toBe(true);
        }
    });

    it('la vue journalière est créée avant les vues qui l\'agrègent', () => {
        expect(PRESENCE_VIEWS[0]).toBe('mv_deputes_presence_jour');
    });
});

describe('domaine remuneration', () => {
    it('chaque vue a son fichier .sql', () => {
        for (const view of REMUNERATION_VIEWS) {
            expect(fs.existsSync(path.join(aggregationScriptsDir('remuneration'), `${view}.sql`))).toBe(true);
        }
    });

    it('chaque vue est créée après celles qu\'elle lit', () => {
        const rang = (v: string) => REMUNERATION_VIEWS.indexOf(v);
        const premiere = rang('mv_deputes_scrutins_solennels_sessions');
        for (const v of REMUNERATION_VIEWS.filter((x) => x !== 'mv_deputes_scrutins_solennels_sessions')) {
            expect(premiere).toBeLessThan(rang(v));
        }
        const lecteursDuJour = [
            'agg_deputes_remuneration_mensuelle', 'agg_deputes_remuneration_sessions', 'agg_deputes_remuneration',
            'agg_groupes_remuneration', 'agg_assemblee_remuneration',
        ];
        for (const v of lecteursDuJour) {
            expect(rang('mv_deputes_remuneration_jour')).toBeLessThan(rang(v));
        }
        expect(rang('agg_deputes_remuneration_sessions')).toBeLessThan(rang('agg_assemblee_remuneration_sessions'));
        expect(rang('agg_deputes_remuneration')).toBeLessThan(rang('agg_assemblee_remuneration'));
    });
});

describe('domaine score', () => {
    it('chaque vue a son fichier .sql', () => {
        for (const view of SCORE_VIEWS) {
            expect(fs.existsSync(path.join(aggregationScriptsDir('score'), `${view}.sql`))).toBe(true);
        }
    });

    it('chaque vue est créée après celles qu\'elle lit', () => {
        expect(SCORE_VIEWS).toEqual([
            'mv_deputes_score_valeurs',
            'agg_deputes_score_themes',
            'agg_deputes_score',
            'agg_groupes_score_themes',
            'agg_groupes_score',
        ]);
    });
});
