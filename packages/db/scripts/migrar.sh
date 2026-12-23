#!/bin/sh
# Migrações em produção (imagem migracoes). Antes do deploy normal, solta a migração que parou no
# meio em 23/12/2026 (RLS forçado escondeu as linhas; ela agora pode rodar de novo). Se ela não
# falhou, o Prisma recusa o resolve e nada muda.
set -e
for m in 20261219140000_oficial_por_numero; do
  pnpm exec prisma migrate resolve --rolled-back "$m" >/dev/null 2>&1 && echo "Migração $m liberada para rodar de novo." || true
done
exec pnpm exec prisma migrate deploy
