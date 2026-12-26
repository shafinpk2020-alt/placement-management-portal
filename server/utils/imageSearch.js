'use strict';
/**
 * Finding a company's logo or cover image on the web.
 *
 * Searches run on this server with Brave's image search API, because Google's
 * Custom Search API no longer accepts new customers and closes on 1 January
 * 2027. Results are only suggestions: a person has to pick one and confirm it
 * before importImage() fetches it.
 *
 * Each result carries a short-lived ticket signed for that company and purpose.
 * The browser sends the ticket back, never an address, so this server only ever
 * fetches pictures that it found itself.
 */
const dns = require('dns');
const net = require('net');
const https = require('https');
const jwt = require('jsonwebtoken');
const { IMAGE_SEARCH, JWT_SECRET } = require('../config');

const searchReady = () => !!IMAGE_SEARCH.key;
const bad = (message, status = 400) => Object.assign(new Error(message), { status });

/* ---------------------------------------------------------------- sources */
const hostOf = (url) => { try { return new URL(/^https?:/i.test(url) ? url : `https://${url}`).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };
const within = (host, domain) => !!domain && domain.includes('.') && (host === domain || host.endsWith(`.${domain}`));

const BRAND_SOURCES = {
  'wikimedia.org': 'Wikimedia Commons', 'wikipedia.org': 'Wikipedia', 'brandfetch.com': 'Brandfetch',
  'brandfolder.com': 'Brandfolder', 'frontify.com': 'Frontify', 'worldvectorlogo.com': 'Worldvectorlogo'
};

function describe(result, domain) {
  const host = hostOf(result.page);
  const imageHost = hostOf(result.image);
  if (within(host, domain) || within(imageHost, domain)) return { trust: 'official', source: domain };
  const brand = Object.keys(BRAND_SOURCES).find(d => within(host, d));
  if (brand) return { trust: 'brand', source: BRAND_SOURCES[brand] };
  return { trust: 'other', source: host };
}

async function ask(q) {
  const params = new URLSearchParams({ q, count: '40', safesearch: 'strict', country: 'ALL', spellcheck: 'false' });
  let res;
  try {
    res = await fetch(`https://api.search.brave.com/res/v1/images/search?${params}`, {
      headers: { Accept: 'application/json', 'X-Subscription-Token': IMAGE_SEARCH.key }, signal: AbortSignal.timeout(12000)
    });
  } catch { throw bad('The image search could not be reached. Try again in a moment.', 502); }
  const body = await res.json().catch(() => ({}));
  if (res.ok) return body.results || [];
  console.error(`[image search] refused (${res.status}): ${body.error?.code || body.error?.detail || 'no reason given'}`);
  throw bad(res.status === 429
    ? 'The image search limit has been reached for now. Try again later, or upload a file.'
    : 'The image search is not available right now. Upload a file instead.', 502);
}

/** Official website first, then brand libraries, then the rest of the web. */
async function findImages({ query, kind, company }) {
  const domain = hostOf(company.website || '');
  const what = kind === 'logo' ? 'logo' : 'office building';
  const searches = [ask(`${query} ${what}`)];
  if (domain.includes('.')) searches.push(ask(`${query} ${kind === 'logo' ? 'logo' : ''} site:${domain}`.replace(/\s+/g, ' ')));
  const done = await Promise.allSettled(searches);
  if (done.every(d => d.status === 'rejected')) throw done[0].reason;

  const seen = new Set();
  const rank = { official: 0, brand: 1, other: 2 };
  return done.flatMap(d => d.value || [])
    .map(r => ({
      title: String(r.title || '').slice(0, 140), page: r.url, image: r.properties?.url, preview: r.thumbnail?.src,
      width: Number(r.properties?.width) || null, height: Number(r.properties?.height) || null
    }))
    .filter(r => {
      if (![r.page, r.image, r.preview].every(u => /^https?:\/\//i.test(u || '')) || !/^https:/i.test(r.preview)) return false;
      if (seen.has(r.image)) return false;
      seen.add(r.image);
      if (!r.width || !r.height) return true;
      return kind === 'logo' ? Math.max(r.width, r.height) >= 120 : r.width >= 800 && r.width > r.height;
    })
    .map(r => ({ ...r, ...describe(r, domain) }))
    .sort((a, b) => rank[a.trust] - rank[b.trust])
    .slice(0, 24)
    .map(({ image, ...r }) => ({
      ...r, ticket: jwt.sign({ use: 'company-image', company: company.id, kind, image, page: r.page }, JWT_SECRET, { expiresIn: '30m' })
    }));
}

function readTicket(ticket, kind, company) {
  try {
    const t = jwt.verify(String(ticket || ''), JWT_SECRET);
    if (t.use === 'company-image' && t.kind === kind && t.company === company.id) return t;
  } catch { /* handled below */ }
  throw bad('That search result has expired. Search again and choose the image once more.');
}

/* ------------------------------------------------- fetching from the web */
const PRIVATE = new net.BlockList();
[['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]
].forEach(([a, n]) => PRIVATE.addSubnet(a, n, 'ipv4'));
const PUBLIC6 = new net.BlockList();
PUBLIC6.addSubnet('2000::', 3, 'ipv6');
// Ranges inside 2000::/3 that wrap an IPv4 address or are reserved.
[['2001::', 32], ['2001:db8::', 32], ['2002::', 16]].forEach(([a, n]) => PRIVATE.addSubnet(a, n, 'ipv6'));

const isPublic = (ip) => (net.isIPv4(ip) ? !PRIVATE.check(ip, 'ipv4') : PUBLIC6.check(ip, 'ipv6') && !PRIVATE.check(ip, 'ipv6'));

/** Looks the name up and connects only if every address it has is public. */
function publicLookup(hostname, options, callback) {
  dns.lookup(hostname, { ...options, all: true }, (err, list) => {
    if (err) return callback(err);
    if (!list.length || !list.every(a => isPublic(a.address))) return callback(new Error('address not allowed'));
    if (options.all) return callback(null, list);
    return callback(null, list[0].address, list[0].family);
  });
}

function get(url, maxBytes) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443') || net.isIP(u.hostname.replace(/^\[|\]$/g, ''))) {
      return reject(new Error('address not allowed'));
    }
    const req = https.get(u, { lookup: publicLookup, agent: false, headers: { Accept: 'image/*', 'User-Agent': 'Mozilla/5.0 (compatible; ImageImport/1.0)' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.destroy();
        return resolve({ redirect: new URL(res.headers.location, u).href });
      }
      if (res.statusCode !== 200) { res.destroy(); return reject(new Error(`answered ${res.statusCode}`)); }
      const parts = [];
      let size = 0;
      res.on('data', (d) => {
        size += d.length;
        if (size > maxBytes) { res.destroy(); reject(bad('That image is too large to use. Choose another one.')); } else parts.push(d);
      });
      res.on('end', () => resolve({ data: Buffer.concat(parts) }));
      res.on('error', reject);
      return undefined;
    });
    const timer = setTimeout(() => req.destroy(new Error('too slow')), 15000);
    req.on('close', () => clearTimeout(timer));
    req.on('error', reject);
    return undefined;
  });
}

async function fetchImage(url, maxBytes) {
  try {
    let at = url.replace(/^http:/i, 'https:');
    for (let hop = 0; hop < 4; hop += 1) {
      const res = await get(at, maxBytes);
      if (res.data) return res.data;
      at = res.redirect;
    }
    throw new Error('too many redirects');
  } catch (e) {
    if (e.status) throw e;
    console.error(`[image search] could not fetch a chosen image: ${e.message}`);
    throw bad('That website did not let the portal copy this image. Open the page, save the file, then upload it here.');
  }
}

module.exports = { searchReady, findImages, readTicket, fetchImage, isPublic };
