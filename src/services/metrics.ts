import { supabase } from './supabase';

export type DashboardMetrics = {
  leadsThisMonth: number;
  scrapesToday: number;
  emailsSent: number;
};

function startOfMonthISO(): string {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
}

function startOfTodayISO(): string {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
}

export async function getDashboardMetrics(): Promise<DashboardMetrics> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Usuário não autenticado.');

  const monthStart = startOfMonthISO();
  const todayStart = startOfTodayISO();

  const [leadsRes, scrapesRes, emailsRes] = await Promise.all([
    supabase
      .from('leads')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .gte('created_at', monthStart),
    supabase
      .from('scrape_jobs')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .gte('created_at', todayStart),
    supabase
      .from('leads')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('email_enviado', true),
  ]);

  if (leadsRes.error) throw leadsRes.error;
  if (scrapesRes.error) throw scrapesRes.error;
  if (emailsRes.error) throw emailsRes.error;

  return {
    leadsThisMonth: leadsRes.count ?? 0,
    scrapesToday: scrapesRes.count ?? 0,
    emailsSent: emailsRes.count ?? 0,
  };
}
