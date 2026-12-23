#!/usr/bin/env bash
# Shape On — faz o backup do dia, criptografa e envia para a nuvem (rclone).
#
# Precisa de: age, rclone com o destino configurado e a chave PÚBLICA em BACKUP_CHAVE_PUBLICA.
# A chave privada, que abre os backups, NÃO fica no servidor.
# Para abrir: age -d -i chave-privada.txt -o backup.tar.gz arquivo.tar.gz.age   e depois ./deploy/restore.sh backup.tar.gz
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
DESTINO="${BACKUP_DESTINO:-gdrive:Backups Shape On}"
CHAVE="${BACKUP_CHAVE_PUBLICA:-$HOME/.config/shapeiro/backup-publica.txt}"
DIAS="${BACKUP_NUVEM_DIAS:-30}"
falha() { echo "$(date '+%F %T') Envio NÃO feito: $*" >&2; exit 1; }

[ -s "$CHAVE" ] || falha "não achei a chave pública em $CHAVE."
"$HERE/backup.sh" </dev/null
ARQUIVO="$(ls -1t "$ROOT"/backups/shapeiro-backup-*.tar.gz | head -1)"
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
NOME="$(basename "$ARQUIVO").age"
age -R "$CHAVE" -o "$WORK/$NOME" "$ARQUIVO"
rclone copyto "$WORK/$NOME" "$DESTINO/$NOME" || falha "a nuvem recusou o arquivo."
rclone check "$WORK" "$DESTINO" --one-way --include "$NOME" 2>/dev/null || falha "o arquivo na nuvem não confere com o original."
echo "$(date '+%F %T') Enviado e conferido: $NOME"
# Só apaga os antigos depois de um envio que deu certo.
rclone delete "$DESTINO" --min-age "${DIAS}d" --include "shapeiro-backup-*.tar.gz.age"
