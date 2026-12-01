import { designAsset, emptyDesign, FASHION_KINDS, type Design, type DesignColour, type DesignPhoto, type DesignRecord } from '../core/design.ts';
import { api } from './live.ts';
import { esc } from './admin-ui.ts';
import { alang } from './admin-i18n.ts';
import type { Page } from './admin.ts';

type State = { record: DesignRecord; photos: DesignPhoto[]; generation: boolean; jobs: { state: string; variant: string; kind: string; source: string }[] };
const endpoint = '/api/admin/designs';
const loc = (en: string, fr: string) => alang() === 'fr' ? fr : en;
const labels = () => ({
  source: loc('Original group photo', 'Photo de groupe originale'), original: loc('Genuine fabric photograph', 'Photo réelle du tissu'),
  fabric: loc('Professional fabric preview', 'Aperçu du tissu en studio'), detail: loc('Detail and drape', 'Détail et tombé'),
  model: loc('French fashion model', 'Mannequin, style français'), alternative: loc('Alternative garment', 'Autre création couture'),
  hybrid: loc('Fabric and model together', 'Tissu et mannequin ensemble'),
});
const photoTypes = 'image/jpeg,image/png,image/webp';
const errorText = (e: unknown) => e instanceof Error ? e.message : String(e);
export async function designsPage(): Promise<Page> {
  const { designs } = await api<{ designs: DesignRecord[] }>(endpoint).catch(() => ({ designs: [] }));
  return { title: loc('Fabric designs', 'Modèles de tissus'), html: `<p><a class="btn" href="#/product/new">${loc('Add fabric', 'Ajouter un tissu')}</a></p><section class="panel"><div class="design-list">${designs.map(d => `
  <a href="#/design/${d.id}"><b>${esc(d.draft.name || loc('Untitled draft', 'Brouillon sans titre'))}</b><span>${esc(d.reference)} · ${d.draft.colours.length} · ${d.published ? loc('Published', 'Publié') : loc('Private draft', 'Brouillon privé')}</span></a>`).join('') || loc('No fabric draft yet.', 'Aucun brouillon pour le moment.')}</div></section>` };
}

