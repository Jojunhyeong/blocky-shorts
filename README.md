# Bix's Block Shop

매일 블록 애니메이션 쇼츠 3편(서로 다른 이야기: 45~58초 1편, 1분 반~2분 반 2편)을 올리고, 월·수·금에는 최근 3주 쇼츠 중 조회수가 가장 높은 이야기를 4~8분 롱폼으로 키워 올린다.

## 흐름
1. `generate.mjs`: Claude 가 쇼츠 대본(`stories/<날짜>/a|b|c.json`)과, 롱폼 요일이면 인기 쇼츠를 확장한 롱폼 대본(`long.json`)을 쓴다. 한국어 번역표는 `ko.md`. `validate.mjs` 검사를 통과할 때까지 고쳐 쓰게 한다.
2. `make.mjs`: Google TTS(Chirp 3 HD Puck)로 나레이션 → 음성 길이에 맞춰 컷·자막 시간표 → Remotion + Three.js 로 렌더 → 음량 -14 LUFS.
3. `upload.mjs`: 모두 비공개 + 공개 예약(미국 동부: 쇼츠 a 오전 10시, 쇼츠 b 오후 2시, 롱폼 오후 5시, 쇼츠 c 오후 7시 / 한국: 자정, 새벽 4시, 오전 7시, 오전 9시). 롱폼은 썸네일도 올린다. 롱폼 원작은 업로드된 쇼츠의 조회수(youtube.readonly)로 고른다.
4. `.github/workflows/daily.yml`: 매일 한국 시간 19:00 에 1~3 을 돌리고, `stories/` 를 저장소에 커밋한다.

## GitHub Secrets (Settings → Secrets and variables → Actions)
| 이름 | 값 |
|---|---|
| `ANTHROPIC_API_KEY` | Claude API 키 |
| `GOOGLE_TTS_API_KEY` | Google Cloud TTS API 키 |
| `YT_CLIENT_ID` | OAuth 클라이언트 ID(데스크톱 앱) |
| `YT_CLIENT_SECRET` | OAuth 클라이언트 보안 비밀번호 |
| `YT_REFRESH_TOKEN` | `tools/yt-auth.mjs` 로 받은 refresh token |

## 손으로 할 일
- 롱폼이 올라간 날, 원작 쇼츠에 "관련 동영상"(롱폼) 연결: YouTube API 가 지원하지 않아 Studio 에서 30초(실행 로그 끝에 어느 쇼츠인지 나온다).
- YouTube API 심사 전에는 올린 영상이 비공개로 묶일 수 있다 → Studio 에서 공개로 바꾼다.

## 로컬에서
```
npm ci
node validate.mjs stories/ep01-block-dog.json short
TTS=espeak node make.mjs stories/ep01-block-dog.json --stills 1,5   # 임시 음성으로 스틸만
node daily.mjs --no-upload                                           # 키가 있으면 전체(업로드 제외)
```
- 크롬은 headless 셸만 쓴다(일반 크롬은 프레임이 깨져 깜빡였다). `CHROME` 을 비우면 Remotion 이 내려받는다.
- 깨진 프레임 검사: `python3 -B tools/find-glitches.py out/x.mp4`
