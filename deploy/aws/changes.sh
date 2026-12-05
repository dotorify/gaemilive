#!/usr/bin/env bash
# 지금 서버에 배포된 커밋(S3 기록)과 HEAD를 비교해 무엇이 바뀌는지 마크다운으로 출력한다 (Actions 실행 요약용).
# 사용: deploy/aws/changes.sh <S3 기록 경로> <제목>
set -euo pipefail
KEY=$1
TITLE=$2
NEW=$(git rev-parse HEAD)
PREV=$(aws s3 cp "s3://khclabs-ddingdong-backups/$KEY" - 2>/dev/null | cut -f1 || true)
log() { git log --format='- `%h` %s (%an)' "$@"; }

echo "### $TITLE"
echo
echo "배포할 커밋: \`${NEW:0:7}\` $(git log -1 --format=%s "$NEW")"
echo
if [ -z "$PREV" ] || ! git cat-file -e "$PREV^{commit}" 2>/dev/null; then
  echo "지금 배포된 버전 기록이 없어요."
elif [ "$PREV" = "$NEW" ]; then
  echo "지금 배포된 버전과 같아요."
elif git merge-base --is-ancestor "$PREV" "$NEW"; then
  echo "지금 배포된 \`${PREV:0:7}\` 이후 새로 들어가는 커밋 $(git rev-list --count "$PREV..$NEW")개:"
  echo
  log "$PREV..$NEW"
elif git merge-base --is-ancestor "$NEW" "$PREV"; then
  echo "**롤백**: 지금 배포된 \`${PREV:0:7}\`에서 빠지는 커밋 $(git rev-list --count "$NEW..$PREV")개:"
  echo
  log "$NEW..$PREV"
else
  echo "지금 배포된 \`${PREV:0:7}\`과 갈래가 달라요. 빠지는 커밋:"
  echo
  log "$NEW..$PREV"
  echo
  echo "들어가는 커밋:"
  echo
  log "$PREV..$NEW"
fi
echo
