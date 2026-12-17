# 전시 저장 오류 수정

2026-10-13, 기존 `unframe-main`의 `(default)` Standard Firestore.

`Missing or insufficient permissions`는 계정 승인 누락이 아니라 기존 사진 검증이 Firestore의 요청당 1,000개 표현식 한도를 초과해서 발생했다. 기존 규칙으로 대표 이미지만 있는 등록도 에뮬레이터에서 동일하게 실패했다.

관리자 승인 방식은 유지한다. 확인된 Google 로그인과 활성 `staffEmails` 문서가 일치해야 등록·수정·삭제가 가능하다. 공개 사용자는 게시된 전시만 읽으며, 승인 문서는 클라이언트에서 생성·수정할 수 없다.

## 사진 저장 형식

화면에서는 기존 `{url,path,alt,caption}` 이미지 객체를 그대로 사용한다. 실제 Firebase 저장 때에만 `gallery-codec.js`가 사진을 `path + US + alt + US + caption` 문자열 목록으로 직렬화한다. 규칙은 목록을 서로 다른 RS/GS 구분자로 연결해 두 번 검사한다. 한 항목에 구분자를 넣어 검사 경계를 우회할 수 없으며 사진은 최대 30장, 설명 1,000자, 캡션 2,000자로 제한된다. 입력된 예약 제어 문자 U+001D–U+001F는 공백으로 정규화하며 일반 줄바꿈·한국어·기호는 유지한다.

기존 사진 객체 목록도 읽을 수 있다. 기존 전시를 새 사이트에서 저장하면 새 형식으로 저장하며, 데모 모드는 기존 객체 형식과 브라우저 저장을 유지한다. 서버용 인증키나 공개 권한 확대는 사용하지 않는다.

R2 서버는 기존 객체 목록과 새 문자열 목록 모두에서 실제 참조 경로를 확인한다. 공개 이미지는 게시된 전시에 참조된 파일만 제공한다.

## 검증과 배포

규칙 검사는 실제 Firestore 에뮬레이터의 생성·수정 요청으로 실행한다. 웹 테스트는 인코딩 왕복, 기존 데이터 호환, 이미지 참조 권한을 확인한다. 운영 데이터에 테스트 전시를 등록하지 않는다.

최종 검증: 에뮬레이터 138개 검사, 웹·이미지 서버 단위 테스트 28개, JavaScript 구문 검사와 사이트 빌드 통과. 에뮬레이터가 로컬에서 실행 중이면 `FIRESTORE_EMULATOR_HOST=127.0.0.1:8087 node site/scripts/test-firestore-rules.mjs`로 회귀 검사를 실행한다. 테스트는 `demo-unframe-rules` 프로젝트만 사용하며 운영 데이터를 만지지 않는다.

배포 순서는 이전 형식도 지원하는 R2 Worker, Firestore 규칙, Netlify 사이트 순서다. 수정 전 배포 규칙은 `references/firebase-firestore-before-exhibition-save-fix.rules`에 보존했다.

Firestore 운영 규칙 배포 성공 후 새 규칙을 다시 조회해 확인했다. R2 Worker 버전은 `22284128-90de-4ac7-977c-7a4b800ffd46`이며 `/health` 응답도 정상이다.

## 전시별 U# 기록·UP OST 링크

