import type { RespostaAgendamento } from '@pente-fino/shared';

/** O que o cliente respondeu antes de marcar (ADR 0031): no horário, na comanda e na ficha dele. */
export function RespostasDoCliente({
  respostas,
}: {
  respostas: RespostaAgendamento[] | undefined;
}) {
  if (!respostas?.length) return null;
  return (
    <section aria-label="Respostas do cliente" className="rounded-md border border-borda p-3">
      <h3 className="mb-2 font-semibold">O cliente respondeu</h3>
      <ListaDeRespostas respostas={respostas} />
    </section>
  );
}

export function ListaDeRespostas({ respostas }: { respostas: RespostaAgendamento[] }) {
  return (
    <dl className="flex flex-col gap-2">
      {respostas.map((r) => (
        <div key={r.perguntaId}>
          <dt className="text-sm text-tinta-suave">{r.pergunta}</dt>
          <dd className="whitespace-pre-line break-words font-medium">{r.resposta}</dd>
        </div>
      ))}
    </dl>
  );
}
