import requests
import xmltodict
import json
import time
from supabase import create_client

# 1. 환경 설정 (아까 확인한 본인의 정보)
SUPABASE_URL = "https://wwoukcwrhlffcdwwrbnw.supabase.co"
SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind3b3VrY3dyaGxmZmNkd3dyYm53Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk5MzM1MjgsImV4cCI6MjA4NTUwOTUyOH0.KaIS7kyXeaQnBCTXqhnYtUHSxAsDQHwfV74xC9qbWTw"
SERVICE_KEY = "4cdf23c4f90617f1b3a9ddd1ce50cdf78e24f824247cb331e1cf578d07f3953e"

supabase = create_client(SUPABASE_URL, SUPABASE_KEY)

def fetch_and_save(lawd_cd, deal_ymd):
    # 브라우저에서 성공했던 신규 API 주소입니다.
    url = 'https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev'
    params = {
        'serviceKey': SERVICE_KEY,
        'LAWD_CD': lawd_cd,
        'DEAL_YMD': deal_ymd,
        'numOfRows': '1000',
        'pageNo': '1'
    }
    
    try:
        response = requests.get(url, params=params, timeout=15)
        data_dict = xmltodict.parse(response.text)
        
        # XML 구조에 따라 아이템 추출
        items = data_dict.get('response', {}).get('body', {}).get('items', {}).get('item', [])
        if not items: 
            print(f"[-] {lawd_cd} 지역: 데이터가 없습니다.")
            return
        if not isinstance(items, list): items = [items]

        for item in items:
            # A. 아파트 정보 Upsert (중복 방지)
            apt_data = {
                "name": item['aptNm'].strip(),
                "jibun": item.get('jibun', '').strip() if item.get('jibun') else '',
                "lawd_cd": lawd_cd,
                "built_year": int(item.get('buildYear', 0))
            }
            apt_res = supabase.table("apartments").upsert(apt_data, on_conflict="name, jibun, lawd_cd").execute()
            apt_id = apt_res.data[0]['id']

            # B. 거래 내역 Insert
            deal_date = f"{item['dealYear']}-{int(item['dealMonth']):02d}-{int(item['dealDay']):02d}"
            trade_data = {
                "apt_id": apt_id,
                "amount": int(item['dealAmount'].replace(',', '').strip()), # '63,400' -> 63400
                "area": float(item['excluUseAr']),
                "deal_date": deal_date,
                "floor": int(item.get('floor', 0)),
                "is_cancelled": True if item.get('cdealDay') and item.get('cdealDay').strip() else False
            }
            supabase.table("trades").insert(trade_data).execute()

        print(f"[*] {lawd_cd} 지역: {len(items)}건 적재 완료")

    except Exception as e:
        print(f"Error processing {lawd_cd}: {e}")

# 2. 실행 (수도권 상위 5개 지역 우선 테스트)
with open('metro_lawd_codes.json', 'r', encoding='utf-8') as f:
    metro_codes = json.load(f)

target_month = "202512" # 2025년 12월 데이터
for code in list(metro_codes.keys())[:5]:
    print(f"[*] {metro_codes[code]} ({code}) 작업 시작...")
    fetch_and_save(code, target_month)
    time.sleep(1) # API 부하 방지

print("✅ 모든 작업이 완료되었습니다!")