1. GitHub main → Netlify 사이트 배포만으로 홈·상세에 연결을 표시한다. 2026 연말 단체전(`7a93615e-98e5-4194-87ca-7ee5dab6126d`)에만 기존 전시 기록과 OST를 기본으로 보여주며, 운영 문서는 변경하지 않는다.
2. 관리자에서 새 링크를 저장하기 전, 실운영 규칙과 `site/firestore.rules`의 차이를 검토하고 에뮬레이터 검증 후 `unframe-main`의 Firestore 규칙을 별도로 배포한다. Netlify 배포에 이 단계는 포함되지 않는다.
3. 선택 필드 `magazineUrl`(U# 발행 글 또는 글 모음), `ostUrl`(UP 전시 또는 플레이리스트)은 미입력 시 기존 문서에 추가되지 않는다. 기본 링크를 지우고 저장하면 빈 문자열로 남아 해당 버튼만 숨긴다.

## U# 발행 글·UP 공개 플레이리스트 선택: 운영 적용 순서

**규칙과 사이트는 별도로 배포한다.** 관리자 **전시 기록과 음악**에서 U# 발행 글과 UP 공개 플레이리스트의 제목을 각각 검색해 연결할 수 있다. 선택하면 URL만 채워지고 **저장하기**를 눌러야 반영된다. 기존 규칙은 U# 발행 글의 `/article/026` 또는 UP 공식 공유 주소의 `/?playlist=…` 저장을 허용하지 않을 수 있다. 기존 글 모음·전시·`/playlist/…` 링크와 직접 입력도 유지한다. UP의 공식 공유 주소를 `/playlist/…`로 바꾸면 같은 플레이리스트가 열리지 않는다.

1. 프로젝트 담당자가 Mac 터미널에서 아래 블록을 실행한다. [Firebase Console의 현재 배포 규칙](https://console.firebase.google.com/project/unframe-main/firestore/databases/-default-/security/rules) 전체를 **안내가 뜬 뒤** 복사한다. 수정 중인 초안이 아닌 `unframe-main / (default)`의 최신 배포본이어야 한다. 규칙 전체를 덮어쓰므로 작업 중 다른 배포를 중단한다.
2. 검증된 최신 배포 커밋의 40자리 해시를 입력한다. 운영 규칙은 미디어 링크 도입 전, 경로형 미디어 링크 도입, U# 글 허용까지의 세 가지 알려진 버전과 비교한다. 모두 다르면 중단한 뒤 운영 변경분을 병합·검증한다. 보여주는 차이가 의도한 전시 링크 변경뿐인지 확인한 후에만 승인한다. 사이트와 다른 Firebase 서비스는 배포하지 않는다.

```bash
(
  set -eu
  dir=$(mktemp -d)
  cd "$dir"
  git init -q
  printf '검증된 최신 배포 커밋(40자리): '
  read -r rev </dev/tty
  printf '%s\n' "$rev" | grep -Eq '^[a-f0-9]{40}$'
  git fetch --depth=1 https://github.com/KunsGallery/UNFRAME-Main.git "$rev" \
    739cc55ae30d9eb6a7451732edcf0af52481a46a \
    6fa9c398e920cb6400ce1bc42fe0073e66cffb22 \
    fb962407cdde9d76cd2abb71a6982e187e218074
  git checkout -q --detach "$rev"
  test "$(git rev-parse HEAD)" = "$rev"
  grep -Fq '[?]playlist=' site/firestore.rules
  git show 739cc55ae30d9eb6a7451732edcf0af52481a46a:site/firestore.rules > u-mag.rules
  git show 6fa9c398e920cb6400ce1bc42fe0073e66cffb22:site/firestore.rules > media.rules
  git show fb962407cdde9d76cd2abb71a6982e187e218074:site/firestore.rules > before-media.rules
  printf 'Firebase Console의 현재 배포 규칙 전체를 복사한 다음 Enter: '
  read -r ready </dev/tty
  pbpaste > live.rules
  if [ "$(cat live.rules)" = "$(cat site/firestore.rules)" ]; then
    echo '이미 적용된 규칙입니다.'; exit 0
  fi
  if [ "$(cat live.rules)" != "$(cat u-mag.rules)" ] && \
     [ "$(cat live.rules)" != "$(cat media.rules)" ] && \
     [ "$(cat live.rules)" != "$(cat before-media.rules)" ]; then
    echo '운영 규칙이 알려진 세 버전과 다릅니다. 배포를 중단합니다.'; exit 1
  fi
  diff -u live.rules site/firestore.rules || test "$?" -eq 1
  printf '이 변경만 배포하려면 unframe-main 입력: '
  read -r target </dev/tty
  test "$target" = unframe-main
  cd site
  npx --yes firebase-tools@14.27.0 login
  npx --yes firebase-tools@14.27.0 deploy --only firestore:rules --project unframe-main
)
```

3. Console에서 U#의 `article/`와 UP의 `[?]playlist=` 허용 여부를 확인한다. Netlify 배포 후 관리 화면 미리보기에서 U#의 `026`과 UP의 `All I Want For Christmas Is Art`가 각각 해당 글과 플레이리스트를 여는지 확인한다. 기존 전시를 바꾸려는 경우에만 저장한다. 코드나 규칙 배포 자체는 전시 데이터를 수정하지 않는다.
