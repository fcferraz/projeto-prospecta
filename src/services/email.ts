import { supabase } from './supabase';

export async function sendEmailViaGmail(params: {
  to: string;
  subject: string;
  body: string;
}): Promise<void> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Usuário não autenticado.');

  const { data, error } = await supabase.functions.invoke('send-email', {
    body: params,
  });

  if (error) {
    const serverMessage = (data as any)?.error;
    throw new Error(serverMessage || error.message || 'Falha ao enviar e-mail.');
  }

  if (data && (data as any).error) {
    throw new Error((data as any).error);
  }
}
