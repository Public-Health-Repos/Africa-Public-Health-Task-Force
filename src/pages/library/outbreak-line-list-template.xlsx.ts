/** The outbreak line list as an Excel file, made from the CSV template beside it on the page (src/lib/linelist.ts). */
import type { APIRoute } from 'astro';
import { lineListXlsx } from '../../lib/files';

export const GET: APIRoute = () => new Response(new Uint8Array(lineListXlsx()), { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' } });
