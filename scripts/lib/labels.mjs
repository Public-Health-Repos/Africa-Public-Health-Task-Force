/**
 * Readable names for areas on our maps, where the boundary data gives raw text or a wrong name.
 *
 * Used by scripts/build-geo.mjs. The areas are named by the id that the script makes from the
 * original name, so that links to an area keep working after its label is put right.
 */

/** The kind of area, where the boundary data does not give one plain word that is right today. */
const KINDS = {
  LBY: { 'Municipality|Governarate': 'District' },
  // The regions of Chad, older sources say prefectures, have been provinces since August 2018.
  TCD: { Prefecture: 'Province', 'Préfecture': 'Province' },
};

/** Areas whose name is wrong, or the same as another area's in the same country. */
const NAMES = {
  MWI: { chitipa: { name: 'Karonga' } }, // the data calls both Karonga and Chitipa "Chitipa"
  MOZ: { 'maputo-2': { name: 'Maputo City' } },
  MUS: { 'port-louis': { name: 'Port Louis City' }, 'port-louis-2': { name: 'Port Louis District', type: 'District' } },
  SYC: { 'grand-anse-praslin': { name: "Grand'Anse Mahé" } }, // on Mahé; the other one is on Praslin
};

/** Other spellings that the health surveys use. */
const SPELLINGS = {
  MOZ: { maputo: ['Maputo Provincia'], 'maputo-2': ['Maputo Cidade'] },
  ETH: { 'southern-nations': ['SNNPR'] },
  TCD: { 'bahr-el-gazel': ['Barh El Gazal'] },
  MAR: { 'gharb-chrarda-beni-hssen': ['Gharb-Chrarda-Bni Hssen'], 'laayoune-boujdour-sakia-el-hamra': ['Laayoune-Boujdou-sakia Al Hamra'] },
};

/** An area with its label put right. */
export function labelled(iso3, area) {
  const fix = NAMES[iso3]?.[area.id] ?? {};
  // "Municipality|Governarate" is two words that the data could not choose between: never show both.
  const type = fix.type ?? KINDS[iso3]?.[area.type] ?? String(area.type).split('|')[0];
  const name = fix.name ?? area.name;
  const out = { ...area, name, type };
  if (area.alt) out.alt = [...new Set([...area.alt, ...(SPELLINGS[iso3]?.[area.id] ?? [])])].filter((s) => s !== name);
  return out;
}
