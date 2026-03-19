# pip install supabase
import json
from supabase import create_client

# 1. 본인의 정보로 교체하세요
SUPABASE_URL = "https://wwoukcwrhlffcdwwrbnw.supabase.co"
SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind3b3VrY3dyaGxmZmNkd3dyYm53Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk5MzM1MjgsImV4cCI6MjA4NTUwOTUyOH0.KaIS7kyXeaQnBCTXqhnYtUHSxAsDQHwfV74xC9qbWTw"

def upload_metro_regions():
    # 클라이언트 생성
    supabase = create_client(SUPABASE_URL, SUPABASE_KEY)
    
    # 2. 필터링된 수도권 JSON 파일 읽기
    try:
        with open('metro_lawd_codes.json', 'r', encoding='utf-8') as f:
            metro_data = json.load(f)
    except FileNotFoundError:
        print("에러: 'metro_lawd_codes.json' 파일이 없습니다. 필터링 먼저 진행해 주세요.")
        return

    # 3. 데이터 포맷 변환 (JSON -> 리스트)
    insert_payload = []
    for code, full_name in metro_data.items():
        # '서울특별시 종로구' -> ['서울특별시', '종로구']
        parts = full_name.split(' ')
        city = parts[0]
        district = " ".join(parts[1:]) if len(parts) > 1 else ""
        
        insert_payload.append({
            "lawd_cd": code,
            "city_name": city,
            "district_name": district
        })

    # 4. Supabase에 Upsert (중복 시 업데이트)
    try:
        print(f"[*] 수도권 {len(insert_payload)}개 지역 정보 업로드 시작...")
        response = supabase.table("regions").upsert(insert_payload).execute()
        print("✅ 업로드 성공!")
    except Exception as e:
        print(f"❌ 업로드 실패: {e}")

if __name__ == "__main__":
    upload_metro_regions()