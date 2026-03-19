import json

def process_lawd_codes(file_path):
    lawd_map = {}
    
    with open(file_path, 'r', encoding='cp949') as f: # 보통 cp949 인코딩입니다
        next(f) # 헤더 스킵
        for line in f:
            parts = line.split('\t')
            if len(parts) < 3: continue
            
            code = parts[0].strip()
            name = parts[1].strip()
            status = parts[2].strip()
            
            # '존재'하는 코드만 사용하며, 앞 5자리(시군구)만 추출
            if status == '존재':
                lawd_5 = code[:5]
                # '서울특별시 종로구 청운동' -> '서울특별시 종로구'만 남기기
                name_parts = name.split()
                if len(name_parts) >= 2:
                    region_name = f"{name_parts[0]} {name_parts[1]}"
                    lawd_map[lawd_5] = region_name

    return lawd_map

# 실행 후 JSON 저장
result = process_lawd_codes('법정동코드 전체자료.txt')
with open('lawd_codes.json', 'w', encoding='utf-8') as f:
    json.dump(result, f, ensure_ascii=False, indent=2)