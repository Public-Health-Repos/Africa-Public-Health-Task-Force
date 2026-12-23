/**
 * Which of the 54 countries touch. Written by hand and compared with the outlines on our own map (tests/borders.test.mjs)
 * and, on 23 December 2026, with a public list of the world's borders: all pairs were the same.
 * Borders that run through a lake or a river count. Western Sahara is not one of the 54, so the borders it has are not here.
 * Cabo Verde, Comoros, Madagascar, Mauritius, São Tomé and Príncipe and Seychelles are islands and touch nobody.
 */
const LIST = `
DZA LBY MAR MLI MRT NER TUN
AGO COD COG NAM ZMB
BEN BFA NER NGA TGO
BWA NAM ZAF ZMB ZWE
BFA BEN CIV GHA MLI NER TGO
BDI COD RWA TZA
CMR CAF COG GAB GNQ NGA TCD
CAF CMR COD COG SDN SSD TCD
TCD CAF CMR LBY NER NGA SDN
COD AGO BDI CAF COG RWA SSD TZA UGA ZMB
COG AGO CAF CMR COD GAB
CIV BFA GHA GIN LBR MLI
DJI ERI ETH SOM
EGY LBY SDN
GNQ CMR GAB
ERI DJI ETH SDN
ETH DJI ERI KEN SDN SOM SSD
GAB CMR COG GNQ
GMB SEN
GHA BFA CIV TGO
GIN CIV GNB LBR MLI SEN SLE
GNB GIN SEN
KEN ETH SOM SSD TZA UGA
LSO ZAF
LBR CIV GIN SLE
LBY DZA EGY NER SDN TCD TUN
MWI MOZ TZA ZMB
MLI BFA CIV DZA GIN MRT NER SEN
MRT DZA MLI SEN
MAR DZA
MOZ MWI SWZ TZA ZAF ZMB ZWE
NAM AGO BWA ZAF ZMB
NER BEN BFA DZA LBY MLI NGA TCD
NGA BEN CMR NER TCD
RWA BDI COD TZA UGA
SEN GIN GMB GNB MLI MRT
SLE GIN LBR
SOM DJI ETH KEN
ZAF BWA LSO MOZ NAM SWZ ZWE
SSD CAF COD ETH KEN SDN UGA
SDN CAF EGY ERI ETH LBY SSD TCD
SWZ MOZ ZAF
TZA BDI COD KEN MOZ MWI RWA UGA ZMB
TGO BEN BFA GHA
TUN DZA LBY
UGA COD KEN RWA SSD TZA
ZMB AGO BWA COD MOZ MWI NAM TZA ZWE
ZWE BWA MOZ ZAF ZMB`;
const next = new Map(LIST.trim().split('\n').map((l) => { const [iso, ...rest] = l.split(' '); return [iso, rest] as const; }));
/** The countries that touch this one. */
export const neighbours = (iso: string): readonly string[] => next.get(iso) ?? [];
