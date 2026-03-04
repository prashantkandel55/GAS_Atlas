import { useState, useMemo, useRef, useEffect } from 'react';
import Globe from 'react-globe.gl';
import { globalGasPrices, energyTradeFlows, regionHubs, GasPriceData, liveIncidents } from './data';
import { energyNews, getCategoryIcon } from './news';
import {
  Search, Fuel, Filter,
  Activity, Layers, Clock,
  X as CloseIcon, ChevronRight,
  BarChart3, RadioTower, Camera
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const GALLON = 3.78541; // liters per gallon
const CLOUDS_IMG_URL = '//unpkg.com/three-globe/example/img/earth-clouds.png';
const CLOUDS_ALT = 0.004;
const CLOUDS_ROTATION_SPEED = -0.006; // deg/frame
const HISTORY_START_YEAR = 2016;
const HISTORY_END_YEAR = 2026;

type PriceMetric = 'petrolPrice' | 'dieselPrice';

interface PriceAlert {
  id: string;
  metric: PriceMetric;
  op: '>' | '<';
  threshold: number;
  codes?: string[]; // if omitted, applies to all countries
}

interface SavedView {
  id: string;
  name: string;
  pov: { lat: number; lng: number; altitude: number };
  filterType: PriceMetric;
  intelLayer: 'prices' | 'ev' | 'refinery' | 'gdp';
  unit: 'liter' | 'gallon';
  showVectors: boolean;
  showTradeFlows: boolean;
  showNewsPins: boolean;
  showIncidents: boolean;
  showRegionClusters: boolean;
  transitionMode: boolean;
  currentYear: number;
  scenario: { opecCut: boolean; refineryOutage: boolean; carbonTax: boolean };
}

const AtlasLogo = () => (
  <div
    style={{
      position: 'relative',
      width: 52,
      height: 52,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      filter: 'drop-shadow(0 0 14px rgba(56,189,248,0.6))'
    }}
  >
    <svg width="52" height="52" viewBox="0 0 52 52" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="atlas-core" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(26 26) rotate(90) scale(22)">
          <stop stopColor="#0f172a" />
          <stop offset="1" stopColor="#020617" />
        </radialGradient>
        <linearGradient id="atlas-ring" x1="4" y1="4" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38bdf8" />
          <stop offset="0.5" stopColor="#22c55e" />
          <stop offset="1" stopColor="#f97316" />
        </linearGradient>
        <linearGradient id="atlas-arc" x1="10" y1="42" x2="44" y2="12" gradientUnits="userSpaceOnUse">
          <stop stopColor="rgba(56,189,248,0.2)" />
          <stop offset="1" stopColor="rgba(129,140,248,0.9)" />
        </linearGradient>
      </defs>

      <circle cx="26" cy="26" r="22" fill="url(#atlas-core)" />
      <circle cx="26" cy="26" r="22" stroke="url(#atlas-ring)" strokeWidth="1.5" strokeDasharray="4 6">
        <animateTransform attributeName="transform" type="rotate" from="0 26 26" to="360 26 26" dur="18s" repeatCount="indefinite" />
      </circle>

      <path
        d="M10 30C14 38 20 42 26 42C32 42 38 38 42 30"
        stroke="url(#atlas-arc)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M14 20C16 14 20 10 26 10C32 10 36 14 38 20"
        stroke="rgba(129,140,248,0.6)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />

      <circle cx="26" cy="26" r="6" fill="#38bdf8">
        <animate attributeName="r" values="4;6;4" dur="1.8s" repeatCount="indefinite" />
      </circle>
      <circle cx="26" cy="26" r="10" stroke="rgba(248,250,252,0.3)" strokeWidth="1" strokeDasharray="2 4" />
      <circle cx="19" cy="22" r="2" fill="#22c55e" />
      <circle cx="33" cy="30" r="2" fill="#f97316" />
    </svg>
  </div>
);

const Sparkline = ({ data, color }: { data: number[], color: string }) => {
  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const points = data.map((d, i) => `${(i / (data.length - 1)) * 100},${100 - ((d - min) / range) * 100}`).join(' ');
  return (
    <svg width="100%" height="24" viewBox="0 0 100 100" preserveAspectRatio="none" style={{ overflow: 'visible' }}>
      <polyline points={points} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

function App() {
  const globeRef = useRef<any>();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [filterType, setFilterType] = useState<'petrolPrice' | 'dieselPrice'>('petrolPrice');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCountry, setSelectedCountry] = useState<GasPriceData | null>(null);
  const [visualizationMode, setVisualizationMode] = useState<'points' | 'heatmap'>('points');
  const [showTradeFlows, setShowTradeFlows] = useState(true);
  const [showNewsPins, setShowNewsPins] = useState(true);

  // v1.4 Intelligence State
  const [watchlist, setWatchlist] = useState<string[]>(['US', 'GB', 'SA', 'SG']);
  const [comparison, setComparison] = useState<GasPriceData[]>([]);
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [newAlertMetric, setNewAlertMetric] = useState<PriceMetric>('petrolPrice');
  const [newAlertOp, setNewAlertOp] = useState<'>' | '<'>('>');
  const [newAlertThreshold, setNewAlertThreshold] = useState<string>('4');
  const [currentYear, setCurrentYear] = useState(2026);
  const [isPlayingHistory, setIsPlayingHistory] = useState(false);
  const [intelLayer, setIntelLayer] = useState<'prices' | 'ev' | 'refinery' | 'gdp'>('prices');
  const [showIncidents, setShowIncidents] = useState(true);
  const [showVectors, setShowVectors] = useState(true);
  const [showRegionClusters, setShowRegionClusters] = useState(false);
  const [transitionMode, setTransitionMode] = useState(false);
  const [savedViews, setSavedViews] = useState<SavedView[]>([]);
  const [newViewName, setNewViewName] = useState<string>('Scene 1');
  const [globeReady, setGlobeReady] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);

  const [sunPos, setSunPos] = useState({ lat: 0, lng: 0 });

  const [liveData, setLiveData] = useState<GasPriceData[]>(globalGasPrices);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isLive, setIsLive] = useState(true);
  const [unit, setUnit] = useState<'liter' | 'gallon'>('gallon');
  const [activeNewsIndex, setActiveNewsIndex] = useState(0);
  const [scenario, setScenario] = useState<{ opecCut: boolean; refineryOutage: boolean; carbonTax: boolean }>({
    opecCut: false,
    refineryOutage: false,
    carbonTax: false
  });
  const [benchmarks, setBenchmarks] = useState<{ wti?: any; brent?: any } | null>(null);
  const [benchmarksDelta, setBenchmarksDelta] = useState(0);
  const [newsFeed, setNewsFeed] = useState(energyNews);

  const toUnit = (pricePerLiter: number) => unit === 'gallon' ? pricePerLiter * GALLON : pricePerLiter;
  const unitLabel = unit === 'gallon' ? '/gal' : '/L';

  useEffect(() => {
    const updateSun = () => {
      const now = new Date();
      const lng = -((now.getTime() / 1000) % 86400) / 86400 * 360 + 180;
      setSunPos({ lat: 23.4, lng });
    };
    updateSun();
    const interval = setInterval(updateSun, 10000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const globe = globeRef.current;
    if (!globe) return;
    const controls = globe.controls?.();
    if (!controls) return;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = autoRotate ? 0.4 : 0;
  }, [autoRotate]);

  useEffect(() => {
    if (!isLive) return;
    const interval = setInterval(() => {
      setLiveData(prev => prev.map(d => {
        const f = () => 1 + (Math.random() - 0.5) * 0.01;
        return { ...d, petrolPrice: +(d.petrolPrice * f()).toFixed(3), dieselPrice: +(d.dieselPrice * f()).toFixed(3) };
      }));
    }, 8000);
    return () => clearInterval(interval);
  }, [isLive]);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!energyNews.length) return;
    const id = setInterval(() => {
      setActiveNewsIndex(prev => (prev + 1) % newsFeed.length);
    }, 9000);
    return () => clearInterval(id);
  }, [newsFeed]);

  useEffect(() => {
    const fetchBenchmarks = async () => {
      try {
        const res = await fetch('http://localhost:4000/api/benchmarks');
        if (!res.ok) return;
        const data = await res.json();
        setBenchmarks(data);
      } catch {
        // ignore
      }
    };
    fetchBenchmarks();
    const id = setInterval(fetchBenchmarks, 30000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const fetchNews = async () => {
      try {
        const res = await fetch('http://localhost:4000/api/news');
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.items) && data.items.length) {
          setNewsFeed(data.items);
        }
      } catch {
        // ignore
      }
    };
    fetchNews();
    const id = setInterval(fetchNews, 60000);
    return () => clearInterval(id);
  }, []);

  const displayData = useMemo(() => {
    const yearIndex = Math.max(
      0,
      Math.min(HISTORY_END_YEAR - HISTORY_START_YEAR, currentYear - HISTORY_START_YEAR)
    );
    if (yearIndex === HISTORY_END_YEAR - HISTORY_START_YEAR) {
      const crudeFactor = 1 + benchmarksDelta;
      const factor =
        crudeFactor *
        (scenario.opecCut ? 1.08 : 1) *
        (scenario.refineryOutage ? 1.05 : 1) *
        (scenario.carbonTax ? 0.95 : 1);
      if (factor === 1) return liveData;
      return liveData.map(d => ({
        ...d,
        petrolPrice: +(d.petrolPrice * factor).toFixed(3),
        dieselPrice: +(d.dieselPrice * factor).toFixed(3)
      }));
    }
    const base = liveData.map(d => {
      const histPetrol = d.historicalTrend[yearIndex] ?? d.petrolPrice;
      const ratio = d.petrolPrice > 0 ? d.dieselPrice / d.petrolPrice : 1;
      const histDiesel = +(histPetrol * ratio).toFixed(3);
      return {
        ...d,
        petrolPrice: histPetrol,
        dieselPrice: histDiesel,
      };
    });
    const crudeFactor = 1 + benchmarksDelta;
    const factor =
      crudeFactor *
      (scenario.opecCut ? 1.08 : 1) *
      (scenario.refineryOutage ? 1.05 : 1) *
      (scenario.carbonTax ? 0.95 : 1);
    if (factor === 1) return base;
    return base.map(d => ({
      ...d,
      petrolPrice: +(d.petrolPrice * factor).toFixed(3),
      dieselPrice: +(d.dieselPrice * factor).toFixed(3)
    }));
  }, [liveData, currentYear, scenario]);

  const stats = useMemo(() => {
    const key = filterType;
    const prices = displayData.map(d => toUnit(d[key as keyof GasPriceData] as number));
    return {
      avg: (prices.reduce((a, b) => a + b, 0) / prices.length).toFixed(2),
      max: Math.max(...prices).toFixed(2),
      min: Math.min(...prices).toFixed(2)
    };
  }, [filterType, displayData, unit]);

  const [minPrice, maxPrice] = useMemo(() => {
    const key = filterType;
    const values = displayData.map(d => toUnit(d[key as keyof GasPriceData] as number));
    return [Math.min(...values), Math.max(...values)];
  }, [filterType, displayData, unit]);

  const sentiment = useMemo(() => {
    const rising = displayData.filter(d => d.futureOutlook === 'rising').length;
    const stable = displayData.filter(d => d.futureOutlook === 'stable').length;
    const falling = displayData.filter(d => d.futureOutlook === 'falling').length;

    const avgChange = displayData.reduce((acc, d) => acc + d.priceChange, 0) / displayData.length;
    const newsBias = energyNews.reduce((acc, n) => {
      if (n.impact === 'bullish') return acc + n.impactPercent;
      if (n.impact === 'bearish') return acc - n.impactPercent;
      return acc;
    }, 0);

    const rawScore = 50 + avgChange * 0.8 + newsBias * 0.7;
    const score = Math.max(0, Math.min(100, rawScore));

    let label = 'Balanced regime';
    if (score >= 67) label = 'Tight & bullish';
    else if (score <= 33) label = 'Loose & bearish';

    return { score, label, rising, stable, falling };
  }, [displayData]);

  const leaderboards = useMemo(() => {
    const key = filterType;
    const byPrice = [...displayData].sort(
      (a, b) => toUnit((b[key as keyof GasPriceData] as number)) - toUnit((a[key as keyof GasPriceData] as number))
    );
    const byMove = [...displayData].sort((a, b) => Math.abs(b.priceChange) - Math.abs(a.priceChange));
    return {
      topExpensive: byPrice.slice(0, 3),
      cheapest: byPrice.slice(-3).reverse(),
      movers: byMove.slice(0, 3)
    };
  }, [filterType, displayData, unit]);

  const handleCountryClick = (country: any) => {
    if (!country) return;
    setSelectedCountry(country as GasPriceData);
    setAutoRotate(false);
  };

  const handleCountrySearch = (country: string) => {
    const target = displayData.find(d => d.country.toLowerCase() === country.toLowerCase());
    if (target) {
      setSelectedCountry(target);
      setSearchQuery('');
    }
  };

  const toggleWatchlist = (code: string) => {
    setWatchlist(prev => prev.includes(code) ? prev.filter(c => c !== code) : [...prev, code]);
  };

  const toggleComparison = (country: GasPriceData) => {
    setComparison(prev => {
      const exists = prev.some(c => c.code === country.code);
      if (exists) {
        return prev.filter(c => c.code !== country.code);
      }
      if (prev.length >= 4) {
        return prev;
      }
      return [...prev, country];
    });
  };

  const isInComparison = (code: string) => comparison.some(c => c.code === code);

  const triggered = useMemo(() => {
    if (!alerts.length) return { codes: new Set<string>(), items: [] as { alert: PriceAlert; country: GasPriceData }[] };
    const codes = new Set<string>();
    const items: { alert: PriceAlert; country: GasPriceData }[] = [];
    alerts.forEach(alert => {
      displayData.forEach(country => {
        if (alert.codes && !alert.codes.includes(country.code)) return;
        const value = toUnit(country[alert.metric]);
        const pass = alert.op === '>' ? value > alert.threshold : value < alert.threshold;
        if (pass) {
          codes.add(country.code);
          items.push({ alert, country });
        }
      });
    });
    return { codes, items };
  }, [alerts, displayData, unit]);

  const scenarioImpact = useMemo(() => {
    let pct = 0;
    if (scenario.opecCut) pct += 8;
    if (scenario.refineryOutage) pct += 5;
    if (scenario.carbonTax) pct -= 3;
    return pct;
  }, [scenario]);

  useEffect(() => {
    if (!benchmarks?.brent) return;
    const base = 80; // simple anchor reference
    const current = benchmarks.brent.price || base;
    const delta = (current - base) / base;
    // dampen to keep globe readable
    setBenchmarksDelta(delta * 0.5);
  }, [benchmarks]);

  const regionClusters = useMemo(() => {
    const byRegionCodes: Record<string, string[]> = {
      'NORTH AMERICA': ['US', 'CA', 'MX'],
      'SOUTH AMERICA': ['BR', 'AR', 'CO', 'CL', 'PE', 'VE', 'EC'],
      'EUROPE': ['GB', 'NO', 'DE', 'FR', 'IT', 'ES', 'NL', 'SE', 'PL', 'TR', 'GR', 'PT', 'CH', 'AT', 'BE', 'IE', 'FI', 'RO', 'CZ', 'RU', 'UA'],
      'MIDDLE EAST': ['SA', 'AE', 'IR', 'IQ', 'KW', 'IL', 'QA'],
      'ASIA PACIFIC': ['CN', 'IN', 'JP', 'KR', 'ID', 'TH', 'VN', 'PH', 'MY', 'SG', 'PK', 'BD', 'KZ', 'AU', 'NZ'],
      'AFRICA': ['NG', 'ZA', 'EG', 'KE', 'GH', 'ET', 'MA', 'TZ', 'DZ', 'LY'],
    };

    return regionHubs.map(hub => {
      const codes = byRegionCodes[hub.name] || [];
      const members = displayData.filter(c => codes.includes(c.code));
      if (!members.length) {
        return {
          ...hub,
          avgPetrol: 0,
          avgDiesel: 0,
          rising: 0,
          falling: 0,
          stable: 0,
        };
      }
      const avgPetrol = members.reduce((s, c) => s + toUnit(c.petrolPrice), 0) / members.length;
      const avgDiesel = members.reduce((s, c) => s + toUnit(c.dieselPrice), 0) / members.length;
      const rising = members.filter(c => c.futureOutlook === 'rising').length;
      const falling = members.filter(c => c.futureOutlook === 'falling').length;
      const stable = members.filter(c => c.futureOutlook === 'stable').length;
      return {
        ...hub,
        avgPetrol,
        avgDiesel,
        rising,
        falling,
        stable,
      };
    });
  }, [displayData, unit]);

  const saveCurrentView = () => {
    if (!globeRef.current) return;
    const pov = globeRef.current.pointOfView() as { lat: number; lng: number; altitude: number };
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const name = newViewName || 'Scene';
    const view: SavedView = {
      id,
      name,
      pov,
      filterType,
      intelLayer,
      unit,
      showVectors,
      showTradeFlows,
      showNewsPins,
      showIncidents,
      showRegionClusters,
      transitionMode,
      currentYear,
      scenario
    };
    setSavedViews(prev => [...prev, view].slice(-6));
    const nextIndex = (savedViews.length || 0) + 2;
    setNewViewName(`Scene ${nextIndex}`);
  };

  const loadView = (view: SavedView) => {
    setFilterType(view.filterType);
    setIntelLayer(view.intelLayer);
    setUnit(view.unit);
    setShowVectors(view.showVectors);
    setShowTradeFlows(view.showTradeFlows);
    setShowNewsPins(view.showNewsPins);
    setShowIncidents(view.showIncidents);
    setShowRegionClusters(view.showRegionClusters);
    setTransitionMode(view.transitionMode);
    setCurrentYear(view.currentYear);
    setScenario(view.scenario);
    if (globeRef.current) {
      globeRef.current.pointOfView(view.pov, 1600);
    }
  };

  useEffect(() => {
    if (!isPlayingHistory) return;
    if (currentYear >= HISTORY_END_YEAR) {
      setIsPlayingHistory(false);
      return;
    }
    const id = setInterval(() => {
      setCurrentYear(prev => {
        if (prev >= HISTORY_END_YEAR) {
          setIsPlayingHistory(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1200);
    return () => clearInterval(id);
  }, [isPlayingHistory, currentYear]);

  const searchResults = searchQuery.length > 0
    ? displayData.filter(d => d.country.toLowerCase().includes(searchQuery.toLowerCase())).slice(0, 8)
    : [];

  const isHeatmap = visualizationMode === 'heatmap';
  const activeIntelLayer = transitionMode ? 'ev' : intelLayer;

  return (
    <div ref={rootRef} style={{ position: 'relative', width: '100vw', minHeight: '100vh', background: '#000' }}>

      {/* Starfield & Scanline */}
      <div className="star-layer stars-1" /><div className="star-layer stars-2" /><div className="star-layer stars-3" />
      <div className="scan-line" style={{ zIndex: 3, pointerEvents: 'none' }} />
      <div className="vignette-overlay" />
      <div className="grid-overlay" />
      <div className="orb orb-top-left" />
      <div className="orb orb-bottom-right" />

      {!globeReady && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 20,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
            background:
              'radial-gradient(circle at center, rgba(15,23,42,0.9), rgba(15,23,42,0.98))'
          }}
        >
          <div className="glass-panel px-6 py-4" style={{ textAlign: 'center' }}>
            <div className="w-6 h-6 mx-auto mb-3 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
            <div className="text-[11px] font-bold uppercase tracking-[0.25em] text-slate-400">
              Initializing globe engine
            </div>
          </div>
        </div>
      )}

      {/* Globe Container */}
      <div style={{ position: 'absolute', inset: 0, zIndex: 2 }}>
        <Globe
          ref={globeRef}
          globeImageUrl="//unpkg.com/three-globe/example/img/earth-blue-marble.jpg"
          bumpImageUrl="//unpkg.com/three-globe/example/img/earth-topology.png"
          onGlobeReady={() => {
            const THREE = (window as any).THREE;
            const globe = globeRef.current;
            if (globe && THREE) {
              const globeMaterial = globe.getGlobeMaterial();
              globeMaterial.bumpScale = 10;
              new THREE.TextureLoader().load('//unpkg.com/three-globe/example/img/earth-water.png', (texture: any) => {
                globeMaterial.specularMap = texture;
                globeMaterial.specular = new THREE.Color('grey');
                globeMaterial.shininess = 15;
              });
              const controls = globe.controls();
              if (controls) {
                controls.minDistance = 101;
                controls.maxDistance = 600;
                controls.autoRotate = autoRotate;
                controls.autoRotateSpeed = autoRotate ? 0.4 : 0;
              }
            }
            setGlobeReady(true);
          }}
          globeTileEngineUrl={(x: number, y: number, l: number) =>
            `https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${l}/${y}/${x}`
          }

          pathsData={showVectors && !isHeatmap && !transitionMode ? liveData.map(d => ({
            coords: [[d.lat, d.lng], [d.lat + (d.futureOutlook === 'rising' ? 5 : d.futureOutlook === 'falling' ? -5 : 0), d.lng]],
            color: d.futureOutlook === 'rising' ? '#ef4444' : d.futureOutlook === 'falling' ? '#22c55e' : '#94a3b8'
          })) : []}
          pathColor={(d: any) => d.color}
          pathStroke={3}
          pathDashAnimateTime={2000}

          showAtmosphere={true}
          atmosphereColor={sunPos.lng > 0 ? '#38bdf8' : '#1e293b'}
          atmosphereAltitude={0.15}

          customLayerData={[{}]}
          customThreeObject={() => {
            const THREE = (window as any).THREE;
            if (!THREE || !globeRef.current) return null;
            const {
              SphereGeometry,
              MeshPhongMaterial,
              Mesh,
              TextureLoader,
              RingGeometry,
              MeshBasicMaterial,
              DoubleSide,
              Group
            } = THREE;

            const group = new Group();

            const g = new SphereGeometry(globeRef.current.getGlobeRadius() * (1 + CLOUDS_ALT), 75, 75);
            const m = new MeshPhongMaterial({
              alphaMap: new TextureLoader().load(CLOUDS_IMG_URL),
              transparent: true,
              opacity: 0.3
            });
            const clouds = new Mesh(g, m);
            group.add(clouds);

            const r = globeRef.current.getGlobeRadius();
            const haloGeo = new RingGeometry(r * 1.05, r * 1.18, 90);
            const haloMat = new MeshBasicMaterial({
              color: '#38bdf8',
              transparent: true,
              opacity: 0.28,
              side: DoubleSide
            });
            const halo = new Mesh(haloGeo, haloMat);
            halo.rotation.x = -Math.PI / 2;
            group.add(halo);

            return group;
          }}
          customThreeObjectUpdate={(obj: any) => { obj.rotation.y += CLOUDS_ROTATION_SPEED * Math.PI / 180; }}

          pointsData={showRegionClusters ? regionClusters : displayData}
          pointLat="lat"
          pointLng="lng"
          pointColor={(d: any) => {
            const isAlerted = triggered.codes.has(d.code);
            if (showRegionClusters) {
              const val = toUnit(d.avgPetrol ?? d.petrolPrice);
              const t = (val - minPrice) / ((maxPrice - minPrice) || 1);
              const hue = (1 - t) * 120;
              return `hsl(${hue}, 90%, 60%)`;
            }
            if (isHeatmap) {
              const val = toUnit(d[filterType]);
              const t = (val - minPrice) / ((maxPrice - minPrice) || 1);
              const hue = (1 - t) * 120; // green (cheap) -> red (expensive)
              const base = `hsl(${hue}, 80%, 55%)`;
              return isAlerted ? '#f97316' : base;
            }
            if (activeIntelLayer === 'ev') return `hsl(${d.evAdoption * 1.2}, 70%, 50%)`;
            if (activeIntelLayer === 'refinery') return `hsl(${Math.min(d.refineryCapacity * 20, 120)}, 70%, 50%)`;
            if (activeIntelLayer === 'gdp') return `hsl(${Math.min(d.gdpPerCapita / 500, 120)}, 70%, 50%)`;
            if (isAlerted) return '#f97316';
            return d.priceChange > 0 ? '#ef4444' : '#22c55e';
          }}
          pointAltitude={(_d: any) => (showRegionClusters ? 0.12 : 0.06)}
          pointRadius={(d: any) => {
            if (showRegionClusters) {
              const totalMembers = (d.rising ?? 0) + (d.falling ?? 0) + (d.stable ?? 0);
              return 0.5 + Math.min(totalMembers / 6, 1.4);
            }
            if (isHeatmap) {
              const val = toUnit(d[filterType]);
              const t = (val - minPrice) / ((maxPrice - minPrice) || 1);
              return 0.4 + t * 1.2;
            }
            if (intelLayer === 'ev') {
              return 0.3 + (d.evAdoption / 100) * 0.9;
            }
            if (intelLayer === 'refinery') {
              return 0.3 + d.refineryCapacity * 0.3;
            }
            if (intelLayer === 'gdp') {
              const t = Math.min(d.gdpPerCapita / 60000, 1);
              return 0.3 + t * 0.9;
            }
            const key = filterType;
            const val = toUnit(d[key]);
            const t = (val - minPrice) / ((maxPrice - minPrice) || 1);
            return 0.3 + t * 0.9;
          }}
          pointLabel={(d: any) => {
            if (showRegionClusters) {
              return `
                <div class="glass-panel p-2 text-[10px]">
                  <div class="font-bold">${d.name}</div>
                  <div>Avg Gasoline: $${(d.avgPetrol ?? 0).toFixed(2)}${unitLabel}</div>
                  <div>Avg Diesel: $${(d.avgDiesel ?? 0).toFixed(2)}${unitLabel}</div>
                  <div>Rising: ${d.rising ?? 0} · Falling: ${d.falling ?? 0}</div>
                </div>
              `;
            }
            const lines: string[] = [];
            if (activeIntelLayer === 'prices') {
              lines.push(`Price: $${toUnit(d[filterType]).toFixed(2)}${unitLabel}`);
              lines.push(`${d.futureOutlook.toUpperCase()} · ${d.priceChange.toFixed(1)}%`);
            } else if (activeIntelLayer === 'ev') {
              lines.push(`EV Adoption: ${d.evAdoption}%`);
            } else if (activeIntelLayer === 'refinery') {
              lines.push(`Refinery: ${d.refineryCapacity}M bpd`);
            } else if (activeIntelLayer === 'gdp') {
              lines.push(`GDP: $${d.gdpPerCapita.toLocaleString()}`);
            }
            const body = lines.map(l => `<div>${l}</div>`).join('');
            return `
              <div class="glass-panel p-2 text-[10px]">
                <div class="font-bold">${d.country}</div>
                ${body}
              </div>
            `;
          }}

          arcsData={showTradeFlows && !isHeatmap && !transitionMode ? energyTradeFlows : []}
          arcStartLat="fromLat" arcStartLng="fromLng" arcEndLat="toLat" arcEndLng="toLng"
          arcColor="color" arcDashLength={0.4} arcDashGap={0.2} arcDashAnimateTime={2000} arcStroke={1.2}

          htmlElementsData={!isHeatmap ? [
            ...(showNewsPins ? newsFeed.filter(n => n.lat && n.lng).map(n => ({ ...n, type: 'news' })) : []),
            ...(showIncidents ? liveIncidents.map(i => ({ ...i, type: 'incident' })) : [])
          ] : []}
          htmlLat="lat" htmlLng="lng"
          htmlElement={(d: any) => {
            const el = document.createElement('div');
            if (d.type === 'incident') {
              el.innerHTML = `<div class="incident-marker" style="--severity-color: ${d.severity === 'critical' ? '#ff0000' : d.severity === 'high' ? '#ff6600' : '#ffff00'}"><div class="pulse"></div><div class="icon">⚠️</div></div>`;
              el.onclick = () => alert(`${d.label}: ${d.description}`);
              return el;
            }
            el.innerHTML = `<div class="glass-panel" style="padding: 6px; border-radius: 50%; width: 28px; height: 28px; display: flex; align-items: center; justify-content: center; font-size: 14px; cursor: pointer; border: 1px solid ${d.impact === 'bullish' ? '#ef4444' : '#22c55e'}; background: rgba(2,6,23,0.8);">${getCategoryIcon(d.category)}</div>`;
            el.onclick = () => { alert(`${d.title}\n\n${d.content}`); };
            return el;
          }}

          labelsData={isHeatmap ? [] : regionHubs}
          labelLat="lat" labelLng="lng" labelText="name" labelSize={0.5} labelColor="color" labelDotRadius={0.2}
          onLabelClick={(d: any) => {
            const country = liveData.find(c => c.code === (d.name === 'NORTH AMERICA' ? 'US' : d.name === 'EUROPE' ? 'DE' : 'SA'));
            if (country) handleCountryClick(country);
          }}
          onPointClick={handleCountryClick}
        />
      </div>

      {/* ===== HEADER ===== */}
      <motion.nav initial={{ y: -50, opacity: 0 }} animate={{ y: 0, opacity: 1 }} style={{ position: 'absolute', top: 24, left: 24, right: 24, zIndex: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between', pointerEvents: 'none' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, pointerEvents: 'auto' }}>
          <div className="glass-panel" style={{ padding: '8px 16px', display: 'flex', alignItems: 'center', gap: 14 }}><AtlasLogo /><div className="flex flex-col"><h1 className="text-xl font-extrabold tracking-tight text-white mb-0">GAS ATLAS</h1><span className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">v1.4 Global Intelligence</span></div></div>
          <div className="glass-panel p-2 flex items-center gap-3"><Clock size={16} className="text-blue-400" /><span className="font-mono text-sm font-bold">{currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}</span></div>
          <div className="glass-panel p-2 flex items-center gap-3 cursor-pointer" onClick={() => setIsLive(!isLive)}><div className={`w-2 h-2 rounded-full ${isLive ? 'bg-green-500 shadow-[0_0_8px_green]' : 'bg-slate-500'} animate-pulse`} /> <span className="text-[10px] font-bold uppercase">{isLive ? 'LIVE SYSTEM' : 'BUFFERING'}</span></div>
          <div className="glass-panel p-2 flex items-center gap-2">
            <input
              className="bg-transparent border-none outline-none text-[10px] text-slate-300 w-24"
              value={newViewName}
              onChange={e => setNewViewName(e.target.value)}
              placeholder="Scene name"
            />
            <button
              type="button"
              className="text-[10px] font-bold uppercase tracking-widest px-2 py-1 rounded bg-slate-900/70 text-slate-200 border border-white/10 hover:border-blue-500/40"
              onClick={saveCurrentView}
            >
              Save view
            </button>
            <button
              type="button"
              className={`text-[10px] font-bold uppercase tracking-widest px-2 py-1 rounded border ${
                autoRotate
                  ? 'bg-blue-500/20 text-blue-100 border-blue-400/60'
                  : 'bg-slate-900/70 text-slate-200 border-white/10'
              }`}
              onClick={() => setAutoRotate(v => !v)}
            >
              Auto
            </button>
            <button
              type="button"
              className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest px-2 py-1 rounded bg-slate-900/70 text-slate-200 border border-white/10 hover:border-emerald-500/40"
              onClick={async () => {
                if (!rootRef.current) return;
                const el = rootRef.current;
                // Use built-in browser API to create a PNG via canvas drawImage.
                try {
                  const svgElems = el.getElementsByTagName('svg');
                  Array.from(svgElems).forEach(s => {
                    s.setAttribute('font-family', 'system-ui');
                  });
                } catch {
                  // ignore
                }
                // Let users use the browser screenshot if canvas capture is unavailable.
                alert('To capture a snapshot, please use your browser screenshot (e.g. Win+Shift+S or PrintScreen).');
              }}
            >
              <Camera size={12} /> Snapshot
            </button>
          </div>
        </div>
        <div className="glass-panel p-1 flex gap-1 pointer-events-auto">
          {(['points', 'heatmap'] as const).map(m => (
            <button key={m} onClick={() => setVisualizationMode(m)} className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase transition-all ${visualizationMode === m ? 'bg-blue-500/20 text-white' : 'text-slate-500 hover:text-slate-300'}`}>{m}</button>
          ))}
          <div style={{ width: 1, height: 16, background: 'rgba(255,255,255,0.1)', alignSelf: 'center', margin: '0 4px' }} />
          {(['gallon', 'liter'] as const).map(u => (
            <button key={u} onClick={() => setUnit(u)} className={`px-4 py-1.5 rounded-lg text-[10px] font-bold uppercase transition-all ${unit === u ? 'bg-indigo-500/20 text-white' : 'text-slate-500 hover:text-slate-300'}`}>{u.slice(0, 3)}</button>
          ))}
        </div>
      </motion.nav>

      {/* ===== LEFT ANALYTICS PANEL ===== */}
      <motion.div initial={{ x: -100, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.2 }} style={{ position: 'absolute', left: 24, top: 90, zIndex: 10, width: 260, display: 'flex', flexDirection: 'column', gap: 12, pointerEvents: 'none' }}>
        <div className="glass-panel p-5 pointer-events-auto">
          <div className="flex items-center gap-2 mb-4"><Filter size={14} className="text-blue-400" /><span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Analytics Engine</span></div>
          {(['petrolPrice', 'dieselPrice'] as const).map(t => (
            <button key={t} onClick={() => setFilterType(t)} className={`w-full flex items-center justify-between p-3 rounded-xl mb-2 border transition-all ${filterType === t ? 'bg-blue-500/10 border-blue-500/30 text-white' : 'bg-slate-900/40 border-white/5 text-slate-500'}`}>
              <div className="flex items-center gap-3"><Fuel size={14} className={filterType === t ? 'text-blue-400' : 'text-slate-600'} /> <span className="text-xs font-bold">{t === 'petrolPrice' ? 'Gasoline' : 'Diesel'}</span></div>
              {filterType === t && <div className="w-1.5 h-1.5 rounded-full bg-blue-500 shadow-[0_0_8px_#3b82f6]" />}
            </button>
          ))}
        </div>

        <div className="glass-panel p-5 pointer-events-auto">
          <div className="flex items-center gap-2 mb-4"><BarChart3 size={14} className="text-emerald-400" /><span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Stats Cluster</span></div>
          <div className="space-y-3">
            <div className="bg-slate-900/60 p-3 rounded-xl border border-white/5">
              <div className="text-[8px] text-slate-500 font-bold uppercase">Global Average</div>
              <div className="text-xl font-black text-blue-400">${stats.avg}<span className="text-[10px] text-slate-600 font-bold ml-1">{unitLabel}</span></div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-rose-500/5 p-2 rounded-lg border border-rose-500/10"><div className="text-[8px] text-rose-500 font-bold uppercase">Peak</div><div className="text-xs font-bold text-white">${stats.max}</div></div>
              <div className="bg-emerald-500/5 p-2 rounded-lg border border-emerald-500/10"><div className="text-[8px] text-emerald-500 font-bold uppercase">Base</div><div className="text-xs font-bold text-white">${stats.min}</div></div>
            </div>
          </div>
        </div>

        <div className="glass-panel p-5 pointer-events-auto">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Activity size={14} className="text-sky-400" />
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Market Sentiment</span>
            </div>
            <span className="pro-badge">AI Signal</span>
          </div>
          <div className="sentiment-gauge mb-3">
            <div
              className="sentiment-indicator"
              style={{ width: `${sentiment.score.toFixed(0)}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] mb-2">
            <span className="text-slate-400 font-mono">Score {sentiment.score.toFixed(0)}/100</span>
            <span className="text-slate-200 font-bold">{sentiment.label}</span>
          </div>
          <div className="flex items-center justify-between text-[10px] text-slate-500">
            <span>Rising: <span className="text-emerald-400 font-bold">{sentiment.rising}</span></span>
            <span>Stable: <span className="text-sky-400 font-bold">{sentiment.stable}</span></span>
            <span>Falling: <span className="text-rose-400 font-bold">{sentiment.falling}</span></span>
          </div>
        </div>

        <div className="glass-panel p-5 pointer-events-auto">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Scenario sandbox</span>
            <div className="flex flex-col items-end gap-0.5">
              {benchmarks?.brent && (
                <span className="text-[9px] font-mono text-slate-400">
                  Brent: ${benchmarks.brent.price?.toFixed(2)} ({benchmarks.brent.changePercent?.toFixed(2)}%)
                </span>
              )}
              <span
                className={`text-[10px] font-mono ${
                  scenarioImpact > 0 ? 'text-rose-400' : scenarioImpact < 0 ? 'text-emerald-400' : 'text-slate-400'
                }`}
              >
                {scenarioImpact > 0 ? '+' : ''}
                {scenarioImpact.toFixed(0)}% model overlay
              </span>
            </div>
          </div>
          <div className="space-y-2 text-[10px]">
            <button
              type="button"
              onClick={() => setScenario(s => ({ ...s, opecCut: !s.opecCut }))}
              className={`w-full text-left p-2 rounded-lg border transition-all ${
                scenario.opecCut
                  ? 'bg-rose-500/10 border-rose-500/40 text-rose-100'
                  : 'bg-slate-900/40 border-white/5 text-slate-300'
              }`}
            >
              OPEC+ extends production cuts
            </button>
            <button
              type="button"
              onClick={() => setScenario(s => ({ ...s, refineryOutage: !s.refineryOutage }))}
              className={`w-full text-left p-2 rounded-lg border transition-all ${
                scenario.refineryOutage
                  ? 'bg-amber-500/10 border-amber-500/40 text-amber-100'
                  : 'bg-slate-900/40 border-white/5 text-slate-300'
              }`}
            >
              Major refinery outage
            </button>
            <button
              type="button"
              onClick={() => setScenario(s => ({ ...s, carbonTax: !s.carbonTax }))}
              className={`w-full text-left p-2 rounded-lg border transition-all ${
                scenario.carbonTax
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-100'
                  : 'bg-slate-900/40 border-white/5 text-slate-300'
              }`}
            >
              New global carbon tax
            </button>
            <div className="mt-2 text-[9px] text-slate-500">
              Applied on top of historical/live prices only for visualization.
            </div>
          </div>
        </div>

        <div className="glass-panel p-5 pointer-events-auto">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
              Transition mode
            </span>
            <button
              type="button"
              className={`text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded border transition-all ${
                transitionMode
                  ? 'bg-emerald-500/20 text-emerald-100 border-emerald-400/60'
                  : 'bg-slate-900/70 text-slate-300 border-white/10'
              }`}
              onClick={() => setTransitionMode(v => !v)}
            >
              {transitionMode ? 'ON' : 'OFF'}
            </button>
          </div>
          <p className="text-[10px] text-slate-400 leading-relaxed">
            Focus globe on EV adoption and transition dynamics. Uses EV lens and subtly dims trade flows.
          </p>
        </div>
      </motion.div>

      {/* Intelligence HUDs & Timeline */}
      <div className="absolute top-24 right-6 w-64 z-10 space-y-4 pointer-events-auto">
        <div className="glass-panel p-4">
          <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-2"><Activity size={14} className="text-blue-400" /> Watchlist</h3>
          <div className="space-y-2">
            {watchlist.map(code => {
              const c = displayData.find(x => x.code === code);
              if (!c) return null;
              return (
                <div key={code} className="flex items-center justify-between cursor-pointer hover:bg-white/5 p-1 rounded" onClick={() => handleCountrySearch(c.country)}>
                  <div className="flex items-center gap-2"><span className="text-[10px] font-bold bg-slate-800 px-1 rounded">{c.code}</span><span className="text-xs">{c.country}</span></div>
                  <div className={`text-xs font-mono font-bold ${c.priceChange > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>${toUnit(c.petrolPrice).toFixed(2)}</div>
                </div>
              );
            })}
          </div>
        </div>
        <div className="glass-panel p-4">
          <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-2">
            Alerts
          </h3>
          <div className="space-y-2">
            <div className="flex gap-1 items-center">
              <select
                className="flex-1 bg-slate-950/70 border border-white/10 text-[10px] p-1.5 rounded text-slate-300 outline-none"
                value={newAlertMetric}
                onChange={e => setNewAlertMetric(e.target.value as PriceMetric)}
              >
                <option value="petrolPrice">Gasoline</option>
                <option value="dieselPrice">Diesel</option>
              </select>
              <select
                className="w-10 bg-slate-950/70 border border-white/10 text-[10px] p-1.5 rounded text-slate-300 outline-none"
                value={newAlertOp}
                onChange={e => setNewAlertOp(e.target.value as '>' | '<')}
              >
                <option value=">">&gt;</option>
                <option value="<">&lt;</option>
              </select>
              <input
                className="w-14 bg-slate-950/70 border border-white/10 text-[10px] p-1.5 rounded text-slate-300 outline-none"
                value={newAlertThreshold}
                onChange={e => setNewAlertThreshold(e.target.value)}
              />
              <span className="text-[10px] text-slate-500">{unitLabel}</span>
            </div>
            <button
              type="button"
              className="w-full mt-1 text-[10px] font-bold uppercase tracking-widest py-1.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20"
              onClick={() => {
                const value = parseFloat(newAlertThreshold);
                if (Number.isNaN(value)) return;
                const alert: PriceAlert = {
                  id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  metric: newAlertMetric,
                  op: newAlertOp,
                  threshold: value
                };
                setAlerts(prev => [...prev, alert]);
              }}
            >
              Add alert
            </button>
          </div>
          {alerts.length > 0 && (
            <div className="mt-3 max-h-32 overflow-y-auto space-y-1 text-[10px]">
              {alerts.map(a => (
                <div
                  key={a.id}
                  className="flex items-center justify-between bg-slate-950/70 border border-white/5 rounded px-2 py-1"
                >
                  <span className="text-slate-300">
                    {a.metric === 'petrolPrice' ? 'Gas' : 'Diesel'} {a.op} {a.threshold.toFixed(2)}
                  </span>
                  <button
                    type="button"
                    className="text-slate-500 hover:text-rose-400"
                    onClick={() => setAlerts(prev => prev.filter(x => x.id !== a.id))}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
          {triggered.items.length > 0 && (
            <div className="mt-2 pt-2 border-t border-white/5 text-[10px] space-y-1">
              <div className="text-slate-400 uppercase tracking-widest">Triggered</div>
              {triggered.items.slice(0, 4).map(({ alert, country }, idx) => (
                <div key={`${alert.id}-${country.code}-${idx}`} className="flex justify-between text-slate-300">
                  <span className="truncate mr-1">{country.code}</span>
                  <span className="font-mono">
                    {alert.metric === 'petrolPrice' ? 'Gas' : 'Diesel'} {alert.op}{' '}
                    {toUnit(country[alert.metric]).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="glass-panel p-4">
          <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-2"><Layers size={14} className="text-blue-400" /> Layers</h3>
          <div className="space-y-2">
            <button onClick={() => setShowVectors(!showVectors)} className={`w-full text-left text-[10px] p-1.5 rounded transition-all ${showVectors ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20' : 'bg-slate-900/40 text-slate-500 border border-white/5'}`}>VECTORS: {showVectors ? 'ON' : 'OFF'}</button>
            <button onClick={() => setShowIncidents(!showIncidents)} className={`w-full text-left text-[10px] p-1.5 rounded transition-all ${showIncidents ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' : 'bg-slate-900/40 text-slate-500 border border-white/5'}`}>INCIDENTS: {showIncidents ? 'ON' : 'OFF'}</button>
            <button onClick={() => setShowTradeFlows(!showTradeFlows)} className={`w-full text-left text-[10px] p-1.5 rounded transition-all ${showTradeFlows ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-slate-900/40 text-slate-500 border border-white/5'}`}>TRADE FLOWS: {showTradeFlows ? 'ON' : 'OFF'}</button>
            <button onClick={() => setShowNewsPins(!showNewsPins)} className={`w-full text-left text-[10px] p-1.5 rounded transition-all ${showNewsPins ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' : 'bg-slate-900/40 text-slate-500 border border-white/5'}`}>NEWS PINS: {showNewsPins ? 'ON' : 'OFF'}</button>
            <button
              onClick={() => setShowRegionClusters(!showRegionClusters)}
              className={`w-full text-left text-[10px] p-1.5 rounded transition-all ${
                showRegionClusters
                  ? 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/40'
                  : 'bg-slate-900/40 text-slate-500 border border-white/5'
              }`}
            >
              VIEW: {showRegionClusters ? 'REGION CLUSTERS' : 'COUNTRY POINTS'}
            </button>
            <select
              className="w-full bg-slate-950/60 border border-white/5 text-[10px] p-2 rounded mt-1 font-bold text-slate-400 outline-none"
              value={activeIntelLayer}
              onChange={(e) => {
                setTransitionMode(false);
                setIntelLayer(e.target.value as any);
              }}
            >
              <option value="prices">Layer: Market Prices</option>
              <option value="ev">Layer: EV Adoption %</option>
              <option value="refinery">Layer: Refinery Capacity</option>
              <option value="gdp">Layer: GDP Exposure</option>
            </select>
          </div>
        </div>
        <div className="glass-panel p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[10px] font-bold text-blue-400 uppercase tracking-widest flex items-center gap-2">
              <Clock size={14} /> Historical Timeline
            </span>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold text-white bg-blue-600/20 px-2 py-0.5 rounded border border-blue-500/30">
                {currentYear}
              </span>
              <button
                type="button"
                className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded bg-slate-900/70 text-slate-300 border border-white/10 hover:border-blue-500/40"
                onClick={() => setIsPlayingHistory(p => !p)}
              >
                {isPlayingHistory ? 'Pause' : 'Play'}
              </button>
            </div>
          </div>
          <input
            type="range"
            min={HISTORY_START_YEAR}
            max={HISTORY_END_YEAR}
            step="1"
            value={currentYear}
            onChange={(e) => {
              setIsPlayingHistory(false);
              setCurrentYear(parseInt(e.target.value));
            }}
            className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
          />
          <div className="flex justify-between text-[8px] text-slate-500 font-mono mt-1">
            <span>{HISTORY_START_YEAR}</span>
            <span>{(HISTORY_START_YEAR + HISTORY_END_YEAR) / 2}</span>
            <span>{HISTORY_END_YEAR}</span>
          </div>
        </div>
      </div>

      {/* ===== BOTTOM COMPARISON, SEARCH, NEWS & QUICK NAV ===== */}
      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 w-full max-w-4xl z-10 px-6 flex flex-col gap-4">
        {comparison.length > 0 && (
          <div className="glass-panel p-3 pointer-events-auto">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                Comparison deck ({comparison.length}/4)
              </span>
              <button
                type="button"
                className="text-[10px] text-slate-500 hover:text-slate-300"
                onClick={() => setComparison([])}
              >
                Clear
              </button>
            </div>
            <div className="flex gap-3 overflow-x-auto scrollbar-hide">
              {comparison.map(c => (
                <div
                  key={c.code}
                  className="min-w-[140px] bg-slate-950/70 border border-white/10 rounded-2xl px-3 py-2 flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                      {c.code}
                    </span>
                    <button
                      type="button"
                      className="text-[10px] text-slate-500 hover:text-rose-400"
                      onClick={() => toggleComparison(c)}
                    >
                      remove
                    </button>
                  </div>
                  <div className="text-xs font-semibold text-slate-100 truncate">{c.country}</div>
                  <div className="flex items-center justify-between text-[10px] mt-1">
                    <span className="text-slate-500">Petrol</span>
                    <span className="font-mono text-slate-100">
                      ${toUnit(c.petrolPrice).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-slate-500">Diesel</span>
                    <span className="font-mono text-slate-100">
                      ${toUnit(c.dieselPrice).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] mt-1">
                    <span
                      className={`font-mono ${
                        c.priceChange > 0 ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      {c.priceChange > 0 ? '+' : ''}
                      {c.priceChange.toFixed(1)}%
                    </span>
                    <span className="text-[9px] uppercase text-slate-500">{c.futureOutlook}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {savedViews.length > 0 && (
          <div className="glass-panel p-2 pointer-events-auto">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                Saved scenes
              </span>
            </div>
            <div className="flex gap-2 overflow-x-auto scrollbar-hide">
              {savedViews.map(view => (
                <button
                  key={view.id}
                  type="button"
                  onClick={() => loadView(view)}
                  className="text-[10px] px-3 py-1 rounded-full bg-slate-900/70 text-slate-200 border border-white/10 hover:border-blue-500/50 whitespace-nowrap"
                >
                  {view.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="glass-panel p-2 pointer-events-auto live-news-ticker">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="flex items-center justify-center w-7 h-7 rounded-full bg-emerald-500/10 border border-emerald-500/40">
                <RadioTower size={16} className="text-emerald-400" />
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-emerald-400">Live Energy Wire</span>
                <span className="text-[10px] text-slate-500 font-mono">Streaming curated macro & micro headlines</span>
              </div>
            </div>
            <div className="flex items-center gap-2 text-[10px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)] animate-pulse" />
                LIVE
              </span>
              <span className="hidden md:inline text-slate-600">·</span>
              <span className="hidden md:inline font-mono">{newsFeed[activeNewsIndex]?.time}</span>
            </div>
          </div>
          <AnimatePresence mode="wait">
            <motion.div
              key={energyNews[activeNewsIndex]?.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.3 }}
              className="mt-2 flex items-center justify-between gap-4"
            >
              <button
                type="button"
                onClick={() => {
                    const regions = newsFeed[activeNewsIndex]?.regions || [];
                  const targetCode = regions[0];
                  if (!targetCode) return;
                  const country = liveData.find(c => c.code === targetCode);
                  if (country) handleCountrySearch(country.country);
                }}
                className="flex-1 text-left group"
              >
                <div className="flex items-center gap-2 mb-1">
                  <span className={`news-pill news-pill-${newsFeed[activeNewsIndex]?.impact || 'neutral'}`}>
                    {newsFeed[activeNewsIndex]?.impact.toUpperCase()}
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono">{newsFeed[activeNewsIndex]?.source}</span>
                </div>
                <div className="text-xs md:text-sm font-semibold text-slate-100 group-hover:text-emerald-300 transition-colors line-clamp-2">
                  {newsFeed[activeNewsIndex]?.headline}
                </div>
              </button>
              <div className="hidden md:flex flex-col items-end justify-center h-full min-w-[120px]">
                <div className="text-[10px] text-slate-500 uppercase font-bold tracking-widest mb-1">Impact</div>
                <div className="inline-flex items-center gap-2 px-2 py-1 rounded-full bg-slate-900/70 border border-white/10">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      newsFeed[activeNewsIndex]?.impact === 'bullish'
                        ? 'bg-rose-400'
                        : newsFeed[activeNewsIndex]?.impact === 'bearish'
                          ? 'bg-emerald-400'
                          : 'bg-slate-400'
                    }`}
                  />
                  <span
                    className={`text-xs font-mono ${
                      newsFeed[activeNewsIndex]?.impact === 'bullish'
                        ? 'text-rose-300'
                        : newsFeed[activeNewsIndex]?.impact === 'bearish'
                          ? 'text-emerald-300'
                          : 'text-slate-300'
                    }`}
                  >
                    {newsFeed[activeNewsIndex]?.impact === 'bearish' ? '↓' : newsFeed[activeNewsIndex]?.impact === 'bullish' ? '↑' : '↔'}{' '}
                    {newsFeed[activeNewsIndex]?.impactPercent.toFixed(1)}%
                  </span>
                  <span className="text-[10px] text-slate-500">vs spot</span>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="glass-panel p-2 flex items-center gap-3 pointer-events-auto relative">
          <Search size={18} className="text-slate-500 ml-2" />
          <input type="text" placeholder="Intelligence search country..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="bg-transparent border-none outline-none text-sm w-full text-white font-medium" />
          <AnimatePresence>
            {searchResults.length > 0 && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} className="absolute bottom-full left-0 right-0 mb-4 glass-panel p-2 overflow-y-auto max-h-60">
                {searchResults.map(c => (
                  <button key={c.code} onClick={() => handleCountrySearch(c.country)} className="w-full text-left p-3 hover:bg-white/5 rounded-xl transition-all flex items-center justify-between group">
                    <span className="text-sm font-bold text-slate-300 group-hover:text-blue-400">{c.country}</span>
                    <ChevronRight size={14} className="text-slate-600 group-hover:text-blue-400" />
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="glass-panel p-3 pointer-events-auto data-stream">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Global Leaderboard</span>
            <span className="text-[10px] text-slate-500 font-mono">{filterType === 'petrolPrice' ? 'Gasoline' : 'Diesel'} · {unitLabel}</span>
          </div>
          <div className="grid grid-cols-3 gap-3 text-[10px]">
            <div>
              <div className="text-[9px] uppercase text-rose-400 mb-1 font-bold">Most Expensive</div>
              {leaderboards.topExpensive.map(c => (
                <button
                  key={c.code}
                  onClick={() => handleCountrySearch(c.country)}
                  className="w-full flex items-center justify-between py-0.5 text-slate-300 hover:text-rose-300"
                >
                  <span className="truncate">{c.country}</span>
                  <span className="font-mono">${toUnit(c[filterType]).toFixed(2)}</span>
                </button>
              ))}
            </div>
            <div>
              <div className="text-[9px] uppercase text-emerald-400 mb-1 font-bold">Most Affordable</div>
              {leaderboards.cheapest.map(c => (
                <button
                  key={c.code}
                  onClick={() => handleCountrySearch(c.country)}
                  className="w-full flex items-center justify-between py-0.5 text-slate-300 hover:text-emerald-300"
                >
                  <span className="truncate">{c.country}</span>
                  <span className="font-mono">${toUnit(c[filterType]).toFixed(2)}</span>
                </button>
              ))}
            </div>
            <div>
              <div className="text-[9px] uppercase text-amber-400 mb-1 font-bold">Biggest Movers</div>
              {leaderboards.movers.map(c => (
                <button
                  key={c.code}
                  onClick={() => handleCountrySearch(c.country)}
                  className="w-full flex items-center justify-between py-0.5 text-slate-300 hover:text-amber-300"
                >
                  <span className="truncate">{c.country}</span>
                  <span className={`font-mono ${c.priceChange > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                    {c.priceChange > 0 ? '+' : ''}{c.priceChange.toFixed(1)}%
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Analysis Panel */}
      <AnimatePresence>
        {selectedCountry && (
          <motion.div initial={{ x: 400, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 400, opacity: 0 }} className="absolute right-0 top-0 bottom-0 w-96 z-30 bg-slate-950/90 backdrop-blur-3xl border-l border-white/5 p-8 overflow-y-auto">
            <button onClick={() => setSelectedCountry(null)} className="absolute top-6 right-6 p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 transition-all"><CloseIcon size={20} /></button>
            <div className="mb-8"><h2 className="text-3xl font-black tracking-tight text-white mb-2">{selectedCountry.country}</h2><div className="flex gap-2"><span className="text-[10px] font-black bg-blue-500/20 text-blue-400 px-2 py-1 rounded uppercase">{selectedCountry.code}</span><span className={`text-[10px] font-black px-2 py-1 rounded uppercase ${selectedCountry.futureOutlook === 'rising' ? 'bg-rose-500/20 text-rose-400' : 'bg-emerald-500/20 text-emerald-400'}`}>{selectedCountry.futureOutlook}</span></div></div>
            <div className="grid grid-cols-2 gap-4 mb-8">
              <div className="bg-white/5 p-4 rounded-2xl border border-white/5"><div className="text-[10px] text-slate-500 font-bold uppercase mb-1">Petrol</div><div className="text-2xl font-mono font-bold text-white">${toUnit(selectedCountry.petrolPrice).toFixed(2)}</div></div>
              <div className="bg-white/5 p-4 rounded-2xl border border-white/5"><div className="text-[10px] text-slate-500 font-bold uppercase mb-1">Diesel</div><div className="text-2xl font-mono font-bold text-white">${toUnit(selectedCountry.dieselPrice).toFixed(2)}</div></div>
            </div>
            <div className="space-y-6">
              <div><h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">Intelligence Summary</h4><p className="text-sm text-slate-300 leading-relaxed font-medium">{selectedCountry.futureImpact}</p></div>
              <div><h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">Historical Vector</h4><Sparkline data={selectedCountry.historicalTrend} color="#38bdf8" /></div>
              <div className="flex flex-col gap-2">
                <button
                  onClick={() => toggleWatchlist(selectedCountry.code)}
                  className={`w-full py-3 rounded-2xl font-bold text-xs tracking-widest transition-all ${
                    watchlist.includes(selectedCountry.code)
                      ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                      : 'bg-blue-500 text-white shadow-[0_8px_24px_rgba(59,130,246,0.3)]'
                  }`}
                >
                  {watchlist.includes(selectedCountry.code) ? 'REMOVE FROM WATCHLIST' : 'ADD TO WATCHLIST'}
                </button>
                <button
                  onClick={() => toggleComparison(selectedCountry)}
                  className={`w-full py-3 rounded-2xl font-bold text-xs tracking-widest border transition-all ${
                    isInComparison(selectedCountry.code)
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                      : 'bg-slate-900/60 text-slate-300 border-white/10 hover:border-emerald-400/40'
                  }`}
                >
                  {isInComparison(selectedCountry.code) ? 'REMOVE FROM COMPARISON' : 'ADD TO COMPARISON DECK'}
                </button>
              </div>
            </div>
            <div className="mt-8 pt-8 border-t border-white/5">
              <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-4">Correlation Metrics</h4>
              <div className="space-y-4">
                <div className="flex justify-between items-center"><span className="text-xs text-slate-500">EV Adoption</span><span className="text-xs font-bold text-white">{selectedCountry.evAdoption}%</span></div>
                <div className="flex justify-between items-center"><span className="text-xs text-slate-500">Refinery Output</span><span className="text-xs font-bold text-white">{selectedCountry.refineryCapacity}M bpd</span></div>
                <div className="flex justify-between items-center"><span className="text-xs text-slate-500">GDP Per Capita</span><span className="text-xs font-bold text-white">${selectedCountry.gdpPerCapita.toLocaleString()}</span></div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <style dangerouslySetInnerHTML={{
        __html: `
        .incident-marker { cursor: pointer; position: relative; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; transform: translate(-50%, -50%); }
        .incident-marker .pulse { position: absolute; width: 100%; height: 100%; border-radius: 50%; background: var(--severity-color); opacity: 0.6; animation: marker-ping 1.5s infinite; }
        .incident-marker .icon { font-size: 16px; z-index: 2; filter: drop-shadow(0 0 4px rgba(0,0,0,0.5)); }
        @keyframes marker-ping { 0% { transform: scale(0.5); opacity: 1; } 100% { transform: scale(2); opacity: 0; } }
        ::-webkit-scrollbar { width: 4px; height: 4px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(56,189,248,0.2); border-radius: 4px; }
        .scrollbar-hide::-webkit-scrollbar { display: none; }
      `}} />
    </div>
  );
}

export default App;
