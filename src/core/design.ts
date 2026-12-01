export const FASHION_KINDS = ['fabric', 'detail', 'model', 'alternative', 'hybrid'] as const;
export type FashionKind = typeof FASHION_KINDS[number];
export type PhotoKind = 'source' | 'original' | FashionKind;
export type DesignColour = { id: string; name: string; colourNo: string; original: string; group?: string; source?: string };
export type Design = {
  name: string; type: string; material: string; composition: string; widthCm: number | null; description: string;
  priceMinor: number | null; costMinor?: number | null; buyUnit: '' | 'm' | 'piece'; sellUnit: '' | 'm' | 'piece';
  pieceCm: number | null; designNo: string; seasons: string[]; care: string; source: string; sources?: string[]; colours: DesignColour[];
};
export type DesignRecord = { id: string; reference: string; updated: string; draft: Design; published: boolean };
export type DesignPhoto = { id: string; variant: string; kind: PhotoKind; state: 'review' | 'approved' | 'rejected'; source: string; generated: boolean };
export type PublishedDesign = { id: string; name: string; type: string; material: string; composition: string; description: string; widthCm: number | null; priceMinor: number | null; sellUnit: '' | 'm' | 'piece'; pieceCm: number | null; seasons: string[]; care: string; colours: { id: string; name: string; sku: string; original: string; group?: string; images: { id: string; kind: FashionKind; generated: boolean }[] }[] };
export function emptyDesign(): Design {
  return { name: '', type: '', material: '', composition: '', widthCm: null, description: '', priceMinor: null, buyUnit: '', sellUnit: '', pieceCm: null, designNo: '', seasons: [], care: '', source: '', colours: [] };
}
export function designReady(d: Design) {
  const percentages = d.composition.split(/(?<=\p{L})\s*[,;]\s*/u).map(part => {
    const match = /^\s*(\d+(?:[.,]\d+)?)\s*%\s*([\p{L}][\p{L}\p{M} -]+)\s*$/u.exec(part);
    return match ? Number(match[1].replace(',', '.')) : NaN;
  });
  return !!(d.name && d.type && d.material && d.widthCm && Math.abs(percentages.reduce((a, b) => a + b, 0) - 100) < 0.001 && percentages.every(n => n > 0) && d.priceMinor && d.sellUnit && (d.sellUnit !== 'piece' || d.pieceCm) && d.colours.length && d.colours.every(c => c.name && c.original));
}
export function publicDesign(record: DesignRecord, photos: DesignPhoto[], lookbook = false): PublishedDesign {
  const d = record.draft;
  return {
    id: record.id, name: d.name, type: lookbook ? '' : d.type, material: lookbook ? '' : d.material, composition: lookbook ? '' : d.composition, description: lookbook ? '' : d.description,
    widthCm: lookbook ? null : d.widthCm, priceMinor: lookbook ? null : d.priceMinor, sellUnit: lookbook ? '' : d.sellUnit, pieceCm: lookbook ? null : d.pieceCm,
    seasons: d.seasons, care: lookbook ? '' : d.care, colours: d.colours.map(c => ({
      id: c.id, name: c.name, ...(c.group ? { group: c.group } : {}), sku: record.reference + '-' + c.id.slice(0, 8).toUpperCase(), original: c.original,
      images: photos.filter(p => p.variant === c.id && p.source === c.original && p.state === 'approved' && FASHION_KINDS.includes(p.kind as FashionKind)).map(p => ({ id: p.id, kind: p.kind as FashionKind, generated: !!p.generated })),
    })),
  };
}
export const designAsset = (id: string, preview = false) => (preview ? '/api/admin/design-photos/' : '/api/design-photos/') + encodeURIComponent(id);
