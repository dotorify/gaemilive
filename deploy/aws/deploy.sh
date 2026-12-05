#!/usr/bin/env bash
# 개미라이브 객장을 EC2(ddingdong-server)에 배포한다. 지금 커밋(HEAD)을 묶어 S3에 올리고 SSM으로 서버에서 빌드·재시작한다.
# 필요: AWS CLI 로그인(aws login). 접속자는 1~2초 끊겼다가 다시 붙고, 채팅·메모는 종료 직전에 저장된다.
# 사용: deploy/aws/deploy.sh
set -euo pipefail
REGION=ap-northeast-2
BUCKET=khclabs-ddingdong-backups
NAME=ddingdong-server
export AWS_REGION=$REGION

cd "$(git rev-parse --show-toplevel)"
if [ -n "$(git status --porcelain)" ]; then
  echo "커밋하지 않은 변경은 배포되지 않아요 (HEAD만 올라갑니다)" >&2
fi
REL="$(date -u +%Y%m%d-%H%M%S)-$(git rev-parse --short HEAD)"

IID=$(aws ec2 describe-instances --filters "Name=tag:Name,Values=$NAME" Name=instance-state-name,Values=running \
  --query 'Reservations[0].Instances[0].InstanceId' --output text)
[ "$IID" != "None" ] || { echo "실행 중인 $NAME 인스턴스가 없어요" >&2; exit 1; }

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
git archive --format=tar.gz -o "$TMP/$REL.tgz" HEAD
aws s3 cp "$TMP/$REL.tgz" "s3://$BUCKET/gaemi/deploy/$REL.tgz" --only-show-errors
# GitHub Secrets로 받은 비밀값(STUDIO_KEY: 제작국 PC 연결 키 …)은 비공개 버킷의 secrets.env로 넘기고, 서버가 .env에 합친다
# (remote-deploy.sh). 비어 있는 값은 빼고, 하나도 없으면 이전에 올린 파일을 그대로 둔다
: > "$TMP/secrets.env"
for K in STUDIO_KEY OPERATOR_DEVICE TIP_KEY KAKAO_REST_KEY KAKAO_CLIENT_SECRET; do
  V="${!K:-}"
  if [ -n "$V" ]; then printf '%s=%s\n' "$K" "$V" >> "$TMP/secrets.env"; echo "비밀값 $K 전달"; fi
done
if [ -s "$TMP/secrets.env" ]; then
  aws s3 cp "$TMP/secrets.env" "s3://$BUCKET/gaemi/deploy/secrets.env" --sse AES256 --only-show-errors
fi
echo "릴리스 $REL 업로드 → $IID 에서 빌드·재시작"

SCRIPT="aws s3 cp s3://$BUCKET/gaemi/deploy/$REL.tgz - --region $REGION | tar xzO deploy/aws/remote-deploy.sh > /tmp/gaemi-deploy.sh && bash /tmp/gaemi-deploy.sh $REL $BUCKET"
CID=$(aws ssm send-command --instance-ids "$IID" --document-name AWS-RunShellScript \
  --parameters "$(python3 -I -c 'import json,sys; print(json.dumps({"commands":[sys.argv[1]],"executionTimeout":["1800"]}))' "$SCRIPT")" \
  --timeout-seconds 1800 --comment "gaemi deploy $REL" --query Command.CommandId --output text)

while :; do
  ST=$(aws ssm get-command-invocation --command-id "$CID" --instance-id "$IID" --query Status --output text 2>/dev/null || echo Pending)
  case $ST in Success|Failed|Cancelled|TimedOut) break ;; esac
  sleep 5
done
aws ssm get-command-invocation --command-id "$CID" --instance-id "$IID" --query StandardOutputContent --output text | tail -20
if [ "$ST" != Success ]; then
  aws ssm get-command-invocation --command-id "$CID" --instance-id "$IID" --query StandardErrorContent --output text | tail -40 >&2
  echo "배포 실패 ($ST)" >&2
  exit 1
fi
# 지금 배포된 커밋 기록 (Actions의 "무엇이 바뀌나"가 이걸 기준으로 비교한다)
printf '%s\t%s\t%s\n' "$(git rev-parse HEAD)" "$REL" "${GITHUB_ACTOR:-$(git config user.name || whoami)}" \
  | aws s3 cp - "s3://$BUCKET/gaemi/deploy/deployed.txt" --only-show-errors
echo "배포 완료: $REL"
