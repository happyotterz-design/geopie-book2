# 지오피 2 원고실

집필진이 공통 규칙, 전체 원고, 내 피드백 현황, e북 미리보기, 색인, 지도를 보는 사이트입니다.

## 자료 바꾸기

`data/` 폴더가 화면에 나오는 내용입니다.

| 파일 | 내용 |
|---|---|
| `manuscripts.json` | 원고 목록, 권과 챕터, 업로드 날짜, 다루는 지역, 색인 용어 |
| `feedback.json` | 원고별 수정 요청과 처리 상태 |
| `text.json` | e북 본문 (글만) |
| `maps.json` | 세계지도와 한국지도 |

분류표나 피드백 엑셀이 바뀌면 다시 만듭니다. (`pip install openpyxl` 필요)

    python3 tools/build.py 분류안.xlsx 피드백폴더 [본문.json]

- 피드백 엑셀의 ‘처리’ 칸을 채우면 반영 개수가 올라갑니다.
- 업로드 날짜는 `tools/posts.csv`(패들렛 글 순번, 처음 올린 날, 파일 올린 날), 원고와 글의 연결과 지역은 `tools/links.txt`, 색인 용어는 `tools/terms.txt`에 있습니다.
- `links.txt`와 `terms.txt`의 첫 칸은 분류표의 연번입니다. 연번이 바뀌면 함께 고쳐야 합니다.

지도 자료: Natural Earth(world-atlas), 통계청 행정구역 경계 2018(southkorea-maps).
