import { useState } from 'preact/hooks';
import { restoreBackup, serializeBackup, shareOrDownload } from '../../storage/backup';
import type { Ctx } from '../ctx';

export function BackupCard({ ctx }: { ctx: Ctx }) {
  const [msg, setMsg] = useState('');
  const last = ctx.data.meta.lastBackupAt;

  const exportNow = async () => {
    try {
      await shareOrDownload(serializeBackup(ctx.data, new Date()));
      await ctx.repo.setMeta({ lastBackupAt: new Date().toISOString() });
      setMsg('Backup gerado. Guarde o arquivo no Drive ou no WhatsApp.');
      await ctx.reload();
    } catch {
      setMsg('Backup cancelado.');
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
      setMsg(r.ok ? 'Dados restaurados.' : r.error);
      if (r.ok) await ctx.reload();
    } catch {
      setMsg('Não foi possível restaurar: nada foi alterado.');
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
      {msg && <p class="hint">{msg}</p>}
    </section>
  );
}
