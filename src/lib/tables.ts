/**
 * Tables that the download page makes into files (TABLES in src/lib/dictionary.ts). A page links to a
 * file only when it is really there, so no page can point at a download that does not exist.
 */
const found = import.meta.glob('./dictionary.ts', { eager: true, import: 'TABLES' }) as Record<string, Record<string, unknown> | undefined>;
export const tableFile = (id: string): string | undefined => (Object.values(found).some((t) => t && id in t) ? `/data/${id}.csv` : undefined);
