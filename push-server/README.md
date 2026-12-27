# 체크리스트 푸시 서버

프런트엔드는 GitHub Pages, 알림 서버만 Netlify Functions + private Blobs로 운영합니다. 유료 플랜, Cloudflare, ChatGPT 실행이 필요하지 않습니다. Netlify 무료 한도 소진 시 알림이 중단될 수 있습니다. 자동 충전이나 유료 플랜 전환은 설정하지 않습니다.

## 배포

1. Node 24 환경에서 저장소를 체크아웃합니다.
2. Netlify 프로젝트의 base directory를 `push-server`로 설정합니다. 이 디렉터리의 `netlify.toml`을 사용하며, publish는 `public`, functions는 `netlify/functions`입니다.
3. `npm --prefix push-server ci` 후 production으로 배포합니다. 예약 함수는 production 배포에서만 실행됩니다.
4. `https://프로젝트.netlify.app/.netlify/functions/push-api?op=config`를 열어 `ready:true`와 공개 키가 반환되는지 확인합니다. 첫 production 실행에서 VAPID 키와 연결 코드를 서버의 비공개 Blobs에 한 번만 생성하고 이후 배포에서도 유지합니다.
5. Netlify 관리 화면 → Manage → Blobs → `checklist-push-owner-production` → `enrollment`의 다운로드 버튼으로 소유자 연결 코드를 확인합니다. `checklist-push-keys-production`의 비공개 키를 다운로드하거나 공개하지 마세요.
6. 저장소 루트 `push-config.json`의 `api`에 함수 주소(쿼리 제외)를 설정하고 GitHub Pages에 배포합니다.
7. 아이폰 홈 화면 앱의 설정에 연결 코드를 한 번 입력하고 알림을 허용한 뒤 테스트 알림을 확인합니다.

현재 서버: https://daily-checklist-push-dubdy7.netlify.app/.netlify/functions/push-api

VAPID 비공개 키와 연결 코드는 공개 저장소, 빌드 로그, 프런트엔드 파일에 넣지 않습니다. production 이외의 배포에서는 production 키 저장소에 접근하지 않습니다. 기본 허용 Origin은 `https://dubdy7.github.io`이며 변경할 때만 `APP_ORIGIN` 환경 변수를 설정합니다.

사용자는 앱 계정 없이 사용합니다. 기기별 임의 자격 증명은 IndexedDB에 별도로 저장하며 체크리스트 백업에는 포함하지 않습니다. 복원한 기기에서는 알림을 다시 켭니다.

## 알림 기준

예약 작업은 UTC 기준 15분 간격으로 실행합니다. 기기 시간대의 18:00부터 22:00 전까지, 예정된 일이 있는 미완료일에 한 번 전송합니다. 전송 상태는 비공개 Blobs에 일별로 기록하며 동시 실행과 일시 오류 재시도를 처리합니다. 기기 구독이 만료되면 삭제합니다. 기기 등록은 최대 10개이며 연결 코드가 필요합니다.

체크리스트 이름은 서버로 전송하지 않습니다. 서버에는 익명 반복 요일, 예정된 날짜, 오늘 완료 여부, 시간대, Web Push 구독과 해시된 기기 자격 증명을 저장합니다. 모든 API는 정해진 웹 Origin을 검사하며, 기기별 작업에는 해당 기기 자격 증명이 필요합니다.

오프라인 완료는 즉시 서버에 반영되지 않습니다. 이 경우 서비스 워커는 실제 로컬 기록을 읽어 잘못된 독촉 대신 완료 안내를 표시합니다. iOS의 사용자 표시 알림 정책 때문에 수신한 푸시를 조용히 버리지는 않습니다.

## 검증

```sh
npm test
npm --prefix push-server ci
node --test push-server/tests/runtime.test.js
```

API와 예약 작업의 테스트는 독립 저장소와 전송 어댑터를 사용합니다. 실제 Apple 푸시 수신은 iPhone 홈 화면 앱에서 알림을 허용한 뒤 테스트 알림으로 확인합니다. 서버 전송 성공만으로 실제 기기 수신을 보장하지 않습니다.

푸시를 끄면 서버 등록과 브라우저 구독을 해제합니다. 인터넷이 끊겼더라도 기기 구독 해제가 성공하면 이후 수신은 중단되며, 서버의 만료 등록은 다음 발송에서 정리됩니다. 인터넷과 운영체제의 집중 모드·알림 요약은 알림 도착에 영향을 줍니다.
