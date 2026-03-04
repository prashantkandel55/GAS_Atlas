import http from 'node:http';
import { URL } from 'node:url';

const PORT = process.env.PORT || 4000;

const sendJson = (res, status, data) => {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(body);
};

const fetchJson = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Request failed ${res.status}`);
  return res.json();
};

const fetchText = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Request failed ${res.status}`);
  return res.text();
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === '/api/benchmarks') {
    try {
      // Yahoo Finance quote API for WTI and Brent futures
      const data = await fetchJson(
        'https://query1.finance.yahoo.com/v7/finance/quote?symbols=CL=F,BZ=F'
      );
      const result = data.quoteResponse?.result || [];
      const mapOne = (symbol) => {
        const q = result.find(r => r.symbol === symbol);
        if (!q) return null;
        return {
          symbol: q.symbol,
          price: q.regularMarketPrice,
          changePercent: q.regularMarketChangePercent,
          currency: q.currency,
        };
      };
      const wti = mapOne('CL=F');
      const brent = mapOne('BZ=F');
      sendJson(res, 200, { wti, brent, fetchedAt: new Date().toISOString() });
    } catch (err) {
      console.error('benchmarks error', err);
      sendJson(res, 500, { error: 'Failed to fetch benchmarks' });
    }
    return;
  }

  if (url.pathname === '/api/news') {
    try {
      // Example RSS feed focused on business/commodities
      const xml = await fetchText('https://feeds.bbci.co.uk/news/business/rss.xml');
      const items = [];
      const itemRegex = /<item>([\s\S]*?)<\/item>/g;
      let match;
      while ((match = itemRegex.exec(xml)) && items.length < 20) {
        const block = match[1];
        const getTag = (tag) => {
          const m = new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`).exec(block);
          return m ? m[1].trim() : '';
        };
        const title = getTag('title');
        const desc = getTag('description');
        const pubDate = getTag('pubDate');
        if (!title) continue;
        const text = `${title} ${desc}`.toLowerCase();
        // Very rough mapping to regions/countries
        let code = 'US';
        let lat = 37.09;
        let lng = -95.71;
        if (text.includes('china')) { code = 'CN'; lat = 35.86; lng = 104.2; }
        else if (text.includes('europe') || text.includes('euro')) { code = 'DE'; lat = 51.17; lng = 10.45; }
        else if (text.includes('saudi') || text.includes('opec')) { code = 'SA'; lat = 23.89; lng = 45.08; }
        else if (text.includes('india')) { code = 'IN'; lat = 20.59; lng = 78.96; }
        else if (text.includes('russia')) { code = 'RU'; lat = 61.52; lng = 105.32; }
        const impact = text.includes('rise') || text.includes('surge') || text.includes('cut')
          ? 'bullish'
          : text.includes('fall') || text.includes('drop') || text.includes('slump')
            ? 'bearish'
            : 'neutral';
        items.push({
          id: items.length + 1,
          headline: title,
          source: 'BBC Business RSS',
          time: pubDate || 'just now',
          impact,
          impactPercent: impact === 'neutral' ? 0.5 : 2.0,
          regions: [code],
          category: 'market',
          lat,
          lng,
        });
      }
      sendJson(res, 200, { items, fetchedAt: new Date().toISOString() });
    } catch (err) {
      console.error('news error', err);
      sendJson(res, 500, { error: 'Failed to fetch news' });
    }
    return;
  }

  if (url.pathname === '/api/health') {
    sendJson(res, 200, { ok: true });
    return;
  }

  res.writeHead(404, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(JSON.stringify({ error: 'Not found' }));
});

server.listen(PORT, () => {
  console.log(`Data helper server listening on http://localhost:${PORT}`);
});

