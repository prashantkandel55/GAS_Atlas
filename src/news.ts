export interface NewsItem {
    id: number;
    headline: string;
    source: string;
    time: string;
    impact: 'bullish' | 'bearish' | 'neutral';
    impactPercent: number; // estimated % impact on prices
    regions: string[]; // affected country codes
    category: 'geopolitics' | 'supply' | 'demand' | 'policy' | 'climate' | 'market';
    lat?: number;
    lng?: number;
}

export const energyNews: NewsItem[] = [
    {
        id: 1, headline: "OPEC+ extends production cuts by 500K barrels through Q3 2026",
        source: "Reuters", time: "2m ago", impact: "bullish", impactPercent: 3.2,
        regions: ["SA", "AE", "IQ", "KW", "RU"], category: "supply", lat: 23.89, lng: 45.08
    },
    {
        id: 2, headline: "US Strategic Petroleum Reserve drops to lowest level since 1984",
        source: "Bloomberg", time: "15m ago", impact: "bullish", impactPercent: 1.8,
        regions: ["US", "CA", "MX"], category: "supply", lat: 38.89, lng: -77.03
    },
    {
        id: 3, headline: "India announces $2B refinery expansion to reduce import dependency",
        source: "Economic Times", time: "32m ago", impact: "bearish", impactPercent: 1.5,
        regions: ["IN", "PK", "BD"], category: "supply", lat: 28.61, lng: 77.20
    },
    {
        id: 4, headline: "EU carbon border tax takes effect, adding €45/ton to imported fuels",
        source: "Financial Times", time: "1h ago", impact: "bullish", impactPercent: 2.1,
        regions: ["DE", "FR", "IT", "ES"], category: "policy", lat: 50.85, lng: 4.35
    },
    {
        id: 5, headline: "Hurricane season forecast: Above-average activity threatens Gulf refineries",
        source: "NOAA", time: "2h ago", impact: "bullish", impactPercent: 4.5,
        regions: ["US", "MX", "CO", "VE"], category: "climate", lat: 25.76, lng: -80.19
    },
    {
        id: 6, headline: "China's EV sales surpass 60% of new car purchases, cutting gasoline demand",
        source: "Nikkei Asia", time: "3h ago", impact: "bearish", impactPercent: 2.8,
        regions: ["CN", "JP", "KR"], category: "demand", lat: 39.90, lng: 116.40
    },
    {
        id: 7, headline: "Russia-Ukraine ceasefire talks collapse, sanctions to tighten further",
        source: "AP News", time: "4h ago", impact: "bullish", impactPercent: 5.2,
        regions: ["RU", "UA", "DE"], category: "geopolitics", lat: 55.75, lng: 37.61
    },
    {
        id: 8, headline: "Nigeria's Dangote Refinery reaches 80% capacity, reducing African imports",
        source: "Africa Report", time: "5h ago", impact: "bearish", impactPercent: 3.1,
        regions: ["NG", "GH", "KE"], category: "supply", lat: 6.52, lng: 3.37
    },
    {
        id: 9, headline: "Brazil's Petrobras discovers major new pre-salt oil field off Santos Basin",
        source: "Petrobras IR", time: "6h ago", impact: "bearish", impactPercent: 1.9,
        regions: ["BR", "AR", "CL"], category: "supply", lat: -23.55, lng: -46.63
    },
    {
        id: 10, headline: "Japan ends fuel subsidy program after 3 years, retail prices to jump",
        source: "NHK", time: "7h ago", impact: "bullish", impactPercent: 6.8,
        regions: ["JP"], category: "policy", lat: 35.67, lng: 139.65
    },
    {
        id: 11, headline: "Global shipping costs surge 40% as Red Sea diversions continue",
        source: "Lloyd's List", time: "8h ago", impact: "bullish", impactPercent: 2.4,
        regions: ["EG", "SA", "AE"], category: "geopolitics", lat: 21.38, lng: 39.85
    },
    {
        id: 12, headline: "Tesla announces $25K model, accelerating ICE vehicle phase-out",
        source: "TechCrunch", time: "10h ago", impact: "bearish", impactPercent: 1.2,
        regions: ["US", "DE", "CN"], category: "demand", lat: 37.42, lng: -122.08
    },
    {
        id: 13, headline: "Kazakhstan raises fuel export taxes by 30% to stabilize domestic supply",
        source: "Kazinform", time: "12h ago", impact: "bullish", impactPercent: 2.0,
        regions: ["KZ", "RU", "CN"], category: "policy", lat: 51.16, lng: 71.47
    },
    {
        id: 14, headline: "Record heatwave in Europe drives air conditioning demand, straining power grids",
        source: "Copernicus", time: "14h ago", impact: "bullish", impactPercent: 1.5,
        regions: ["ES", "FR", "IT"], category: "climate", lat: 40.41, lng: -3.70
    },
    {
        id: 15, headline: "Venezuela restarts 2 refineries with Chinese investment, output doubles",
        source: "PDVSA", time: "16h ago", impact: "bearish", impactPercent: 0.8,
        regions: ["VE", "CO", "EC"], category: "supply", lat: 10.48, lng: -66.90
    },
];

export const getCategoryIcon = (cat: string) => {
    switch (cat) {
        case 'geopolitics': return '🌐';
        case 'supply': return '🛢️';
        case 'demand': return '📉';
        case 'policy': return '📜';
        case 'climate': return '🌪️';
        case 'market': return '📊';
        default: return '📰';
    }
};
