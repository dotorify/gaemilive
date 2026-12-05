#!/bin/bash
# EC2에서 실행 (deploy.sh가 SSM으로 부른다): 릴리스를 풀고 새 이미지를 다 만든 뒤에 컨테이너만 바꾼다.
# 사용: remote-deploy.sh <릴리스 이름> <S3 버킷>
set -euo pipefail
REL=$1
BUCKET=$2
REGION=ap-northeast-2
BASE=/opt/gaemi

mkdir -p "$BASE/releases" /data/gaemi
# 컨테이너는 node 사용자(uid 1000)로 돈다 (Dockerfile USER node): root가 만든 폴더면 채팅 기록·메모를 못 쓴다
chown 1000:1000 /data/gaemi
cd "$BASE"
aws s3 cp "s3://$BUCKET/gaemi/deploy/$REL.tgz" "/tmp/gaemi-$REL.tgz" --region "$REGION" --only-show-errors
rm -rf "releases/$REL" && mkdir -p "releases/$REL"
tar xzf "/tmp/gaemi-$REL.tgz" -C "releases/$REL"
rm -f "/tmp/gaemi-$REL.tgz"
ln -sfn "releases/$REL" current

# 비밀값: Parameter Store /gaemi/<이름> → .env (root만 읽기). 서버 역할에 읽기 권한이 없거나 값이 없으면 건너뛴다
umask 077
if aws ssm get-parameters-by-path --path /gaemi/ --with-decryption --region "$REGION" \
     --query 'Parameters[].[Name,Value]' --output text 2>/dev/null \
     | awk -F'\t' 'NF == 2 { sub("^/gaemi/", "", $1); print $1 "=" $2 }' > "$BASE/.env.new"; then
  mv "$BASE/.env.new" "$BASE/.env"
else
  rm -f "$BASE/.env.new"; echo "Parameter Store /gaemi/를 못 읽음: 운영자 키 없이 뜹니다" >&2
fi
# GitHub Secrets에서 온 비밀값 (deploy.sh가 올림): 같은 이름이면 이쪽이 이긴다
if aws s3 cp "s3://$BUCKET/gaemi/deploy/secrets.env" "$BASE/.env.secrets" --region "$REGION" --only-show-errors 2>/dev/null; then
  touch "$BASE/.env"
  grep -v -E "^($(cut -d= -f1 "$BASE/.env.secrets" | paste -sd'|' -))=" "$BASE/.env" > "$BASE/.env.new" || true
  cat "$BASE/.env.secrets" >> "$BASE/.env.new"
  mv "$BASE/.env.new" "$BASE/.env"; rm -f "$BASE/.env.secrets"
fi
umask 022

cd "$BASE/releases/$REL/deploy/aws"
# 빌드가 오래 걸려도 접속자는 그동안 계속 이전 버전에 있다. 바꿔 끼우는 순간(1~2초)만 끊긴다.
docker compose build
docker compose up -d --remove-orphans

for i in $(seq 1 30); do
  if docker compose exec -T gaemi node -e "fetch('http://localhost:8080/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"; then
    break
  fi
  [ "$i" = 30 ] && { docker compose logs --tail 50 gaemi; exit 1; }
  sleep 1
done
docker compose logs --tail 5 gaemi

ls -1dt "$BASE"/releases/* | tail -n +4 | xargs -r rm -rf
docker image prune -f >/dev/null
# 서버에서 빌드하므로 BuildKit 캐시가 계속 쌓임 (2026-11-24 디스크 100% 장애 원인) — 3일 지난 캐시는 정리
docker builder prune -af --filter until=72h >/dev/null || true
docker compose ps
