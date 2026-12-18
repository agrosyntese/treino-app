import { restoreBackup, serializeBackup, shareOrDownload } from '../../storage/backup';
import type { Ctx } from '../ctx';

export function BackupCard({ ctx }: { ctx: Ctx }) {
  const last = ctx.data.meta.lastBackupAt;

  const exportNow = async () => {
    try {
      await shareOrDownload(serializeBackup(ctx.data, new Date()));
      await ctx.repo.setMeta({ lastBackupAt: new Date().toISOString() });
      ctx.notify('✓ Backup gerado. Guarde o arquivo no Drive ou no WhatsApp.');
      await ctx.reload();
    } catch (e) {
      // dismissing the share sheet is the user's choice, not a failure
      if ((e as DOMException)?.name === 'AbortError') return;
      ctx.notify('Não foi possível gerar o backup: tente de novo.', 'error');
    }
  };

  const importFile = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!window.confirm('Isso substitui TODOS os dados atuais pelos do arquivo. Continuar?')) return;
    try {
      const r = await restoreBackup(ctx.repo, await file.text());
      if (r.ok) {
        ctx.notify('✓ Dados restaurados');
        await ctx.reload();
      } else {
        ctx.notify(r.error, 'error');
      }
    } catch {
      ctx.notify('Não foi possível restaurar: nada foi alterado.', 'error');
      await ctx.reload();
    }
  };

  return (
    <section class="card">
      <h2>Backup</h2>
      <p class="muted">Seus dados ficam só neste celular. Último backup: {last ? new Date(last).toLocaleDateString('pt-BR') : 'nunca'}.</p>
      <button type="button" class="primary wide" onClick={exportNow}>Exportar backup</button>
      <label class="secondary wide file-btn">
        Restaurar de um arquivo
        <input type="file" accept="application/json,.json" aria-label="Restaurar backup" onChange={importFile} hidden />
      </label>
    </section>
  );
}
