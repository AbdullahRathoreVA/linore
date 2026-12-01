import { api } from './live.ts';
import { alang } from './admin-i18n.ts';
import { esc, table } from './admin-ui.ts';
import type { Page } from './admin.ts';

type Prospect = { name: string; city: string; source: string; website: string };
type Lead = Prospect & { id: string; notes: string; stage: string };
const l = (en: string, fr: string) => alang() === 'fr' ? fr : en;
const path = '/api/admin/crm/leads';
const stages = () => [['new', l('New', 'Nouveau')], ['contacted', l('Contacted', 'Contacté')], ['quoted', l('Quote sent', 'Devis envoyé')], ['won', l('Won', 'Gagné')], ['closed', l('Closed', 'Clos')]];

export async function crmPage(owner: boolean): Promise<Page> {
  const title = l('Leads and quotes', 'Prospects et devis');
  if (!owner) return { title, html: `<section class="panel"><p>${l('Sign in as owner to open the shared CRM.', 'Connectez-vous en tant que propriétaire pour ouvrir le CRM partagé.')}</p><button class="btn ghost" data-account-signin>${l('Go to sign-in', 'Retour à la connexion')}</button></section>` };
  let leads: Lead[], cities: string[];
  try { ({ leads, cities } = await api<{ leads: Lead[]; cities: string[] }>(path)); }
  catch { return { title, html: `<p>${l('The shared CRM could not be loaded.', 'Le CRM partagé n’a pas pu être chargé.')}</p>` }; }
  const input = (name: string, label: string, type = 'text', required = false) => `<label class="f"><span>${label}</span><input name="${name}" type="${type}" maxlength="260"${required ? ' required' : ''}></label>`;
  return { title, html: `
  <div class="grid2"><section class="panel"><h2>${l('Lead finder', 'Recherche de prospects')}</h2>
  <form class="form" data-find><div class="cols"><label class="f"><span>${l('City', 'Ville')}</span><select name="city">${cities.map(c => `<option>${esc(c)}</option>`).join('')}<option value="">${l('Custom coordinates', 'Coordonnées personnalisées')}</option></select></label>
  <label class="f"><span>${l('Business type', 'Activité')}</span><select name="kind"><option value="tailor">${l('Tailors and dressmakers', 'Tailleurs et couturiers')}</option><option value="fabric">${l('Fabric shops', 'Magasins de tissus')}</option><option value="school">${l('Sewing and fashion schools', 'Écoles de couture et de mode')}</option></select></label>
  ${input('lat','Latitude')}${input('lon','Longitude')}</div><p><button class="btn">${l('Find businesses', 'Trouver des professionnels')}</button></p></form>
  <p><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a></p><div data-results aria-live="polite"></div></section>
  <section class="panel"><h2>${l('Add or edit a prospect', 'Ajouter ou modifier un prospect')}</h2><form class="form" data-lead-form>
  <input name="id" type="hidden"><div class="cols">${input('name',l('Business or contact name','Entreprise ou contact'),'text',true)}${input('city',l('City','Ville'))}${input('website',l('Website','Site web'),'url')}${input('source','Source')}
  <label class="f"><span>${l('Stage', 'Étape')}</span><select name="stage">${stages().map(([id, value]) => `<option value="${id}">${value}</option>`).join('')}</select></label></div>
  <label class="f"><span>${l('Notes and quote details', 'Notes et informations du devis')}</span><textarea name="notes" maxlength="1600" rows="4"></textarea></label><p><button class="btn">${l('Save lead', 'Enregistrer le prospect')}</button></p></form><p role="status" data-crm-status></p></section></div>
  <section class="panel"><h2>${l('Lead pipeline', 'Suivi des prospects')}</h2><div data-pipeline></div></section>
  `, bind: root => {
    const form = root.querySelector<HTMLFormElement>('[data-lead-form]')!, results = root.querySelector<HTMLElement>('[data-results]')!, status = root.querySelector<HTMLElement>('[data-crm-status]')!, pipeline = root.querySelector<HTMLElement>('[data-pipeline]')!;
    let candidates: Prospect[] = [];
    const draw = () => { pipeline.innerHTML = table([{ h: l('Name','Nom') }, { h: l('City','Ville') }, { h: l('Stage','Étape') }, { h: 'Source' }, { h: '' }], leads.map(x => [esc(x.name), esc(x.city), esc(stages().find(([k])=>k===x.stage)?.[1] || x.stage), esc(x.source), `<button type="button" class="btn ghost sm" data-edit="${esc(x.id)}">${l('Edit','Modifier')}</button> <button type="button" class="btn ghost sm" data-remove="${esc(x.id)}">${l('Remove','Supprimer')}</button>`]), l('No lead saved.', 'Aucun prospect enregistré.')); };
    const reload = async () => { leads = (await api<{ leads: Lead[] }>(path)).leads; draw(); };
    const fill = (x: Lead) => {
      for (const [k, v] of Object.entries(x)) {
        const control = form.elements.namedItem(k) as HTMLInputElement | null;
        if (control) control.value = v;
      }
      (form.elements.namedItem('name') as HTMLInputElement).focus();
    };
    draw();
    root.querySelector<HTMLFormElement>('[data-find]')!.addEventListener('submit', async e => {
      e.preventDefault();
      const f = e.currentTarget as HTMLFormElement, submit = f.querySelector('button')!;
      submit.disabled = true; results.textContent = l('Searching…','Recherche…');
      try {
        const params = new URLSearchParams([...new FormData(f)].map(([k,v]) => [k,String(v)]));
        candidates = (await api<{ candidates: Prospect[] }>('/api/admin/crm/search?' + params)).candidates;
        results.innerHTML = candidates.length ? '<ul>' + candidates.map((c, i) => `<li><b>${esc(c.name)}</b> · <a href="${esc(c.source)}" target="_blank" rel="noopener">${l('Map record','Fiche cartographique')}</a> <button class="btn ghost sm" type="button" data-use="${i}">${l('Review','Vérifier')}</button></li>`).join('') + '</ul>' : l('No matching business was found.', 'Aucun professionnel correspondant.');
      } catch (err) { results.textContent = (err as Error).message; }
      finally { submit.disabled = false; }
    });
    results.addEventListener('click', e => {
      const b = (e.target as Element).closest<HTMLButtonElement>('[data-use]');
      if (b) fill({ ...candidates[Number(b.dataset.use)], id: '', stage: 'new', notes: '' });
    });
    pipeline.addEventListener('click', async e => {
      const b = (e.target as Element).closest<HTMLButtonElement>('button');
      if (b?.dataset.edit) { const x = leads.find(v => v.id === b.dataset.edit); if (x) fill(x); }
      if (b?.dataset.remove && confirm(l('Remove this prospect?', 'Supprimer ce prospect ?'))) {
        try { await api(path + '/' + b.dataset.remove, { method: 'DELETE' }); await reload(); }
        catch (err) { status.textContent = (err as Error).message; }
      }
    });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      try { await api(path, { method: 'POST', body: Object.fromEntries(new FormData(form)) }); form.reset(); await reload(); status.textContent = l('Lead saved for review.', 'Prospect enregistré pour vérification.'); }
      catch (err) { status.textContent = (err as Error).message; }
    });
  } };
}

export function googleAds(): Page {
  return { title: 'Google Ads', html: `<section class="panel"><h2>Google Shopping</h2><p>${l('Use Merchant Center for free listings after the catalogue and business are verified. Paid Shopping and Search campaigns use a separate budget.', 'Utilisez Merchant Center pour les fiches gratuites après vérification du catalogue et de l’entreprise. Les campagnes Shopping et Recherche payantes ont un budget distinct.')}</p><p>${l('AdSense is for publishers who display ads on their site.', 'AdSense rémunère les éditeurs qui affichent des publicités sur leur site.')}</p><p><a href="https://support.google.com/merchants/answer/13889434" target="_blank" rel="noopener">Google Merchant Center</a> · <a href="https://support.google.com/google-ads/answer/10486536" target="_blank" rel="noopener">Google Ads</a></p></section>` };
}
