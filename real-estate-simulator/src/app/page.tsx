'use client';
import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';

// 상수 데이터 (지역/평수)
const REGION_DATA: { [key: string]: string[] } = {
  "전체": [],
  "서울특별시": ["강남구", "강동구", "강북구", "강서구", "관악구", "광진구", "구로구", "금천구", "노원구", "도봉구", "동대문구", "동작구", "마포구", "서대문구", "서초구", "성동구", "성북구", "송파구", "양천구", "영등포구", "용산구", "은평구", "종로구", "중구", "중랑구"],
  "경기도": ["수원시", "성남시", "의정부시", "안양시", "부천시", "광명시", "평택시", "동두천시", "안산시", "고양시", "과천시", "구리시", "남양주시", "오산시", "시흥시", "군포시", "의왕시", "하남시", "용인시", "파주시", "이천시", "안성시", "김포시", "화성시", "광주시", "양주시", "포천시", "여주시"],
  "인천광역시": ["중구", "동구", "미추홀구", "연수구", "남동구", "부평구", "계양구", "서구", "강화군", "옹진군"]
};

const PYEONG_RANGES = [
  { label: "10평대", min: 10, max: 20 },
  { label: "20평대", min: 20, max: 30 },
  { label: "30평대", min: 30, max: 40 },
  { label: "40평대 이상", min: 40, max: 999 },
];

const SORT_OPTIONS = [
  { label: "거래량순", col: "trade_count" as const },
  { label: "가격 낮은순", col: "avg_amount" as const, asc: true },
  { label: "가격 높은순", col: "avg_amount" as const },
  { label: "최신거래순", col: "last_deal_date" as const },
];

const YEAR = new Date().getFullYear();
const BUILD_AGE_FILTERS = [
  { label: "신축", desc: "10년 이내", minYear: YEAR - 10 },
  { label: "준신축", desc: "10~20년", minYear: YEAR - 20, maxYear: YEAR - 10 },
  { label: "구축", desc: "20년 초과", maxYear: YEAR - 20 },
];

// 가격 추이 SVG 차트 컴포넌트 (월별 평균으로 집계)
function PriceChart({ data }: { data: { deal_date: string; amount: number }[] }) {
  if (data.length < 2) return (
    <div className="flex items-center justify-center h-32 text-gray-300 text-xs font-bold">데이터가 부족합니다</div>
  );

  // 월별 평균으로 집계
  const monthMap: { [key: string]: number[] } = {};
  data.forEach(d => {
    const month = d.deal_date.slice(0, 7); // "YYYY-MM"
    if (!monthMap[month]) monthMap[month] = [];
    monthMap[month].push(d.amount);
  });
  const sorted = Object.entries(monthMap)
    .map(([month, amounts]) => ({
      deal_date: month,
      amount: Math.round(amounts.reduce((a, b) => a + b, 0) / amounts.length),
    }))
    .sort((a, b) => a.deal_date.localeCompare(b.deal_date));

  if (sorted.length < 2) return (
    <div className="flex items-center justify-center h-32 text-gray-300 text-xs font-bold">데이터가 부족합니다</div>
  );

  const amounts = sorted.map(d => d.amount);
  const minVal = Math.min(...amounts);
  const maxVal = Math.max(...amounts);
  const range = maxVal - minVal || 1;

  const W = 400, H = 120, PAD = 16;
  const pts = sorted.map((d, i) => {
    const x = PAD + (i / (sorted.length - 1)) * (W - PAD * 2);
    const y = PAD + (1 - (d.amount - minVal) / range) * (H - PAD * 2);
    return { x, y, ...d };
  });

  const polyline = pts.map(p => `${p.x},${p.y}`).join(' ');
  const area = `M${pts[0].x},${H} ` + pts.map(p => `L${p.x},${p.y}`).join(' ') + ` L${pts[pts.length-1].x},${H} Z`;
  const labelPts = [pts[0], pts[pts.length - 1]];

  return (
    <div className="w-full overflow-hidden">
      <svg viewBox={`0 0 ${W} ${H + 28}`} className="w-full" style={{ height: 140 }}>
        <defs>
          <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((t, i) => (
          <line key={i} x1={PAD} y1={PAD + t * (H - PAD * 2)} x2={W - PAD} y2={PAD + t * (H - PAD * 2)}
            stroke="#f3f4f6" strokeWidth="1" />
        ))}
        <path d={area} fill="url(#chartGrad)" />
        <polyline points={polyline} fill="none" stroke="#3b82f6" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {labelPts.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r={4} fill="#3b82f6" />
            <text x={p.x} y={H + 18} textAnchor="middle" fontSize="9" fill="#9ca3af" fontWeight="bold">
              {p.deal_date}
            </text>
            <text x={p.x} y={p.y - 8} textAnchor="middle" fontSize="9" fill="#3b82f6" fontWeight="bold">
              {(p.amount / 10000).toFixed(1)}억
            </text>
          </g>
        ))}
        {(() => {
          const maxPt = pts.reduce((a, b) => a.amount > b.amount ? a : b);
          if (maxPt === labelPts[0] || maxPt === labelPts[1]) return null;
          return (
            <g>
              <circle cx={maxPt.x} cy={maxPt.y} r={3.5} fill="#f59e0b" />
              <text x={maxPt.x} y={maxPt.y - 7} textAnchor="middle" fontSize="8" fill="#f59e0b" fontWeight="bold">
                {(maxPt.amount / 10000).toFixed(1)}억
              </text>
            </g>
          );
        })()}
      </svg>
      <p className="text-center text-[9px] text-gray-300 font-bold mt-1">월별 평균 · {sorted.length}개월 데이터</p>
    </div>
  );
}

