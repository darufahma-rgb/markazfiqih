// ─────────────────────────────────────────────────────────────────────────────
// admin-mayar-invoices — daftar invoice Mayar untuk Admin Panel (khusus admin)
//
// Menggantikan pemanggilan Mayar langsung dari browser (yang dulu membocorkan
// API key di bundle JS). API key hanya ada di server lewat secret MAYAR_API_KEY.
//
// Mayar API v2: GET /hl/v2/invoices?limit=50&startingAfter=<cursor>
// (cursor pagination: hasMore + nextStartingAfter).
//
// Response: { invoices: MayarInvoiceRow[], truncated: boolean }
// ─────────────────────────────────────────────────────────────────────────────
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { MAYAR_V2, mayarApiKey } from '../_shared/mayar.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const PAGE_LIMIT = 50;   // maksimum yang diizinkan Mayar v2
const MAX_PAGES = 20;    // batas aman: 1000 invoice terbaru

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

type MayarInvoiceRow = {
  id: string;
  amount: number;
  status: string;
  name: string | null;
  description: string | null;
  createdAt: number | null;
  customerId: string | null;
  customer: { id?: string; name?: string; email?: string; mobile?: string } | null;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'Unauthorized' }, 401);

    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: authHeader } } },
    );

    const { data: { user }, error: authError } = await supabaseClient.auth.getUser();
    if (authError || !user) return json({ error: 'Unauthorized' }, 401);

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    );

    // Pastikan pemanggil adalah admin
    const { data: callerProfile } = await supabaseAdmin
      .from('user_profiles')
      .select('is_admin')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!callerProfile?.is_admin) return json({ error: 'Forbidden' }, 403);

    const apiKey = mayarApiKey();
    const invoices: MayarInvoiceRow[] = [];
    let cursor: string | null = null;
    let truncated = false;

    for (let page = 0; page < MAX_PAGES; page++) {
      const url = new URL(`${MAYAR_V2()}/invoices`);
      url.searchParams.set('limit', String(PAGE_LIMIT));
      if (cursor) url.searchParams.set('startingAfter', cursor);

      const res = await fetch(url, { headers: { Authorization: `Bearer ${apiKey}` } });
      const body = await res.json().catch(() => ({}));

      if (!res.ok || !Array.isArray(body?.data)) {
        console.error('Mayar GET /hl/v2/invoices gagal:', res.status, JSON.stringify(body));
        // Halaman pertama gagal → laporkan error; halaman berikutnya → kembalikan yang sudah ada.
        if (page === 0) return json({ error: 'Gagal mengambil invoice dari Mayar.' }, 502);
        truncated = true;
        break;
      }

      for (const item of body.data) {
        if (!item?.id) continue;
        invoices.push({
          id: String(item.id),
          amount: Number(item.amount ?? 0),
          status: String(item.status ?? ''),
          name: item.name ?? null,
          description: item.description ?? null,
          createdAt: typeof item.createdAt === 'number' ? item.createdAt : null,
          customerId: item.customerId ?? null,
          customer: item.customer
            ? {
                id: item.customer.id,
                name: item.customer.name,
                email: item.customer.email,
                mobile: item.customer.mobile,
              }
            : null,
        });
      }

      if (!body.hasMore || !body.nextStartingAfter) break;
      cursor = String(body.nextStartingAfter);
      if (page === MAX_PAGES - 1) truncated = true;
    }

    return json({ invoices, truncated });
  } catch (error) {
    return json({ error: (error as Error).message }, 500);
  }
});
