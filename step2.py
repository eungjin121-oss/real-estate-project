import json

def filter_metropolitan():
    with open('lawd_codes.json', 'r', encoding='utf-8') as f:
        all_codes = json.load(f)
    
    # 수도권 코드(11, 41, 28)로 시작하는 것만 필터링
    metro_codes = {k: v for k, v in all_codes.items() if k.startswith(('11', '41', '28'))}
    
    with open('metro_lawd_codes.json', 'w', encoding='utf-8') as f:
        json.dump(metro_codes, f, ensure_ascii=False, indent=2)
    
    print(f"수도권 지역 {len(metro_codes)}개 추출 완료!")

filter_metropolitan()