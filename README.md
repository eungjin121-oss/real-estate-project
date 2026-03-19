# 수도권 아파트 실거래가 분석 시스템

수도권(서울/경기/인천) 아파트 실거래가 데이터를 공공 API에서 수집해 Supabase DB에 저장하고,
Next.js 웹앱으로 조회·분석하는 풀스택 시스템입니다.

---

## 프로젝트 구조

```
real-estate-project/
├── 법정동코드 전체자료.txt     # 행정안전부 법정동코드 원본 (CP949)
├── step1.py                    # 법정동코드 txt → lawd_codes.json
├── step2.py                    # 수도권 필터링 → metro_lawd_codes.json
├── insert_supabase.py          # regions 테이블 업로드
├── step3_ingestion.py          # API 수집 테스트 (상위 5개 지역)
├── step3_backfill.py           # 과거 데이터 백필 (2024-01 ~ 2025-01)
├── step3_yearly.py             # 최근 12개월 자동 수집 (정기 실행용)
├── lawd_codes.json             # 전국 법정동코드 맵
├── metro_lawd_codes.json       # 수도권 법정동코드 맵
└── real-estate-simulator/      # Next.js 프론트엔드
```

---

## 아키텍처

```
[공공데이터포털 API]
        │  아파트 실거래가 (RTMSDataSvcAptTradeDev)
        ▼
[Python 수집 스크립트]
  step3_yearly.py (cron 등으로 정기 실행)
        │
        ▼
[Supabase PostgreSQL]
  ├── regions          (법정동 코드)
  ├── apartments       (아파트 정보)
  ├── trades           (거래 내역)
  ├── apartment_avg_prices      (집계 뷰 - 목록 조회용)
  └── apartment_trade_details   (상세 뷰 - 모달 조회용)
        │
        ▼
[Next.js 웹앱 - real-estate-simulator]
  localhost:3000 (개발) / Vercel (배포 권장)
```

---

## 데이터 파이프라인 실행 순서

### 최초 세팅

```bash
pip install requests xmltodict supabase python-dateutil
```

**1단계 — 법정동코드 파싱**
```bash
python step1.py
# 출력: lawd_codes.json (전국 시군구 코드 맵)
```

**2단계 — 수도권 필터링**
```bash
python step2.py
# 출력: metro_lawd_codes.json (서울 11xxx / 경기 41xxx / 인천 28xxx)
```

**3단계 — regions 테이블 업로드**
```bash
python insert_supabase.py
# Supabase regions 테이블에 upsert
```

**4단계 — 아파트·거래 데이터 수집**
```bash
# 테스트 (상위 5개 지역, 2025년 12월만)
python step3_ingestion.py

# 과거 데이터 백필 (2024-01 ~ 2025-01, 수도권 전체)
python step3_backfill.py

# 최근 12개월 수집 (정기 실행용)
python step3_yearly.py
```

### 정기 수집 (cron 예시)
```cron
0 6 1 * *  /usr/bin/python3 /path/to/step3_yearly.py
```
매월 1일 오전 6시에 최근 12개월치 데이터를 재수집합니다.

---

## Supabase 테이블 구조

| 테이블 | 주요 컬럼 | 설명 |
|--------|-----------|------|
| `regions` | lawd_cd, city_name, district_name | 법정동 코드 목록 |
| `apartments` | id, name, jibun, lawd_cd, built_year | 아파트 기본 정보 |
| `trades` | apt_id, amount, area, deal_date, floor, is_cancelled | 실거래 내역 |
| `apartment_avg_prices` | (뷰) avg_amount, recent_avg_amount, old_avg_amount, trade_count | 목록 페이지용 집계 |
| `apartment_trade_details` | (뷰) apt_id, deal_date, amount, area, floor | 상세 모달용 거래 이력 |

---

## 공공 API 정보

- **엔드포인트**: `https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev`
- **파라미터**: `serviceKey`, `LAWD_CD` (5자리), `DEAL_YMD` (YYYYMM), `numOfRows=1000`
- **응답 형식**: XML → xmltodict으로 파싱
- **주요 필드**: aptNm, jibun, buildYear, dealYear, dealMonth, dealDay, dealAmount, excluUseAr, floor, cdealDay(취소일)
- **출처**: [공공데이터포털](https://www.data.go.kr) — 국토교통부 아파트매매 실거래자료

---

## 프론트엔드

[real-estate-simulator/README.md](./real-estate-simulator/README.md) 참고

**빠른 실행:**
```bash
cd real-estate-simulator
npm install
npm run dev   # http://localhost:3000
```

---

## 환경변수

### Python 스크립트
스크립트 상단에 직접 설정되어 있습니다 (`SUPABASE_URL`, `SUPABASE_KEY`, `SERVICE_KEY`).
운영 환경에서는 `.env` 파일 또는 환경변수로 분리하는 것을 권장합니다.

### Next.js
`real-estate-simulator/.env.local` 파일 생성:
```env
NEXT_PUBLIC_SUPABASE_URL=https://wwoukcwrhlffcdwwrbnw.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key_here
```

---

## 배포

### 프론트엔드 (Vercel 권장)
```bash
cd real-estate-simulator
npm run build   # 빌드 확인
```
Vercel에 배포 시 `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` 환경변수를 설정합니다.

### 데이터 파이프라인
Python 스크립트는 별도 서버 또는 GitHub Actions, Cloud Scheduler 등을 통해 정기 실행합니다.

---

## 기술 스택

| 구분 | 기술 |
|------|------|
| 데이터 수집 | Python 3, requests, xmltodict, supabase-py |
| 데이터베이스 | Supabase (PostgreSQL) |
| 프론트엔드 | Next.js 16, React 19, TypeScript |
| 스타일링 | Tailwind CSS v4 |
| DB 클라이언트 | @supabase/supabase-js |
