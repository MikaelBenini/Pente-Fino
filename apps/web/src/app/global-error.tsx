'use client';

// Falha no layout raiz: a página inteira some, então esta tela traz o próprio <html> (reteste de
// 06/12/2026: "This page couldn't load" ao abrir /app logo depois de um deploy).
import './globals.css';
import { TelaErro } from '@/componentes/tela-erro';

export default function ErroGeral(props: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="pt-BR">
      <body className="min-h-dvh bg-fundo px-4 text-tinta">
        <TelaErro {...props} />
      </body>
    </html>
  );
}
