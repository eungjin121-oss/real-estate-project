import os
import requests
import xmltodict
import json
import time
import datetime
from dateutil.relativedelta import relativedelta
from supabase import create_client

# 1. 환경 설정 (환경변수 우선, 없으면 기본값)
SUPABASE_URL = os.environ.get("SUPABASE_URL", "https://wwoukcwrhlffcdwwrbnw.supabase.co")
SUPABASE_KEY = os.environ.get("SUPABASE_KEY", "")
SERVICE_KEY  = os.environ.get("SERVICE_KEY", "")

if not SUPABASE_KEY or not SERVICE_KEY:
    raise RuntimeError("SUPABASE_KEY 또는 SERVICE_KEY 환경변수가 설정되지 않았습니다.")

supabase = create_client(SUPABASE_URL, SUPABASE_KEY)

def get_target_months(months_count=12):
    """오늘 기준 이번달부터 과거 n개월의 YYYYMM 리스트 생성"""
    months = []
    start_date = datetime.datetime.now()
    for i in range(months_count):
        target_date = start_date - relativedelta(months=i)
        months.append(target_date.strftime('%Y%m'))
    return months

def fetch_and_save(lawd_cd, deal_ymd):
    url = 'https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev'
    params = {'serviceKey': SERVICE_KEY, 'LAWD_CD': lawd_cd, 'DEAL_YMD': deal_ymd, 'numOfRows': '1000'}
    
    try:
        response = requests.get(url, params=params, timeout=15)
        data_dict = xmltodict.parse(response.text)
        
        res_body = data_dict.get('response', {}).get('body')
        if not res_body: return
        items = res_body.get('items', {}).get('item', [])
        if not items: return
        if not isinstance(items, list): items = [items]

        # --- [수정] 중복 제거를 위한 딕셔너리 활용 ---
        unique_apartments = {}

        for item in items:
            name = item['aptNm'].strip()
            jibun = item.get('jibun', '').strip() if item.get('jibun') else ''
            # (이름, 지번, 지역코드)를 키로 사용하여 중복 제거
            apt_key = (name, jibun, lawd_cd)
            
            if apt_key not in unique_apartments:
                unique_apartments[apt_key] = {
                    "name": name,
                    "jibun": jibun,
                    "lawd_cd": lawd_cd,
                    "built_year": int(item.get('buildYear', 0))
                }

        # 1. 아파트 정보 한꺼번에 Upsert (중복이 제거된 리스트만 보냄)
        apt_res = supabase.table("apartments").upsert(
            list(unique_apartments.values()), 
            on_conflict="name, jibun, lawd_cd"
        ).execute()
        
        # ID 매핑 생성
        apt_id_map = {f"{a['name']}_{a['jibun']}_{a['lawd_cd']}": a['id'] for a in apt_res.data}

        # 2. 거래 내역 준비 및 적재
        trades_to_insert = []
        for item in items:
            key = f"{item['aptNm'].strip()}_{item.get('jibun', '').strip() if item.get('jibun') else ''}_{lawd_cd}"
            apt_id = apt_id_map.get(key)
            if not apt_id: continue

            deal_date = f"{item['dealYear']}-{int(item['dealMonth']):02d}-{int(item['dealDay']):02d}"
            trades_to_insert.append({
                "apt_id": apt_id,
                "amount": int(item['dealAmount'].replace(',', '').strip()),
                "area": float(item['excluUseAr']),
                "deal_date": deal_date,
                "floor": int(item.get('floor', 0)),
                "is_cancelled": True if item.get('cdealDay') and item.get('cdealDay').strip() else False
            })

        if trades_to_insert:
            supabase.table("trades").insert(trades_to_insert).execute()
            
    except Exception as e:
        # Traceback까지 보고 싶다면 상세 에러 출력
        print(f"      [!] {lawd_cd}/{deal_ymd} 에러: {e}")

# 2. 메인 실행 루프
if __name__ == "__main__":
    with open('metro_lawd_codes.json', 'r', encoding='utf-8') as f:
        metro_codes = json.load(f)

    # 최근 12개월 (데이터가 있는 1월부터 과거로)
    target_months = get_target_months(12)
    print(f"[*] 수집 대상 월: {target_months}")

    for code in metro_codes.keys():
        print(f"\n[>>>] {metro_codes[code]} ({code}) 시작")
        for month in target_months:
            # 실시간 진행 상황 표시
            print(f"  [-] {month} 수집 중...", end="\r")
            fetch_and_save(code, month)
            time.sleep(0.2) # 속도를 조금 올렸습니다.
    
    print("\n\n✅ 수도권 1년치 데이터 적재 성공!")