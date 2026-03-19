# 수도권 아파트 시세 시뮬레이터

수도권 아파트 실거래가 데이터를 기반으로 **대출 한도 계산 + 매물 탐색**을 제공하는 Next.js 웹앱입니다.

---

## 주요 기능

### 대출 한도 계산기
- 보유자산 + 연소득 입력
- DSR 40% / 연 4% / 30년 원리금균등 기준으로 자동 계산
- 최대대출금액, 월 상환액, 총 매수한도 표시

### 아파트 목록 탐색
- **필터**: 시/구, 평수(10·20·30·40평대), 건축연도(신축·준신축·구축)
- **정렬**: 거래량순 / 가격 낮은순 / 가격 높은순 / 최신거래순
- 총 매수한도 이하 매물만 자동 필터링
- **무한 스크롤** (20개씩 페이지네이션)
- **대장 아파트** 카드: 지역 내 거래량 1위 별도 표시
- **저평가 뱃지**: 최근 3개월 평균이 이전(3~9개월) 대비 5% 이상 하락한 매물 표시

### 아파트 상세 모달
- **가격 추이 차트**: 월별 평균 가격 SVG 라인 차트
- **거래 내역 탭**: 최근 500건 거래 목록 (날짜·층수·금액)
- 네이버 부동산 바로가기 버튼

---

## 개발 환경 실행

```bash
npm install
npm run dev
```

`http://localhost:3000` 에서 확인합니다.

### 환경변수 설정

`.env.local` 파일을 생성합니다:
```env
NEXT_PUBLIC_SUPABASE_URL=https://wwoukcwrhlffcdwwrbnw.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key_here
```

---

## 기술 스택

| 항목 | 버전 |
|------|------|
| Next.js | 16.1.6 (App Router) |
| React | 19.2.3 |
| TypeScript | 5.x |
| Tailwind CSS | v4 |
| @supabase/supabase-js | ^2.93.3 |

---

## 프로젝트 구조

```
src/
├── app/
│   ├── layout.tsx      # 루트 레이아웃 (폰트, 메타데이터)
│   ├── page.tsx        # 메인 페이지 (모든 UI 로직 포함)
│   └── globals.css     # Tailwind 전역 스타일
└── lib/
    └── supabase.ts     # Supabase 클라이언트 초기화
```

---

## 데이터 연동

Supabase의 두 가지 뷰를 사용합니다:

**`apartment_avg_prices`** — 목록 페이지
- 필터/정렬 조건 적용 후 아파트별 집계 데이터 조회
- 컬럼: apt_id, name, city_name, district_name, pyeong, built_year, avg_amount, recent_avg_amount, old_avg_amount, trade_count, last_deal_date

**`apartment_trade_details`** — 상세 모달
- 특정 아파트의 거래 이력 조회 (최근 500건)
- 컬럼: apt_id, deal_date, amount, area, floor

---

## 대출 계산 공식

```
월 이자율 r = 0.04 / 12
기간 n = 360 (30년)
최대 월상환액 = 연소득 / 12 × 0.4   (DSR 40%)
최대대출금액 = 최대월상환액 × [r(1+r)^n] / [(1+r)^n - 1]의 역수
총 매수한도 = 보유자산 + 최대대출금액
```

---

## 배포

Vercel을 권장합니다:

```bash
npm run build  # 빌드 검증
```

Vercel 프로젝트 설정에서 환경변수 `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`를 추가합니다.
