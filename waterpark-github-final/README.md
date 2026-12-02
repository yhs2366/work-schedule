# 워터파크 로테이션 계산기 - GitHub + Cloudflare Pages + Gemini AI

이 버전은 기존 계산기 화면/로테이션 계산을 유지하면서 사진 분석 API를 Cloudflare Pages Functions로 옮긴 모바일 PWA 버전입니다. 별도의 Node 서버(Render/Railway)는 필요하지 않습니다.

## GitHub에 올릴 파일

이 폴더의 **내용 전체**를 기존 GitHub 저장소의 루트에 업로드합니다. 기존 `index.html`은 이 버전으로 교체하고 `functions/api/analyze-roster.js`, `manifest.webmanifest`, `sw.js`, `icons/`도 함께 올립니다.

## 배포 구조

- 정적 웹앱: GitHub 저장소 → Cloudflare Pages
- AI API: `functions/api/analyze-roster.js` (Cloudflare Pages Function)
- AI 모델: Gemini API
- API 경로: `POST /api/analyze-roster`
- API 키: Cloudflare 환경변수 Secret에 저장 (GitHub 코드에 절대 넣지 않음)

> 중요: GitHub 저장소는 소스 코드 관리 역할을 합니다. GitHub Pages만으로는 이 서버 함수가 실행되지 않습니다. GitHub 저장소를 Cloudflare Pages에 연결해 배포해야 사진 AI 분석이 작동합니다.

## 배포 방법

1. 이 폴더의 모든 파일을 기존 GitHub 저장소 루트에 업로드/커밋합니다.
2. Cloudflare에 로그인한 뒤 Workers & Pages → Create application → Pages → Connect to Git을 선택합니다.
3. 기존 GitHub 저장소를 선택합니다.
4. Build settings는 다음과 같이 설정합니다.
   - Framework preset: None
   - Build command: 비워 둠
   - Build output directory: `.`
   - Root directory: `/` 또는 비워 둠
5. 첫 배포가 끝나면 Cloudflare Pages 프로젝트 → Settings → Variables and Secrets에서 Production 환경에 Secret을 추가합니다.
   - Name: `GEMINI_API_KEY`
   - Value: Google AI Studio에서 발급한 Gemini API 키
6. 필요하면 일반 변수 `GEMINI_MODEL`을 추가합니다. 기본값은 `gemini-3.8-flash`입니다.
7. 저장 후 새 배포를 실행합니다. 이후 GitHub 기본 브랜치에 push할 때마다 자동 배포됩니다.
8. 배포된 `https://프로젝트이름.pages.dev` 주소를 휴대폰으로 열고 홈 화면에 추가합니다.

Gemini API 키 발급: https://aistudio.google.com/apikey
Cloudflare Pages Git 연동 안내: https://developers.cloudflare.com/pages/get-started/git-integration/
Cloudflare Pages 환경변수/Secret 안내: https://developers.cloudflare.com/pages/functions/bindings/

## 모바일 설치

- Android Chrome: 배포 주소 접속 → 메뉴 → 앱 설치 또는 홈 화면에 추가
- iPhone Safari: 배포 주소 접속 → 공유 → 홈 화면에 추가
- PWA는 HTTPS 배포 주소에서 정상 설치할 수 있습니다.
- AI 사진 분석은 인터넷 연결이 필요합니다. 오프라인 캐시는 화면 파일만 대상으로 합니다.

## 로컬 개발 (선택)

Cloudflare Pages Functions를 로컬에서 실행하려면 Node.js가 설치된 환경에서 다음을 사용합니다.

```bash
npm install -g wrangler
cp .dev.vars.example .dev.vars
# .dev.vars에 실제 Gemini API 키 입력
npx wrangler pages dev .
```

`.dev.vars`는 절대 GitHub에 올리지 마세요.

## 사진 분석 동작

- JPG/JPEG, PNG, WEBP, GIF 지원
- 최대 업로드 크기 8MB
- 일반 포스트 / 슬라이드 / 로테이션 분리 추출
- 휴식1, 휴식2 등의 일반 포스트 항목은 일반 포스트 목록에 남겨 기존 휴식 계산에 사용
- AI 결과는 오인식 가능성이 있으므로 적용 전 반드시 이름/포스트를 확인
- 기존 계산기 로직은 일반 포스트 기준 30분 순환을 계산합니다. 슬라이드/로테이션은 별도 인식 그룹으로 표시하며, 해당 그룹의 시간별 순환 계산은 아직 포함하지 않습니다.

## 보안

- Gemini API 키는 Cloudflare의 Secret으로만 등록합니다.
- `.env`, `.dev.vars` 및 실제 API 키를 GitHub에 commit하지 마세요.
- 공개 사이트의 분석 API는 외부에서 호출될 수 있으므로 사용량/요금 제한을 Gemini/Cloudflare 대시보드에서 확인하세요.