export async function designInventory() {
  const { designs } = await api<{ designs: DesignRecord[] }>(endpoint).catch(() => ({ designs: [] }));
  if (!designs.length) return '';
  return `<section class="panel"><h2>${loc('Shared fabric designs', 'Modèles de tissus partagés')}</h2>
  <p>${loc('Shared designs stay separate from demo rolls until verified stock is recorded.', 'Les modèles partagés restent distincts des rouleaux de démonstration jusqu’à la saisie du stock vérifié.')}</p>
  <div class="design-list">${designs.map(d => `<a href="#/design/${d.id}"><b>${esc(d.draft.name || d.reference)}</b><div class="design-stock-colours">${d.draft.colours.map(c => `<span>${c.original ? `<img src="${designAsset(c.original, true)}" alt="" width="44" height="44" loading="lazy">` : ''}${esc(c.name)}</span>`).join('')}</div></a>`).join('')}</div></section>`;
}
const currentLang = () => alang() === 'fr' ? 'fr' : 'en';
export async function designEditor(id: string): Promise<Page> {
  const state = id ? await api<State>(endpoint + '/' + id) : null;
  const d = state?.record.draft || emptyDesign();
  const field = (name: string, label: string, value: string | number | null, input = 'text', extra = '') =>
    `<label class="f"><span>${label}</span><input type="${input}" name="${name}" value="${esc(value ?? '')}" ${extra}></label>`;
  const unit = (name: string, label: string, value: string) => `<label class="f"><span>${label}</span><select name="${name}"><option value="">—</option><option value="m"${value === 'm' ? ' selected' : ''}>${loc('Per metre', 'Au mètre')}</option><option value="piece"${value === 'piece' ? ' selected' : ''}>${loc('Per piece', 'À la pièce')}</option></select></label>`;
  const path = endpoint + '/' + id;
  const season = [['spring', loc('Spring', 'Printemps')], ['summer', loc('Summer', 'Été')], ['autumn', loc('Autumn', 'Automne')], ['winter', loc('Winter', 'Hiver')]];
  const options = await api<{ designs: DesignRecord[] }>(endpoint).then(x => x.designs.map(r => r.draft)).catch(() => []);
  const datalist = (name: 'type' | 'material', known: string[]) => `<datalist id="design-${name}">${[...new Set([...known, ...options.map(o => o[name]).filter(Boolean)])].map(x => `<option value="${esc(x)}"></option>`).join('')}</datalist>`;
  const fr = currentLang() === 'fr';
  const knownTypes = fr ? ['Popeline', 'Satin', 'Crêpe', 'Jersey', 'Voile'] : ['Poplin', 'Satin', 'Crêpe', 'Jersey', 'Voile'];
  const knownMaterials = fr ? ['Coton', 'Lin', 'Viscose', 'Soie', 'Laine', 'Polyester'] : ['Cotton', 'Linen', 'Viscose', 'Silk', 'Wool', 'Polyester'];
  const privateURL = (asset: string) => designAsset(asset, true);
  const controls = state && `<a class="btn ghost" href="/${currentLang()}/${fr ? 'tissu' : 'fabric'}/?preview=${id}" target="_blank" rel="noopener">${loc('Preview store', 'Aperçu boutique')}</a><button type="button" class="btn ghost" data-lookbook>${loc('Publish photo collection only', 'Publier uniquement les photos')}</button><button type="button" class="btn" data-publish>${loc('Publish product', 'Publier le produit')}</button>${state.record.published ? `<button type="button" class="btn ghost" data-unpublish>${loc('Unpublish', 'Retirer de la boutique')}</button>` : ''}`;
  return { title: id ? loc('Edit fabric', 'Modifier le tissu') : loc('Add product', 'Ajouter un produit'), html: `
  <p><a href="#/designs">${loc('All fabric designs', 'Tous les modèles')}</a>${state ? ' · ' + esc(state.record.reference) : ''}</p>
  <form class="panel form fashion-form" data-design>
  <div class="cols">${field('name', loc('Item name', 'Nom du produit'), d.name)}${field('type', loc('Fabric type', 'Type de tissu'), d.type, 'text', 'list="design-type"')}${datalist('type', knownTypes)}
  ${field('material', loc('Material', 'Matière'), d.material, 'text', 'list="design-material"')}${datalist('material', knownMaterials)}${field('widthCm', loc('Width (cm)', 'Laize (cm)'), d.widthCm, 'number', 'min="1" max="600"')}
  ${field('cost', loc('Purchase price (€), private', 'Prix d’achat (€), privé'), d.costMinor == null ? '' : d.costMinor / 100, 'number', 'min="0" step="0.01"')}
  ${field('price', loc('Selling price (€)', 'Prix de vente (€)'), d.priceMinor === null ? '' : d.priceMinor / 100, 'number', 'min="0" step="0.01"')}
  ${unit('buyUnit', loc('Purchase unit', 'Unité d’achat'), d.buyUnit)}${unit('sellUnit', loc('Selling unit', 'Unité de vente'), d.sellUnit)}
  ${field('pieceCm', loc('Piece length (cm)', 'Longueur de la pièce (cm)'), d.pieceCm, 'number', 'min="1"')}
  ${field('composition', loc('Confirmed fibre percentages (e.g. 100% cotton)', 'Composition confirmée (ex. 100 % coton)'), d.composition)}</div>
  <label class="f"><span>${loc('Short description', 'Description courte')}</span><textarea name="description" rows="3" maxlength="800">${esc(d.description)}</textarea></label>
  <fieldset class="fashion-season"><legend>${loc('Season', 'Saison')}</legend>${season.map(([k, n]) => `<label><input type="checkbox" name="season" value="${k}"${d.seasons.includes(k) ? ' checked' : ''}> ${n}</label>`).join('')}</fieldset>
  ${field('care', loc('Verified care instructions', 'Conseils d’entretien confirmés'), d.care, 'text', 'maxlength="220"')}
  <details><summary>${loc('Advanced details', 'Détails avancés')}</summary>${field('designNo', loc('Supplier design number, private', 'Référence de dessin du fournisseur, privée'), d.designNo)}</details>
  <h2>${loc('Fabric photographs and colours', 'Photos du tissu et coloris')}</h2>
  <label class="fashion-upload"><b>${loc('Upload fabric photographs', 'Ajouter des photos du tissu')}</b><span>${loc('Single fabric or multiple colourways in one photo', 'Un tissu ou plusieurs coloris sur une photo')}</span><input name="group" type="file" accept="${photoTypes}"></label>
  <div data-source>${d.sources && d.sources.length > 1 ? `<p>${d.sources.length} ${loc('original source photographs retained', 'photos sources originales conservées')}</p>` : ''}${d.source ? `<img class="fashion-source" src="${privateURL(d.source)}" alt="${labels().source}">` : ''}</div>
  <div class="actions"><label>${loc('Number of rows', 'Nombre de rangées')} <input class="with-number" name="count" type="number" min="2" max="12" value="5"></label><button class="btn ghost" type="button" data-split>${loc('Suggest colourway crops', 'Proposer les recadrages')}</button><button class="btn ghost" type="button" data-add>${loc('Add colourway', 'Ajouter un coloris')}</button></div>
  <div data-colours></div><p class="flash" role="status" data-status></p><p class="actions"><button class="btn">${loc('Save private draft', 'Enregistrer le brouillon privé')}</button>${controls || ''}</p></form>
  ${state ? `<section class="panel fashion-studio"><h2>AI Fashion Studio</h2><p>${loc('Review visualizations beside the original. Fabric is sold unstitched.', 'Vérifiez les inspirations à côté du tissu original. Le tissu est vendu non confectionné.')}</p>
  <p><b>${state.generation ? loc('Reference-image generation enabled', 'Génération d’après la photo activée') : loc('Generation requires owner configuration. You can upload inspiration manually.', 'La génération doit être configurée par le propriétaire. Vous pouvez ajouter une inspiration manuellement.')}</b></p>
  <div data-gallery></div>${state.jobs.some(j => j.state === 'generating') ? `<p><button class="btn ghost sm" type="button" data-refresh-jobs>${loc('Refresh image status','Actualiser l’état des images')}</button></p>` : ''}<p class="flash" role="status" data-gallery-status></p></section>` : ''}
  `, bind: root => {
    type Entry = DesignColour & { photo?: File | Blob; url?: string; crop?: [number, number] };
    const form = root.querySelector<HTMLFormElement>('[data-design]')!, wrap = root.querySelector<HTMLElement>('[data-colours]')!;
    const msg = root.querySelector<HTMLElement>('[data-status]')!, group = form.elements.namedItem('group') as HTMLInputElement;
    let entries: Entry[] = d.colours.map(c => ({ ...c })), sourceUrl = d.source ? privateURL(d.source) : '', busy = false;
    const feedback = (status: string) => { msg.textContent = status; };
    const title = loc('Colour name', 'Nom du coloris'), code = loc('Supplier colour number, private', 'Numéro de coloris du fournisseur, privé');
    const draw = () => {
      wrap.innerHTML = entries.map((c, i) => `<section class="fashion-colour" data-row="${i}">
        ${c.url || c.original ? `<img src="${esc(c.url || privateURL(c.original))}" alt="">` : ''}
        <div class="cols">${field('colour', title, c.name)}${field('colourNo', code, c.colourNo)}${field('variantGroup', loc('Print group', 'Motif'), c.group || '')}
        <label class="f"><span>${labels().original}</span><input type="file" name="variantPhoto" accept="${photoTypes}"></label>
        ${c.crop ? field('top', loc('Crop top (%)', 'Haut du cadre (%)'), c.crop[0], 'number', 'min="0" max="99"') + field('bottom', loc('Crop bottom (%)', 'Bas du cadre (%)'), c.crop[1], 'number', 'min="1" max="100"') : ''}</div>
        <p class="actions"><button type="button" class="btn ghost sm" data-move="-1" aria-label="${loc('Move up', 'Monter')}" ${i === 0 ? 'disabled' : ''}>↑</button><button type="button" class="btn ghost sm" data-move="1" aria-label="${loc('Move down', 'Descendre')}" ${i === entries.length - 1 ? 'disabled' : ''}>↓</button><button type="button" class="btn ghost sm" data-remove>${loc('Remove colourway', 'Retirer le coloris')}</button></p></section>`).join('');
    };
    const imageOf = async (url: string) => { const image = new Image(); image.src = url; await image.decode(); return image; };
    async function crop(url: string, top = 0, bottom = 100) {
      if (!(top >= 0 && bottom <= 100 && top < bottom)) throw Error(loc('Check the crop boundaries.', 'Vérifiez les limites du recadrage.'));
      const im = await imageOf(url), h = Math.round(im.naturalHeight * (bottom - top) / 100), width = im.naturalWidth;
      const ratio = Math.min(1, 512 / Math.max(h, width)), out = document.createElement('canvas');
      out.width = Math.max(1, Math.round(width * ratio)); out.height = Math.max(1, Math.round(h * ratio));
      out.getContext('2d')!.drawImage(im, 0, Math.round(im.naturalHeight * top / 100), width, h, 0, 0, out.width, out.height);
      return await new Promise<Blob>((resolve, reject) => out.toBlob(b => b ? resolve(b) : reject(Error('Image encoding failed')), 'image/jpeg', 0.91));
    }
    const setPreview = (c: Entry, blob: Blob) => { if (c.url?.startsWith('blob:')) URL.revokeObjectURL(c.url); c.photo = blob; c.url = URL.createObjectURL(blob); };
    draw();
    group.addEventListener('change', () => {
      if (!group.files?.[0]) return;
      if (sourceUrl.startsWith('blob:')) URL.revokeObjectURL(sourceUrl);
      sourceUrl = URL.createObjectURL(group.files[0]);
      root.querySelector('[data-source]')!.innerHTML = `<img class="fashion-source" src="${sourceUrl}" alt="${labels().source}">`;
    });
    root.querySelector('[data-add]')!.addEventListener('click', () => {
      if (entries.length >= 64) return;
      entries.push({ id: crypto.randomUUID(), name: '', colourNo: '', original: '' }); draw();
    });
    wrap.addEventListener('input', e => {
      const elm = e.target as HTMLInputElement, c = entries[Number(elm.closest<HTMLElement>('[data-row]')?.dataset.row)];
      if (!c) return;
      if (elm.name === 'colour') c.name = elm.value;
      if (elm.name === 'colourNo') c.colourNo = elm.value;
      if (elm.name === 'variantGroup') c.group = elm.value;
    });
    wrap.addEventListener('change', async e => {
      const elm = e.target as HTMLInputElement, c = entries[Number(elm.closest<HTMLElement>('[data-row]')?.dataset.row)];
      if (!c) return;
      try {
        if (elm.name === 'variantPhoto' && elm.files?.[0]) {
          const url = URL.createObjectURL(elm.files[0]);
          try { setPreview(c, await crop(url)); c.crop = undefined; } finally { URL.revokeObjectURL(url); }
          draw();
        }
        if (c.crop && (elm.name === 'top' || elm.name === 'bottom')) {
          c.crop[elm.name === 'top' ? 0 : 1] = elm.valueAsNumber;
          setPreview(c, await crop(sourceUrl, ...c.crop)); draw();
        }
      } catch (e) { feedback(errorText(e)); }
    });
    wrap.addEventListener('click', e => {
      const button = (e.target as HTMLElement).closest<HTMLButtonElement>('button'), i = Number(button?.closest<HTMLElement>('[data-row]')?.dataset.row);
      if (!button || !Number.isFinite(i)) return;
      if ('remove' in button.dataset) { const old = entries.splice(i, 1)[0]; if (old.url?.startsWith('blob:')) URL.revokeObjectURL(old.url); }
      if (button.dataset.move) { const next = i + Number(button.dataset.move); [entries[i], entries[next]] = [entries[next], entries[i]]; }
      draw();
    });
    root.querySelector('[data-split]')!.addEventListener('click', async () => {
      if (!sourceUrl) return feedback(loc('Upload a group photo first.', 'Ajoutez d’abord une photo de groupe.'));
      if (entries.length && !confirm(loc('Replace the current colourways in this draft?', 'Remplacer les coloris de ce brouillon ?'))) return;
      const count = Math.max(2, Math.min(12, Math.round(Number((form.elements.namedItem('count') as HTMLInputElement).value) || 5)));
      try {
        const next: Entry[] = [];
        for (let i = 0; i < count; i++) {
          const zone: [number, number] = [Math.round(i * 100 / count), Math.round((i + 1) * 100 / count)];
          const c: Entry = { id: crypto.randomUUID(), name: '', colourNo: '', original: '', crop: zone };
          setPreview(c, await crop(sourceUrl, ...zone)); next.push(c);
        }
        for (const c of entries) if (c.url?.startsWith('blob:')) URL.revokeObjectURL(c.url);
        entries = next; draw(); feedback(loc('Check each crop and confirm its colour name.', 'Vérifiez chaque recadrage et confirmez son nom.'));
      } catch (e) { feedback(errorText(e)); }
    });
    async function upload(base: string, file: Blob, kind: string, variant = '') {
      const res = await fetch(base + '/photos?' + new URLSearchParams({ kind, variant }), { method: 'POST', body: file });
      const body = await res.json();
      if (!res.ok) throw Error(body.error);
      return body.id as string;
    }
    let draftId = id, updated = state?.record.updated;
    const save = async () => {
      const data = new FormData(form), read = (k: string) => String(data.get(k) || '').trim();
      const number = (k: string, mult = 1) => read(k) ? Math.round(Number(read(k)) * mult) : null;
      if (!draftId) { const fresh = await api<DesignRecord>(endpoint, { method: 'POST' }, true); draftId = fresh.id; updated = fresh.updated; }
      const base = endpoint + '/' + draftId, file = group.files?.[0];
      const source = file ? await upload(base, file, 'source') : d.source;
      const colours = await Promise.all(entries.map(async c => ({ id: c.id, name: c.name, colourNo: c.colourNo, group: c.group, source: c.crop ? source : c.source, original: c.photo ? await upload(base, c.photo, 'original', c.id) : c.original })));
      const draft: Design = { name: read('name'), type: read('type'), material: read('material'), composition: read('composition'), widthCm: number('widthCm'), description: read('description'), priceMinor: number('price', 100), costMinor: number('cost', 100), buyUnit: read('buyUnit') as Design['buyUnit'], sellUnit: read('sellUnit') as Design['sellUnit'], pieceCm: number('pieceCm'), designNo: read('designNo'), seasons: data.getAll('season').map(String), care: read('care'), source, sources: d.sources, colours };
      const saved = await api<{ updated: string }>(base, { method: 'PUT', body: { ...draft, updated } }, true);
      updated = saved.updated; d.source = source;
      group.value = '';
      for (let i = 0; i < entries.length; i++) { entries[i].original = colours[i].original; entries[i].photo = undefined; }
      return base;
    };
    async function perform(action: 'save' | 'publish' | 'lookbook' | 'unpublish') {
      if (busy || !form.reportValidity()) return;
      busy = true;
      const actionable = Array.from(form.querySelectorAll<HTMLButtonElement>('button')).filter(b => !b.disabled);
      actionable.forEach(b => b.disabled = true);
      try {
        const base = action === 'unpublish' ? path : await save();
        if (action === 'lookbook') await api(base + '/lookbook', { method: 'POST', body: {} }, true);
        if (action === 'publish') await api(base + '/publish', { method: 'POST', body: {} }, true);
        if (action === 'unpublish') await api(base + '/publish', { method: 'DELETE' }, true);
        feedback(action === 'publish' ? loc('Product published.', 'Produit publié.') : action === 'unpublish' ? loc('Product removed from the shop.', 'Produit retiré de la boutique.') : loc('Draft saved.', 'Brouillon enregistré.'));
        if (location.hash !== '#/design/' + draftId) location.hash = '#/design/' + draftId;
        else dispatchEvent(new HashChangeEvent('hashchange'));
      } catch (e) { feedback(errorText(e)); }
      finally { actionable.forEach(b => b.disabled = false); busy = false; }
    }
    form.addEventListener('submit', e => { e.preventDefault(); void perform('save'); });
    root.querySelector('[data-publish]')?.addEventListener('click', () => { if (confirm(loc('Publish this revision to the shop?', 'Publier cette version dans la boutique ?'))) void perform('publish'); });
    root.querySelector('[data-lookbook]')?.addEventListener('click', () => { if (confirm(loc('Publish the approved photos without opening orders?', 'Publier les photos approuvées sans ouvrir les commandes ?'))) void perform('lookbook'); });
    root.querySelector('[data-unpublish]')?.addEventListener('click', () => { if (confirm(loc('Remove this design from the shop?', 'Retirer ce modèle de la boutique ?'))) void perform('unpublish'); });
    if (!state) return;
    const gallery = root.querySelector<HTMLElement>('[data-gallery]')!, galleryStatus = root.querySelector<HTMLElement>('[data-gallery-status]')!;
    gallery.innerHTML = d.colours.filter(c => c.original).map(c => `<article data-gallery-colour="${c.id}"><h3>${esc(c.name)}</h3><div class="fashion-grid">
      <figure><a href="${privateURL(c.original)}" target="_blank" rel="noopener"><img src="${privateURL(c.original)}" alt="" loading="lazy"></a><figcaption>${labels().original}</figcaption></figure>
      ${state.photos.filter(p => p.variant === c.id && !['source', 'original'].includes(p.kind)).map(p => `<figure><a href="${privateURL(p.id)}" target="_blank" rel="noopener"><img src="${privateURL(p.id)}" alt="" loading="lazy"></a><figcaption>${labels()[p.kind]} · ${p.source !== c.original ? loc('outdated', 'obsolète') : loc(p.state, { review: 'à vérifier', approved: 'approuvée', rejected: 'refusée' }[p.state])}</figcaption>
      ${p.source === c.original ? `<div class="actions"><button class="btn ghost sm" type="button" data-review="approved" data-photo="${p.id}">${loc('Approve', 'Approuver')}</button><button class="btn ghost sm" type="button" data-review="rejected" data-photo="${p.id}">${loc('Reject', 'Refuser')}</button></div>` : ''}</figure>`).join('')}
      </div><div class="actions"><select data-kind aria-label="${loc('Image type', 'Type d’image')}">${FASHION_KINDS.map(k => `<option value="${k}">${labels()[k]}</option>`).join('')}</select><label class="btn ghost">${loc('Upload image', 'Ajouter une image')}<input type="file" data-upload accept="${photoTypes}"></label>${state.generation ? `<button type="button" class="btn" data-generate>${loc('Generate or regenerate', 'Générer ou régénérer')}</button>` : ''}</div>
      ${state.jobs.filter(j => j.variant === c.id && j.source === c.original && j.state !== 'review').map(j => `<p>${esc(j.kind)} · ${j.state === 'generating' ? loc('Generating', 'Génération en cours') : loc('Failed', 'Échec')}</p>`).join('')}</article>`).join('') || loc('Save a genuine colourway photo to start.', 'Enregistrez la photo réelle d’un coloris pour commencer.');
    root.querySelector('[data-refresh-jobs]')?.addEventListener('click', () => dispatchEvent(new HashChangeEvent('hashchange')));
    gallery.addEventListener('click', async e => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!btn || btn.disabled) return;
      btn.disabled = true;
      try {
        if (btn.dataset.review) await api(path + '/review', { method: 'POST', body: { photo: btn.dataset.photo, state: btn.dataset.review } }, true);
        if ('generate' in btn.dataset) {
          const area = btn.closest<HTMLElement>('[data-gallery-colour]')!;
          galleryStatus.textContent = loc('Generating one image…', 'Génération d’une image…');
          await api(path + '/generate', { method: 'POST', body: { id: crypto.randomUUID(), variant: area.dataset.galleryColour, kind: area.querySelector<HTMLSelectElement>('[data-kind]')!.value } }, true);
        }
        dispatchEvent(new HashChangeEvent('hashchange'));
      } catch (e) { galleryStatus.textContent = errorText(e); }
      finally { btn.disabled = false; }
    });
    gallery.addEventListener('change', async e => {
      const input = e.target as HTMLInputElement;
      if (!input.matches('[data-upload]') || !input.files?.[0]) return;
      const area = input.closest<HTMLElement>('[data-gallery-colour]')!, url = URL.createObjectURL(input.files[0]);
      try { await upload(path, await crop(url), area.querySelector<HTMLSelectElement>('[data-kind]')!.value, area.dataset.galleryColour); dispatchEvent(new HashChangeEvent('hashchange')); }
      catch (e) { galleryStatus.textContent = errorText(e); }
      finally { URL.revokeObjectURL(url); }
    });
  } };
}
