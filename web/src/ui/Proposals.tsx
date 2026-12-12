import { RULE_BY_ID } from '../data/knowledge';
import { t } from '../i18n';
import { actions } from '../state/store';
import type { Proposal } from '../types';
import { toast } from './common';

export function ProposalCard({ p }: { p: Proposal }) {
  return (
    <div class="card rec">
      <div class="tiny accent" style={{ fontWeight: 700 }}>{p.source === 'weekly' ? t('WEEKLY REVIEW SUGGESTS') : t('COACH SUGGESTS')}</div>
      <div class="h3 mt8">{p.title}</div>
      <div class="sub mt8">{p.why}</div>
      {p.evidence?.length ? <div class="tiny mt8">{t('Why this works:')} {p.evidence.map((e) => RULE_BY_ID[e] ? t(RULE_BY_ID[e].text) : '').join(' ')}</div> : null}
      {p.status === 'pending' ? (
        <div class="row mt12">
          <button class="btn small grow" onClick={() => actions.decide(p.id, false)}>{t('Not now')}</button>
          <button class="btn small primary grow" onClick={() => { actions.decide(p.id, true); toast(t('Applied ✓')); }}>{t('Approve')}</button>
        </div>
      ) : <div class="tiny mt8">{p.status === 'approved' ? t('Approved ✓') : t('Dismissed')}</div>}
    </div>
  );
}