export default function Home() {
  const [assets, setAssets] = useState(20000);
  const [income, setIncome] = useState(6000);
  const [selectedCity, setSelectedCity] = useState("서울특별시");
  const [selectedDistrict, setSelectedDistrict] = useState("전체");
  const [selectedPyeong, setSelectedPyeong] = useState("20평대");

  const [results, setResults] = useState<any[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);

  const [selectedBuildAge, setSelectedBuildAge] = useState("전체");
  const [selectedSort, setSelectedSort] = useState("거래량순");
  const [showUndervalued, setShowUndervalued] = useState(false);
  const [totalCount, setTotalCount] = useState<number | null>(null);

  const [selectedApt, setSelectedApt] = useState<any>(null);
  const [tradeHistory, setTradeHistory] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [modalTab, setModalTab] = useState<'list' | 'chart'>('chart');

  const observer = useRef<IntersectionObserver | null>(null);
  const PAGE_SIZE = 20;

  // DSR 40% 기준 최대 매수 한도 계산 (만원 단위)
  const RATE = 0.04 / 12;
  const MONTHS = 360;
  const monthlyIncome = income / 12;
  const maxPmt = monthlyIncome * 0.4;
  const annuityFactor = (1 - Math.pow(1 + RATE, -MONTHS)) / RATE;
  const maxLoan = Math.round(maxPmt * annuityFactor / 100) * 100;
  const actualPmt = Math.round(maxLoan * RATE / (1 - Math.pow(1 + RATE, -MONTHS)));
  const totalBudget = assets + maxLoan; // 필터링 기준 = 매수 한도

  const openNaverRealEstate = (name: string, district: string) => {
    const query = encodeURIComponent(`${district} ${name}`);
    window.open(`https://search.naver.com/search.naver?query=${query}`, '_blank');
  };

  const fetchTradeHistory = async (aptId: string, area: number) => {
    setHistoryLoading(true);
    setTradeHistory([]);
    const pyeong = Math.round(area * 0.3025);
    // 차트용: 2년치 전체 데이터 (최대 500건)
    const { data } = await supabase
      .from('apartment_trade_details')
      .select('*')
      .eq('apt_id', aptId)
      .gte('area', (pyeong - 0.5) / 0.3025)
      .lt('area', (pyeong + 0.5) / 0.3025)
      .order('deal_date', { ascending: false })
      .limit(500);
    if (data) setTradeHistory(data);
    setHistoryLoading(false);
  };

  const fetchApartments = useCallback(async (pageNum: number, isNewSearch: boolean) => {
    setLoading(true);
    const from = pageNum * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    let query = supabase.from('apartment_avg_prices').select('*', { count: 'exact' }).lte('avg_amount', totalBudget);

    if (selectedCity !== "전체") query = query.eq('city_name', selectedCity);
    if (selectedDistrict !== "전체") query = query.ilike('district_name', `%${selectedDistrict}%`);
    if (selectedPyeong !== "전체") {
      const range = PYEONG_RANGES.find(r => r.label === selectedPyeong);
      if (range) query = query.gte('pyeong', range.min).lt('pyeong', range.max);
    }
    if (selectedBuildAge !== "전체") {
      const ageFilter = BUILD_AGE_FILTERS.find(f => f.label === selectedBuildAge);
      if (ageFilter) {
        if (ageFilter.minYear) query = query.gte('built_year', ageFilter.minYear);
        if (ageFilter.maxYear) query = query.lt('built_year', ageFilter.maxYear);
      }
    }

    // 정렬 옵션 적용
    const sortOpt = SORT_OPTIONS.find(s => s.label === selectedSort) ?? SORT_OPTIONS[0];
    const { data, error, count } = await query
      .order(sortOpt.col, { ascending: sortOpt.asc ?? false })
      .range(from, to);

    if (!error && data) {
      if (isNewSearch) {
        setResults(data);
        if (count !== null) setTotalCount(count);
      } else {
        setResults(prev => [...prev, ...data]);
      }
      setHasMore(data.length === PAGE_SIZE);
    }
    setLoading(false);
  }, [totalBudget, selectedCity, selectedDistrict, selectedPyeong, selectedBuildAge, selectedSort]);

  useEffect(() => {
    setPage(0);
    setHasMore(true);
    setTotalCount(null);
    fetchApartments(0, true);
  }, [assets, income, selectedCity, selectedDistrict, selectedPyeong, selectedBuildAge, selectedSort, fetchApartments]);

  // ✅ 무한 스크롤 감지 로직
  const lastElementRef = useCallback((node: HTMLDivElement) => {
    if (loading) return;
    if (observer.current) observer.current.disconnect();
    observer.current = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting && hasMore) {
        setPage(prev => {
          const nextPage = prev + 1;
          fetchApartments(nextPage, false);
          return nextPage;
        });
      }
    });
    if (node) observer.current.observe(node);
  }, [loading, hasMore, fetchApartments]);

  const leaderApt = results.length > 0 ? results[0] : null;
  // 대장 아파트를 제외한 나머지 리스트 (저평가 필터 적용)
  const allOtherApts = results.slice(leaderApt ? 1 : 0);
  const otherApts = showUndervalued
    ? allOtherApts.filter(apt => apt.old_avg_amount > 0 && apt.recent_avg_amount > 0 && apt.recent_avg_amount < apt.old_avg_amount * 0.95)
    : allOtherApts;

  return (
    <main className="p-4 md:p-8 max-w-4xl mx-auto font-sans bg-gray-50 min-h-screen pb-20">
      <header className="text-center mb-10 font-black text-3xl text-gray-900 italic uppercase">
        부동산 시세 분석
      </header>

      {/* 필터 섹션 */}
      <section className="space-y-6 mb-10 p-8 bg-white rounded-[2.5rem] shadow-xl border border-gray-100">
        <div className="grid grid-cols-2 gap-6">
          <div className="space-y-1">
            <label className="text-[10px] font-black text-gray-400 ml-1 uppercase">보유자산 (만원)</label>
            <input type="number" value={assets} onChange={(e) => setAssets(Number(e.target.value))} className="w-full p-4 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-500 font-bold" />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black text-gray-400 ml-1 uppercase">연소득 (만원)</label>
            <input type="number" value={income} onChange={(e) => setIncome(Number(e.target.value))} className="w-full p-4 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-500 font-bold" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <select value={selectedCity} onChange={(e) => { setSelectedCity(e.target.value); setSelectedDistrict("전체"); }} className="p-4 bg-gray-50 border-none rounded-2xl text-sm font-bold">
            {Object.keys(REGION_DATA).map(city => <option key={city} value={city}>{city}</option>)}
          </select>
          <select value={selectedDistrict} onChange={(e) => setSelectedDistrict(e.target.value)} disabled={selectedCity === "전체"} className="p-4 bg-gray-50 border-none rounded-2xl text-sm font-bold">
            <option value="전체">전체 지역</option>
            {selectedCity !== "전체" && REGION_DATA[selectedCity].map(dist => <option key={dist} value={dist}>{dist}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap gap-2 pt-2">
          {[{ label: "전체" }, ...PYEONG_RANGES].map((range) => (
            <button key={range.label} onClick={() => setSelectedPyeong(range.label)} className={`px-5 py-2.5 rounded-full text-xs font-black transition-all ${selectedPyeong === range.label ? "bg-blue-600 text-white shadow-lg scale-105" : "bg-gray-100 text-gray-500 hover:bg-gray-200"}`}>{range.label}</button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {[{ label: "전체" }, ...BUILD_AGE_FILTERS].map((f) => (
            <button key={f.label} onClick={() => setSelectedBuildAge(f.label)}
              className={`px-5 py-2.5 rounded-full text-xs font-black transition-all ${selectedBuildAge === f.label ? "bg-violet-600 text-white shadow-lg scale-105" : "bg-gray-100 text-gray-500 hover:bg-gray-200"}`}>
              {f.label}{'desc' in f ? ` · ${f.desc}` : ''}
            </button>
          ))}
        </div>
        {/* 대출 계산기 — DSR 40% 기준, 연 4%, 30년 원리금균등 */}
        <div className="mt-4 pt-4 border-t border-gray-50">
          <p className="text-gray-400 text-[10px] font-black uppercase tracking-[0.2em] mb-3 text-center">대출 계산기 · 연소득 기준 DSR 40% / 연 4% / 30년</p>
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-blue-50 rounded-2xl p-3 text-center">
              <p className="text-[9px] font-black text-blue-400 uppercase mb-1">최대 대출</p>
              <p className="text-base font-black text-blue-700">{(maxLoan / 10000).toFixed(1)}억</p>
            </div>
            <div className="bg-emerald-50 rounded-2xl p-3 text-center">
              <p className="text-[9px] font-black text-emerald-400 uppercase mb-1">월 상환액</p>
              <p className="text-base font-black text-emerald-700">{actualPmt.toFixed(0)}만</p>
            </div>
            <div className="bg-violet-50 rounded-2xl p-3 text-center">
              <p className="text-[9px] font-black text-violet-400 uppercase mb-1">매수 한도</p>
              <p className="text-base font-black text-violet-700">{(totalBudget / 10000).toFixed(1)}억</p>
            </div>
          </div>
        </div>
      </section>

      {/* 대장 아파트 섹션 */}
      {leaderApt && !loading && (
        <section className="mb-12">
          <div className="flex items-center gap-2 mb-4 px-2 text-emerald-500">
            <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <h2 className="text-xs font-black uppercase tracking-widest">거래량 1위</h2>
          </div>
          {(() => {
            const leaderChange = (leaderApt.recent_avg_amount > 0 && leaderApt.old_avg_amount > 0)
              ? Math.round((leaderApt.recent_avg_amount - leaderApt.old_avg_amount) / leaderApt.old_avg_amount * 100)
              : null;
            return (
              <article
                onClick={() => { setSelectedApt(leaderApt); fetchTradeHistory(leaderApt.apt_id, leaderApt.area); setModalTab('chart'); }}
                className="relative overflow-hidden p-10 bg-gray-900 text-white rounded-[3rem] shadow-2xl cursor-pointer group hover:scale-[1.01] transition-all"
              >
                <div className="absolute top-[-20%] right-[-10%] w-80 h-80 bg-blue-500/20 rounded-full blur-[100px]"></div>
                <div className="relative z-10 flex justify-between items-end">
                  <div>
                    <h3 className="text-3xl font-black mb-3">{leaderApt.name}</h3>
                    <p className="text-gray-400 font-medium mb-6">{leaderApt.city_name} {leaderApt.district_name}</p>
                    <div className="flex gap-2 flex-wrap">
                      <span className="px-4 py-1.5 bg-white/10 rounded-xl text-[10px] font-black">{Math.round(leaderApt.area * 0.3025)}평</span>
                      <span className="px-4 py-1.5 bg-emerald-500/20 text-emerald-400 rounded-xl text-[10px] font-black">연 {leaderApt.trade_count}건</span>
                      {leaderApt.built_year > 0 && (
                        <span className="px-4 py-1.5 bg-violet-500/20 text-violet-300 rounded-xl text-[10px] font-black">{leaderApt.built_year}년</span>
                      )}
                      {leaderChange !== null && (
                        <span className={`px-4 py-1.5 rounded-xl text-[10px] font-black ${leaderChange > 0 ? 'bg-red-500/20 text-red-300' : leaderChange < 0 ? 'bg-blue-500/20 text-blue-300' : 'bg-white/10 text-gray-300'}`}>
                          {leaderChange > 0 ? `▲ ${leaderChange}%` : leaderChange < 0 ? `▼ ${Math.abs(leaderChange)}%` : '→ 보합'}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    {leaderApt.recent_avg_amount > 0 ? (
                      <>
                        <p className="text-4xl font-black italic">{(leaderApt.recent_avg_amount / 10000).toFixed(1)}억</p>
                        <p className="text-[10px] text-gray-500 mt-1 font-bold">평균 {(leaderApt.avg_amount / 10000).toFixed(1)}억</p>
                      </>
                    ) : (
                      <p className="text-4xl font-black italic">{(leaderApt.avg_amount / 10000).toFixed(1)}억</p>
                    )}
                  </div>
                </div>
              </article>
            );
          })()}
        </section>
      )}

      {/* 결과 리스트 (무한 스크롤 수정됨) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between px-2 mb-3">
          <div className="flex items-center gap-2">
            <h2 className="font-black text-xl text-gray-800 uppercase tracking-tighter">추천 아파트</h2>
            {totalCount !== null && (
              <span className="px-2.5 py-1 bg-gray-100 text-gray-500 text-[10px] font-black rounded-full">총 {totalCount.toLocaleString()}건</span>
            )}
          </div>
          <button
            onClick={() => {
              setSelectedCity("서울특별시");
              setSelectedDistrict("전체");
              setSelectedPyeong("20평대");
              setSelectedBuildAge("전체");
              setSelectedSort("거래량순");
              setShowUndervalued(false);
            }}
            className="px-3 py-1.5 rounded-full text-[10px] font-black bg-gray-100 text-gray-400 hover:bg-gray-200 transition-all"
          >↺ 초기화</button>
        </div>
        {/* 정렬 + 저평가 필터 */}
        <div className="flex items-center gap-1.5 px-2 mb-4 flex-wrap">
          {SORT_OPTIONS.map(opt => (
            <button key={opt.label} onClick={() => setSelectedSort(opt.label)}
              className={`px-3 py-1.5 rounded-full text-[10px] font-black transition-all ${selectedSort === opt.label ? 'bg-gray-900 text-white shadow' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}>
              {opt.label}
            </button>
          ))}
          <div className="w-px h-4 bg-gray-200 mx-1" />
          <button
            onClick={() => setShowUndervalued(v => !v)}
            className={`px-3 py-1.5 rounded-full text-[10px] font-black transition-all ${showUndervalued ? 'bg-amber-400 text-white shadow-lg' : 'bg-amber-50 text-amber-500 hover:bg-amber-100'}`}
          >⚡ 저평가만</button>
        </div>
        {otherApts.map((apt, index) => {
          // 저평가: 최근 3개월 평균이 이전(3~9개월전) 평균보다 5% 이상 낮은 경우 (가격이 실제로 하락한 아파트)
          const isUndervalued = apt.recent_avg_amount > 0 && apt.old_avg_amount > 0 && apt.recent_avg_amount < apt.old_avg_amount * 0.95;
          // 가격 변동률: 최근 3개월 평균 vs 3~9개월 전 평균
          const priceChange = (apt.recent_avg_amount > 0 && apt.old_avg_amount > 0)
            ? Math.round((apt.recent_avg_amount - apt.old_avg_amount) / apt.old_avg_amount * 100)
            : null;

          return (
            <article
              key={`${apt.apt_id}-${apt.area}-${index}`}
              ref={index === otherApts.length - 1 ? lastElementRef : null}
              onClick={() => { setSelectedApt(apt); fetchTradeHistory(apt.apt_id, apt.area); setModalTab('chart'); }}
              className={`p-8 bg-white border rounded-[2.5rem] transition-all cursor-pointer relative group ${isUndervalued ? 'border-amber-400 ring-2 ring-amber-400' : 'border-gray-100 hover:border-blue-400 hover:shadow-2xl'
                }`}
            >
              {isUndervalued && (
                <div className="absolute top-4 right-8 px-3 py-1 bg-amber-400 text-white text-[10px] font-black rounded-full shadow-lg animate-bounce">
                  ⚡ 저평가 {Math.round((1 - apt.recent_avg_amount / apt.old_avg_amount) * 100)}%↓
                </div>
              )}
              <div className="flex justify-between items-center">
                <div className="flex-1">
                  <h3 className="font-bold text-xl group-hover:text-blue-600 mb-1 transition-colors">{apt.name}</h3>
                  <p className="text-gray-400 text-xs mb-4">{apt.city_name} {apt.district_name}</p>
                  <div className="flex gap-3 flex-wrap">
                    <span className="px-3 py-1 bg-emerald-50 text-emerald-600 text-[10px] font-black rounded-full">연 {apt.trade_count}건</span>
                    <span className="px-3 py-1 bg-blue-50 text-blue-600 text-[10px] font-black rounded-full">{Math.round(apt.area * 0.3025)}평</span>
                    {apt.built_year > 0 && (
                      <span className={`px-3 py-1 text-[10px] font-black rounded-full ${apt.built_year >= YEAR - 10 ? 'bg-violet-50 text-violet-600' : apt.built_year >= YEAR - 20 ? 'bg-indigo-50 text-indigo-500' : 'bg-gray-100 text-gray-400'}`}>
                        {apt.built_year}년 · {YEAR - apt.built_year}년차
                      </span>
                    )}
                    {priceChange !== null && (
                      <span className={`px-3 py-1 text-[10px] font-black rounded-full ${priceChange > 0 ? 'bg-red-50 text-red-500' : priceChange < 0 ? 'bg-blue-50 text-blue-500' : 'bg-gray-100 text-gray-400'}`}>
                        {priceChange > 0 ? `▲ ${priceChange}%` : priceChange < 0 ? `▼ ${Math.abs(priceChange)}%` : '→ 보합'}
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  {apt.recent_avg_amount > 0 ? (
                    <>
                      <p className="text-2xl font-black text-gray-900">{(apt.recent_avg_amount / 10000).toFixed(1)}억</p>
                      <p className="text-[10px] text-gray-300 mt-0.5 font-bold">평균 {(apt.avg_amount / 10000).toFixed(1)}억</p>
                    </>
                  ) : (
                    <p className="text-2xl font-black text-gray-900">{(apt.avg_amount / 10000).toFixed(1)}억</p>
                  )}
                  <p className="text-[10px] text-gray-300 mt-1 font-bold italic">{apt.last_deal_date}</p>
                </div>
              </div>
            </article>
          );
        })}
        {loading && <div className="text-center py-20 font-black text-gray-300 animate-pulse italic">불러오는 중...</div>}
      </section>

      {/* 상세 모달 (생략된 부분 없이 모두 포함) */}
      {selectedApt && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-[3rem] p-10 shadow-2xl animate-in slide-in-from-bottom duration-500 max-h-[90vh] overflow-y-auto">
            {/* 헤더 */}
            <div className="flex justify-between items-start mb-6 border-b border-gray-50 pb-6">
              <div>
                <h2 className="text-3xl font-black text-gray-900 mb-1">{selectedApt.name}</h2>
                <div className="flex items-center gap-2 mt-1">
                  <p className="text-blue-600 font-black text-xs uppercase tracking-widest">{Math.round(selectedApt.area * 0.3025)}평형 실거래 기록</p>
                  {selectedApt.built_year > 0 && (
                    <span className={`px-2 py-0.5 text-[10px] font-black rounded-full ${selectedApt.built_year >= YEAR - 10 ? 'bg-violet-100 text-violet-600' : selectedApt.built_year >= YEAR - 20 ? 'bg-indigo-100 text-indigo-500' : 'bg-gray-100 text-gray-500'}`}>
                      {selectedApt.built_year}년 준공
                    </span>
                  )}
                </div>
              </div>
              <button onClick={() => setSelectedApt(null)} className="p-3 bg-gray-100 rounded-full hover:bg-gray-200 transition-all">✕</button>
            </div>
            {/* 탭 */}
            <div className="flex gap-2 mb-5">
              <button
                onClick={() => setModalTab('chart')}
                className={`flex-1 py-2.5 rounded-2xl text-xs font-black transition-all ${modalTab === 'chart' ? 'bg-blue-600 text-white shadow-md' : 'bg-gray-100 text-gray-400 hover:bg-gray-200'}`}
              >📈 가격 추이</button>
              <button
                onClick={() => setModalTab('list')}
                className={`flex-1 py-2.5 rounded-2xl text-xs font-black transition-all ${modalTab === 'list' ? 'bg-blue-600 text-white shadow-md' : 'bg-gray-100 text-gray-400 hover:bg-gray-200'}`}
              >📋 거래 목록</button>
            </div>
            {/* 탭 콘텐츠 */}
            {historyLoading ? (
              <div className="flex items-center justify-center h-36 font-bold text-gray-300 animate-pulse italic text-sm">불러오는 중...</div>
            ) : modalTab === 'chart' ? (
              <div className="mb-6 bg-gray-50 rounded-3xl p-4">
                <PriceChart data={tradeHistory} />
                {/* 최근가 vs 평균 비교 */}
                {selectedApt.recent_avg_amount > 0 && selectedApt.old_avg_amount > 0 && (
                  <div className="mt-3 mb-2 px-1 flex items-center gap-2">
                    <div className="flex-1 bg-white rounded-2xl p-3 text-center border border-gray-100">
                      <p className="text-[9px] text-gray-400 font-black uppercase mb-0.5">최근 3개월</p>
                      <p className="text-sm font-black text-gray-900">{(selectedApt.recent_avg_amount / 10000).toFixed(1)}억</p>
                    </div>
                    <div className={`px-2 py-1 rounded-xl text-[10px] font-black ${
                      selectedApt.recent_avg_amount > selectedApt.old_avg_amount ? 'bg-red-50 text-red-500' :
                      selectedApt.recent_avg_amount < selectedApt.old_avg_amount ? 'bg-blue-50 text-blue-500' : 'bg-gray-100 text-gray-400'
                    }`}>
                      {selectedApt.recent_avg_amount > selectedApt.old_avg_amount
                        ? `▲ ${Math.round((selectedApt.recent_avg_amount / selectedApt.old_avg_amount - 1) * 100)}%`
                        : selectedApt.recent_avg_amount < selectedApt.old_avg_amount
                        ? `▼ ${Math.round((1 - selectedApt.recent_avg_amount / selectedApt.old_avg_amount) * 100)}%`
                        : '→'}
                    </div>
                    <div className="flex-1 bg-white rounded-2xl p-3 text-center border border-gray-100">
                      <p className="text-[9px] text-gray-400 font-black uppercase mb-0.5">이전 평균</p>
                      <p className="text-sm font-black text-gray-400">{(selectedApt.old_avg_amount / 10000).toFixed(1)}억</p>
                    </div>
                  </div>
                )}
                <div className="flex justify-between mt-2 px-1">
                  <div className="text-center">
                    <p className="text-[9px] text-gray-400 font-black uppercase">최저</p>
                    <p className="text-xs font-black text-gray-700">{tradeHistory.length > 0 ? (Math.min(...tradeHistory.map(t => t.amount)) / 10000).toFixed(1) + '억' : '-'}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-[9px] text-gray-400 font-black uppercase">2년 평균</p>
                    <p className="text-xs font-black text-blue-600">{tradeHistory.length > 0 ? (tradeHistory.reduce((s, t) => s + t.amount, 0) / tradeHistory.length / 10000).toFixed(1) + '억' : '-'}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-[9px] text-gray-400 font-black uppercase">최고</p>
                    <p className="text-xs font-black text-amber-500">{tradeHistory.length > 0 ? (Math.max(...tradeHistory.map(t => t.amount)) / 10000).toFixed(1) + '억' : '-'}</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3 max-h-[260px] overflow-y-auto pr-2 mb-6">
                {tradeHistory.map((trade, i) => (
                  <div key={i} className="flex justify-between items-center p-4 bg-gray-50 rounded-2xl border border-gray-100 hover:border-blue-200 transition-colors">
                    <div className="flex flex-col">
                      <span className="text-[10px] font-black text-gray-400">{trade.deal_date}</span>
                      <span className="text-sm font-black text-gray-800">{trade.floor}층 거래</span>
                    </div>
                    <span className="text-lg font-black text-blue-600">{(trade.amount / 10000).toFixed(1)}억</span>
                  </div>
                ))}
              </div>
            )}

            <button
              onClick={() => openNaverRealEstate(selectedApt.name, selectedApt.district_name)}
              className="w-full py-5 bg-blue-600 text-white font-black rounded-3xl hover:bg-blue-700 transition-all shadow-xl shadow-blue-100"
            >
              🔍 네이버에서 검색하기
            </button>
          </div>
        </div>
      )}
    </main>
  );
}