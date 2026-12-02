# Dial-In Brew 제품 기획

Dial-In Brew는 같은 원두로 핸드드립 두 잔을 내리고, 물 비율·온도·분쇄도 중 하나만 바꿔 비교하는 앱이다. 타이머의 단계별 누적 물 무게를 보고 두 잔을 차례로 내린 뒤, 더 마음에 든 레시피를 기록해 다음에 다시 사용한다.

- Android `com.seorilabs.dialinbrew`
- Google Play 무료, 영어 기본과 15개 지원 언어
- 검색어 `pour over coffee timer`, `coffee brew ratio`, `pour over recipe`
- 레시피와 추출 기록은 온디바이스 SQLite에 저장한다. 외부 데이터와 계정 없이 추출하고 비교할 수 있다.
- 광고는 완료 기록 목록 배너 하나다. 초기 90일은 Google Play Console과 AdMob Console에서 확인한다.

[Brew Journal](https://play.google.com/store/apps/details?id=com.edouardq.brew_journal)은 완료된 추출을 비교한다. [Odd Pour](https://play.google.com/store/apps/details?id=com.oddpour.app)는 레시피 복제와 비교를 지원한다. Dial-In Brew는 추출을 시작하기 전에 달라질 값 하나를 고르고, 타이머와 시음 결과를 이어 같은 레시피로 다시 내리게 한다.

첫 출시 동작과 인수조건은 [승인 설계](../design/2026-12-02-dial-in-brew-v1/design.md)에 둔다.
