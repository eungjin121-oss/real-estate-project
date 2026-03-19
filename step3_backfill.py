import requests
import xmltodict
import json
import time
from supabase import create_client

# 1. 환경 설정
SUPABASE_URL = "https://wwoukcwrhlffcdwwrbnw.supabase.co"
SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind3b3VrY3dyaGxmZmNkd3dyYm53Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk5MzM1MjgsImV4cCI6MjA4NTUwOTUyOH0.KaIS7kyXeaQnBCTXqhnYtUHSxAsDQHwfV74xC9qbWTw"
SERVICE_KEY = "4cdf23c4f90617f1b3a9ddd1ce50cdf78e24f824247cb331e1cf578d07f3953e"

supabase = create_client(SUPABASE_URL, SUPABASE_KEY)

# 현재 DB 최솟값(2025-02-01) 이전 1년치: 2024년 2월 ~ 2025년 1월
TARGET_MONTHS = [
    "202401", "202402", "202403", "202404",
    "202405", "202406", "202407", "202408",
    "202409", "202410", "202411", "202412",
    "202501",
]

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

        # 중복 제거
        unique_apartments = {}
        for item in items:
            name = item['aptNm'].strip()
            jibun = item.get('jibun', '').strip() if item.get('jibun') else ''
            apt_key = (name, jibun, lawd_cd)
            if apt_key not in unique_apartments:
                unique_apartments[apt_key] = {
                    "name": name,
                    "jibun": jibun,
                    "lawd_cd": lawd_cd,
                    "built_year": int(item.get('buildYear', 0))
                }

        # 아파트 Upsert
        apt_res = supabase.table("apartments").upsert(
            list(unique_apartments.values()),
            on_conflict="name, jibun, lawd_cd"
        ).execute()
        
        apt_id_map = {f"{a['name']}_{a['jibun']}_{a['lawd_cd']}": a['id'] for a in apt_res.data}

        # 거래 내역 적재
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
        print(f"      [!] {lawd_cd}/{deal_ymd} 에러: {e}")

# 2. 메인 실행
if __name__ == "__main__":
    with open('metro_lawd_codes.json', 'r', encoding='utf-8') as f:
        metro_codes = json.load(f)

    print(f"[*] 백필 대상 월: {TARGET_MONTHS}")
    print(f"[*] 대상 지역 수: {len(metro_codes)}개")

    for code in metro_codes.keys():
        print(f"\n[>>>] {metro_codes[code]} ({code}) 시작")
        for month in TARGET_MONTHS:
            print(f"  [-] {month} 수집 중...", end="\r")
            fetch_and_save(code, month)
            time.sleep(0.2)
    
    print("\n\n[완료] 백필 완료! (2024-01 ~ 2025-01)")
