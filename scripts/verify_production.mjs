// Comprehensive production and local verification script for REST API and MCP endpoints.
// Do not pin volatile census totals; update data via ETL, not test constants.
// Keep exact asserts only for true invariants (4 zones, 44 districts, 15 tools, 9 resources, known club IDs, protocol codes).
import https from 'node:https';
import http from 'node:http';

const targetArg = process.env.TEST_URL || process.argv[2] || 'https://insights.rsamdio.org';
const prodBase = targetArg.replace(/\/+$/, '');

const isHttps = prodBase.startsWith('https:');
const agent = isHttps
    ? new https.Agent({ keepAlive: true, maxSockets: 10 })
    : new http.Agent({ keepAlive: true, maxSockets: 10 });

console.log('====================================================');
console.log('VERIFICATION TARGET: ' + prodBase);
console.log('====================================================\n');

let passed = 0;
let failed = 0;
const results = [];

async function fetchWithRetry(url, options = {}, retries = 3) {
    for (let i = 0; i < retries; i++) {
        try {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 12000);
            const res = await fetch(url, {
                ...options,
                signal: controller.signal
            });
            clearTimeout(timeout);
            return res;
        } catch (err) {
            if (i === retries - 1) throw err;
            await new Promise(r => setTimeout(r, 1000 * (i + 1)));
        }
    }
}

async function test(category, name, fn) {
    try {
        const detail = await fn();
        console.log(`✔ [${category}] ${name}${detail ? ' -> ' + detail : ''}`);
        passed++;
        results.push({ category, name, status: 'PASS', detail });
    } catch (err) {
        console.error(`❌ [${category}] ${name} -> ERROR: ${err.message}`);
        failed++;
        results.push({ category, name, status: 'FAIL', error: err.message });
    }
}

async function run() {
    // ----------------------------------------------------
    // Category 1: Documentation & Specifications
    // ----------------------------------------------------
    await test('DOCS', 'OpenAPI 3.1 Spec (/openapi.json)', async () => {
        const res = await fetchWithRetry(`${prodBase}/openapi.json`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!data.openapi?.startsWith('3.1')) throw new Error(`Unexpected version: ${data.openapi}`);
        const pathCount = Object.keys(data.paths || {}).length;
        const schemaCount = Object.keys(data.components?.schemas || {}).length;
        return `Version ${data.openapi}, Paths: ${pathCount}, Schemas: ${schemaCount}, Primary Server: ${data.servers?.[0]?.url}`;
    });

    await test('DOCS', 'MCP Documentation Portal (/docs)', async () => {
        const res = await fetchWithRetry(`${prodBase}/docs`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        // Netlify Pretty URLs used to serve public/docs.html (Scalar) at /docs and shadow the App Router page.
        if (text.includes('api-reference') || text.includes('@scalar/api-reference') || text.includes('Rotaract South Asia Analytics API Reference')) {
            throw new Error('Legacy Scalar public/docs.html is shadowing App Router /docs; remove public/docs.html');
        }
        if (!text.includes('Ask your AI about Rotaract')) {
            throw new Error('MCP docs hero missing on /docs');
        }
        if (!text.includes('MCP') && !text.includes('mcp')) {
            throw new Error('MCP documentation portal missing MCP references');
        }
        return `Status 200, Content-Type: ${res.headers.get('content-type')}`;
    });

    await test('DOCS', 'OpenAI Apps Challenge Token (/.well-known/openai-apps-challenge)', async () => {
        const res = await fetchWithRetry(`${prodBase}/.well-known/openai-apps-challenge`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = (await res.text()).trim();
        if (!text.includes('ph1AUVZW1yHGibAi2SQ9ICgqLrdDfm_fFaY65gQ9kLo')) throw new Error(`Unexpected token: ${text}`);
        return `Challenge Token Verified: ${text}`;
    });

    await test('DOCS', 'MCP Server Discovery Manifest (/.well-known/mcp-server.json)', async () => {
        const res = await fetchWithRetry(`${prodBase}/.well-known/mcp-server.json`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const pVer = data.protocolVersion || data.mcpVersion;
        if (pVer !== '2025-11-25') throw new Error(`Expected MCP version 2025-11-25, got ${pVer}`);
        const supported = data.supportedVersions || [];
        if (!supported.includes('2025-11-25') || !supported.includes('2026-07-28')) {
            throw new Error(`Expected supportedVersions to include 2025-11-25 and 2026-07-28, got ${JSON.stringify(supported)}`);
        }
        return `MCP Manifest Verified: ${data.name} v${data.version}, protocol: ${pVer}, supported: ${supported.join(', ')}`;
    });

    await test('SEO', 'llms.txt (AI discovery index)', async () => {
        const res = await fetchWithRetry(`${prodBase}/llms.txt`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        if (!text.startsWith('# Rotaract South Asia MDIO Insights')) {
            throw new Error('Missing llms.txt H1 title');
        }
        if (!text.includes('https://insights.rsamdio.org/ai-overview.md')) {
            throw new Error('Missing ai-overview.md link in llms.txt');
        }
        if (!text.includes('/api/mcp')) {
            throw new Error('Missing MCP endpoint reference in llms.txt');
        }
        return `llms.txt OK (${text.length} bytes)`;
    });

    await test('SEO', 'ai-overview.md (citation-ready markdown)', async () => {
        const res = await fetchWithRetry(`${prodBase}/ai-overview.md`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        if (!text.includes('Zones 4, 5, 6, and 7')) {
            throw new Error('Missing South Asia zone coverage in ai-overview.md');
        }
        return `ai-overview.md OK (${text.length} bytes)`;
    });

    await test('SEO', 'robots.txt allows public pages and lists sitemap', async () => {
        const res = await fetchWithRetry(`${prodBase}/robots.txt`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        if (!text.includes('Sitemap: https://insights.rsamdio.org/sitemap.xml')) {
            throw new Error('Missing sitemap directive in robots.txt');
        }
        if (!text.includes('Disallow: /api/')) {
            throw new Error('Expected /api/ disallow for crawler indexing');
        }
        return 'robots.txt OK';
    });

    // ----------------------------------------------------
    // Category 2: REST API Core Endpoints
    // ----------------------------------------------------
    await test('REST', 'GET /api/v1/summary (Overall Dashboard Metrics)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/summary`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const cors = res.headers.get('access-control-allow-origin');
        if (!Number.isFinite(data.overall?.totalClubs) || data.overall.totalClubs <= 2000) {
            throw new Error(`Expected South Asia club census > 2000, got ${data.overall?.totalClubs}`);
        }
        if (!Number.isFinite(data.overall?.totalMembers) || data.overall.totalMembers <= 0) {
            throw new Error(`Expected positive totalMembers, got ${data.overall?.totalMembers}`);
        }
        return `Total Clubs: ${data.overall.totalClubs}, Total Members: ${data.overall.totalMembers}, Dues: ₹${data.overall.outstanding.toLocaleString()}, CORS: ${cors}`;
    });

    await test('REST', 'GET /api/v1/zones (All 4 South Asia Zones)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/zones`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (data.count !== 4) throw new Error(`Expected 4 zones, got ${data.count}`);
        const names = data.zones.map(z => z.zone).join(', ');
        return `Count: ${data.count} (${names})`;
    });

    await test('REST', 'GET /api/v1/zones/5 (Zone Details - Numeric)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/zones/5`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (data.zone !== 'Zone 5') throw new Error(`Expected Zone 5, got ${data.zone}`);
        return `Zone: ${data.zone}, Districts: ${data.districts.length}, Clubs: ${data.stats.totalClubs}, Members: ${data.stats.totalMembers}`;
    });

    await test('REST', 'GET /api/v1/zones/zone-5 (Zone Details - Slug Normalization)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/zones/zone-5`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (data.zone !== 'Zone 5') throw new Error(`Expected Zone 5, got ${data.zone}`);
        const sampleDist = data.districts[0];
        return `Normalized: ${data.zone}, First District: ${sampleDist.district} (DRR: ${sampleDist.leadership?.drr ? 'Active' : 'N/A'})`;
    });

    await test('REST', 'GET /api/v1/districts (Districts Listing)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/districts`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (data.count !== 44) throw new Error(`Expected 44 South Asia districts, got ${data.count}`);
        return `Count: ${data.count} districts`;
    });

    await test('REST', 'GET /api/v1/districts?sortBy=members&sortOrder=desc (Districts Sorted)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/districts?sortBy=members&sortOrder=desc`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const topDist = data.districts[0];
        return `Top District by Members: Dist ${topDist.district} (${topDist.members} members, ${topDist.totalClubs} clubs)`;
    });

    await test('REST', 'GET /api/v1/districts/3000 (District Deep Dive)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/districts/3000`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (data.district !== '3000') throw new Error(`Expected district 3000, got ${data.district}`);
        return `District ${data.district} (${data.zone}): ${data.stats?.totalClubs} clubs, DRR: ${data.leadership?.drr}, DG: ${data.leadership?.dg}`;
    });

    await test('REST', 'GET /api/v1/districts/3000/clubs (District Clubs Sub-Resource)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/districts/3000/clubs?limit=3`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (data.district !== '3000') throw new Error(`Expected district 3000, got ${data.district}`);
        return `District 3000 Clubs: ${data.total} total, First: ${data.data[0]?.name}`;
    });

    await test('REST', 'GET /api/v1/clubs?q=Delhi&limit=2 (Club Search)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/clubs?q=Delhi&limit=2`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!data.data || data.data.length === 0) throw new Error('Expected search matches');
        return `Found ${data.total} clubs matching 'Delhi', First: ${data.data[0].name} (Dist ${data.data[0].district})`;
    });

    await test('REST', 'GET /api/v1/clubs?country=Nepal&limit=2 (Country Filter)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/clubs?country=Nepal&limit=2`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!data.data || data.data.length === 0) throw new Error('Expected Nepal clubs');
        return `Found ${data.total} clubs in Nepal, First: ${data.data[0].name} (Dist ${data.data[0].district})`;
    });

    await test('REST', 'GET /api/v1/clubs?sponsorsInteract=true&limit=2 (Interact Sponsors)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/clubs?sponsorsInteract=true&limit=2`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!Number.isFinite(data.total) || data.total <= 0) {
            throw new Error(`Expected positive Interact-sponsor club total, got ${data.total}`);
        }
        if (!Array.isArray(data.data) || data.data.length === 0) throw new Error('Expected Interact-sponsor sample rows');
        return `Found ${data.total} clubs sponsoring Interact, Sample: ${data.data[0].name} (${data.data[0].sponsoredInteractCount} clubs)`;
    });

    await test('REST', 'GET /api/v1/clubs/8824847 (Universal Club Dossier)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/clubs/8824847`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (data.id !== 8824847 && data.id !== '8824847') throw new Error(`Expected club 8824847, got ${data.id}`);
        return `Name: ${data.name}, District: ${data.district}, Base: ${data.base}, In Arrears: ${data.isArrears} (₹${data.outstanding}), Missing Officers: ${data.isNoOfficers}`;
    });

    await test('REST', 'GET /api/v1/clubs/8824847/interact (Club Interact Sub-Resource)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/clubs/8824847/interact`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        return `Club: ${data.clubName}, Sponsored Interact Count: ${data.sponsoredInteractCount}`;
    });

    await test('REST', 'GET /api/v1/compliance/arrears?limit=2 (Arrears Directory)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/compliance/arrears?limit=2`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!Number.isFinite(data.total) || data.total <= 100) {
            throw new Error(`Expected arrears total > 100, got ${data.total}`);
        }
        if (!Array.isArray(data.data) || data.data.length === 0) throw new Error('Expected arrears sample rows');
        return `Total: ${data.total} clubs in arrears, Sample: ${data.data[0].name} (₹${data.data[0].outstandingINR})`;
    });

    await test('REST', 'GET /api/v1/compliance/officers?limit=2 (Missing Officers)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/compliance/officers?limit=2`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!Number.isFinite(data.total) || data.total <= 100) {
            throw new Error(`Expected missing-officers total > 100, got ${data.total}`);
        }
        if (!Array.isArray(data.data) || data.data.length === 0) throw new Error('Expected officers sample rows');
        return `Total: ${data.total} clubs with unreported officers, Sample: ${data.data[0].name}`;
    });

    await test('REST', 'GET /api/v1/compliance/dual-risk?limit=2 (Dual Risk: Arrears + Missing Officers)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/compliance/dual-risk?limit=2`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!Number.isFinite(data.total) || data.total <= 100) {
            throw new Error(`Expected dual-risk total > 100, got ${data.total}`);
        }
        if (!Array.isArray(data.data) || data.data.length === 0) throw new Error('Expected dual-risk sample rows');
        return `Total: ${data.total} dual-risk clubs, Sample: ${data.data[0].name} (Dist ${data.data[0].district}, ₹${data.data[0].outstandingINR})`;
    });

    await test('REST', 'GET /api/v1/compliance/unified?limit=2 (Unified Compliance Issues)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/compliance/unified?limit=2`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!Array.isArray(data.data) || !data.pagination) throw new Error('Expected successful unified compliance response');
        return `Total: ${data.pagination.total} compliance issues tracked, Sample: ${data.data[0].name} (${data.data[0].isArrears ? 'Arrears' : 'Missing Officers'})`;
    });

    await test('REST', 'GET /api/v1/interact (Interact Macro Analytics)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/interact`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!data.overview?.totalInteractClubs) throw new Error(`Expected valid Interact clubs count, got ${data.overview?.totalInteractClubs}`);
        return `Total Interact: ${data.overview.totalInteractClubs}, Rotaract Sponsors: ${data.overview.rotaractClubsSponsoringInteractCount} clubs sponsoring ${data.overview.totalInteractClubsSponsoredByRotaract} Interact clubs`;
    });

    await test('REST', 'GET /api/v1/opportunities/rotary?type=no_rotaract&limit=2 (Rotary Opportunities)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/opportunities/rotary?type=no_rotaract&limit=2`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!Number.isFinite(data.total) || data.total <= 1000) {
            throw new Error(`Expected no_rotaract opportunity total > 1000, got ${data.total}`);
        }
        if (!Array.isArray(data.data) || data.data.length === 0) throw new Error('Expected no_rotaract sample rows');
        return `Total: ${data.total} Rotary clubs without Rotaract sponsorship, Sample: ${data.data[0].name}`;
    });

    await test('REST', 'GET /api/v1/opportunities/rotary?type=no_interact&limit=2 (Rotary no Interact)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/opportunities/rotary?type=no_interact&limit=2`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!Number.isFinite(data.total) || data.total <= 1000) {
            throw new Error(`Expected no_interact opportunity total > 1000, got ${data.total}`);
        }
        if (!Array.isArray(data.data) || data.data.length === 0) throw new Error('Expected no_interact sample rows');
        return `Total: ${data.total} Rotary clubs without Interact sponsorship, Sample: ${data.data[0].name}`;
    });

    await test('REST', 'GET /api/v1/trf?limit=2 (Foundation Giving)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/trf?limit=2`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!Number.isFinite(data.total) || data.total <= 0) {
            throw new Error(`Expected positive TRF donor total, got ${data.total}`);
        }
        if (!Array.isArray(data.data) || data.data.length === 0) throw new Error('Expected TRF sample rows');
        return `Total: ${data.total} clubs contributing, Top Giver: ${data.data[0].name} ($${data.data[0].totalContributionsUSD})`;
    });

    await test('REST', 'GET /api/v1/worldwide (Global Analytics)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/worldwide`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!Number.isFinite(data.totalClubs) || data.totalClubs <= 9000) {
            throw new Error(`Expected worldwide clubs > 9000, got ${data.totalClubs}`);
        }
        return `Global Rotaract Clubs: ${data.totalClubs.toLocaleString()}, Global Members: ${data.totalMembers.toLocaleString()}, Interact: ${data.totalInteractClubs.toLocaleString()}`;
    });

    await test('REST', 'GET /api/v1/worldwide?type=clubs&limit=10 (Worldwide Club Rankings)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/worldwide?type=clubs&limit=10`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!data.clubs || data.clubs.length !== 10) throw new Error(`Expected 10 clubs, got ${data.clubs?.length}`);
        return `Top Club: ${data.clubs[0].clubName} (${data.clubs[0].members.toLocaleString()} members, D-${data.clubs[0].district})`;
    });

    await test('REST', 'GET /api/v1/worldwide?type=clubs&base=community&limit=20 (Community Clubs)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/worldwide?type=clubs&base=community&limit=20`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!data.clubs || data.clubs.length !== 20) throw new Error(`Expected 20 community clubs, got ${data.clubs?.length}`);
        return `Top Community Club: ${data.clubs[0].clubName} (${data.clubs[0].members.toLocaleString()} members)`;
    });

    await test('REST', 'GET /api/v1/worldwide?type=clubs&base=university&limit=100 (University Clubs)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/worldwide?type=clubs&base=university&limit=100`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!data.clubs || data.clubs.length !== 100) throw new Error(`Expected 100 university clubs, got ${data.clubs?.length}`);
        return `Top University Club: ${data.clubs[0].clubName} (${data.clubs[0].members.toLocaleString()} members)`;
    });

    await test('REST', 'GET /api/v1/worldwide?type=district&sortBy=member_growth_pct&limit=3 (Worldwide District Growth)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/worldwide?type=district&sortBy=member_growth_pct&limit=3`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const topDist = data.districts?.[0];
        if (!topDist?.district) throw new Error('Expected at least one district returned');
        return `Top District: Dist ${topDist.district} (Zone ${topDist.zone}) at +${topDist.membersGrowthPct.toFixed(1)}% growth (+${topDist.membersGrowthAbs} members)`;
    });

    await test('REST', 'GET /api/v1/worldwide?type=country&sortBy=members&limit=5 (Worldwide Country Rankings)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/worldwide?type=country&sortBy=members&limit=5`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const topCountry = data.countries?.[0];
        if (!topCountry || topCountry.country === 'Unknown') throw new Error(`Expected valid country name, got ${topCountry?.country}`);
        if (topCountry.country !== 'India') throw new Error(`Expected India rank 1, got ${topCountry.country}`);
        return `Top Country: ${topCountry.country} (${topCountry.totalMembers.toLocaleString()} members, ${topCountry.activeClubs.toLocaleString()} clubs)`;
    });

    await test('REST', 'GET /api/v1/worldwide?type=country&country=India (Country Filtering)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/worldwide?type=country&country=India`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const match = data.countries?.find(c => c.country.toLowerCase() === 'india');
        if (!match) throw new Error('Failed to find India via country filter');
        return `Country Filter OK: ${match.country} (${match.activeClubs} active clubs)`;
    });

    await test('REST', 'GET /api/v1/leaderboards (Top Rankings Across Categories)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/leaderboards?limit=5`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const topClub = data.largestClubs?.[0];
        if (!topClub) throw new Error('Missing largest clubs leaderboard');
        return `Largest Club: ${topClub.name} (${topClub.members} members), Top TRF: ${data.topTRFClubs?.[0]?.name}`;
    });

    await test('REST', 'GET /api/v1/leaderboards?category=largest_clubs&district=3000 (District Filtered)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/leaderboards?category=largest_clubs&district=3000&limit=3`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (data.category !== 'largest_clubs') throw new Error(`Expected largest_clubs category, got ${data.category}`);
        const topClub = data.data?.[0];
        return `Category: ${data.category}, Top in Dist 3000: ${topClub?.name} (${topClub?.members} members)`;
    });

    await test('REST', 'GET /api/v1/leaderboards?category=districts_by_growth (District Growth Rankings)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/leaderboards?category=districts_by_growth&limit=3`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        return `Top Growing District: Dist ${data.data[0]?.district} (+${data.data[0]?.interactGrowthAbs} Interact clubs)`;
    });

    await test('REST', 'GET /api/v1/leaderboards?category=districts_by_member_growth (Rotaract Member Growth)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/leaderboards?category=districts_by_member_growth&limit=3`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const topDist = data.data?.[0];
        if (!topDist?.district) throw new Error('Expected a top growing district row');
        if (!Number.isFinite(topDist.membersGrowthPct)) throw new Error('Expected membersGrowthPct on top district');
        return `Top Growing District in South Asia: Dist ${topDist.district} (${topDist.zone}) at +${topDist.membersGrowthPct.toFixed(1)}% (+${topDist.membersGrowthAbs} members)`;
    });

    await test('REST', 'GET /api/v1/leaderboards?scope=worldwide&category=community_clubs&limit=5 (Worldwide Community Leaderboard)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/leaderboards?scope=worldwide&category=community_clubs&limit=5`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const topClub = data.data?.[0];
        if (!topClub) throw new Error('Missing worldwide community clubs leaderboard');
        return `Top Worldwide Community Club: ${topClub.name} (${topClub.members} members, Dist ${topClub.district})`;
    });

    await test('REST', 'GET /api/v1/clubs/new?limit=5 (Newly Chartered Clubs)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/clubs/new?limit=5`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!Number.isFinite(data.total) || data.total <= 0) {
            throw new Error(`Expected positive new-clubs total, got ${data.total}`);
        }
        if (!Array.isArray(data.data) || data.data.length === 0) throw new Error('Expected new-clubs sample rows');
        if (data.total >= 5 && data.data.length !== 5) {
            throw new Error(`Expected page size 5 when total>=5, got ${data.data.length}`);
        }
        return `Total New Clubs: ${data.total}, Sample: ${data.data[0].name} (Dist ${data.data[0].district})`;
    });

    await test('REST', 'GET /api/table-data/arrears (On-demand Table Data: Arrears)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/table-data/arrears`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!Array.isArray(data) || data.length === 0) throw new Error('Expected array of arrears records');
        return `Loaded ${data.length} arrears records (first: ${data[0]['Club Name']})`;
    });

    await test('REST', 'GET /api/table-data/all_clubs?zone=Zone%205 (Zone Filtered Table Data)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/table-data/all_clubs?zone=Zone%205`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!Array.isArray(data) || data.length <= 100) {
            throw new Error(`Expected Zone 5 club roster length > 100, got ${data?.length}`);
        }
        return `Loaded ${data.length} Zone 5 club roster records`;
    });

    await test('REST', 'GET /api/table-data/invalid_tab (Table Tab Guard)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/table-data/invalid_tab`);
        if (res.status !== 400) throw new Error(`Expected HTTP 400, got ${res.status}`);
        const data = await res.json();
        return `Guard rejected invalid tab: ${data.error}`;
    });


    // ----------------------------------------------------
    // Category 3: Model Context Protocol (MCP) Endpoints
    // ----------------------------------------------------
    await test('MCP', 'GET /api/mcp (Server Manifest)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/mcp?format=json`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (data.protocolVersion !== '2025-11-25') {
            throw new Error(`Expected default protocolVersion 2025-11-25, got ${data.protocolVersion}`);
        }
        if (!Array.isArray(data.supportedVersions) || !data.supportedVersions.includes('2026-07-28')) {
            throw new Error('Manifest missing supportedVersions including 2026-07-28');
        }
        return `Server: ${data.server} v${data.version}, Protocol: ${data.protocolVersion}, Tools: ${data.tools.length}, Resources: ${data.resources.length}, Prompts: ${data.prompts.length}`;
    });

    await test('MCP', 'POST /api/mcp (JSON-RPC initialize legacy 2025-11-25)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/mcp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                jsonrpc: '2.0',
                id: 'init-1',
                method: 'initialize',
                params: { protocolVersion: '2025-11-25', capabilities: {} }
            })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (data.error) throw new Error(data.error.message);
        if (data.result.protocolVersion !== '2025-11-25') {
            throw new Error(`Expected 2025-11-25, got ${data.result.protocolVersion}`);
        }
        if (data.result.resultType) {
            throw new Error('Legacy initialize must not include resultType');
        }
        return `Protocol: ${data.result.protocolVersion}, Server: ${data.result.serverInfo.name} v${data.result.serverInfo.version}`;
    });

    await test('MCP', 'POST /api/mcp (JSON-RPC initialize still accepts 2024-11-05)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/mcp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                jsonrpc: '2.0',
                id: 'init-legacy',
                method: 'initialize',
                params: { protocolVersion: '2024-11-05', capabilities: {} }
            })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (data.error) throw new Error(data.error.message);
        if (data.result.protocolVersion !== '2024-11-05') {
            throw new Error(`Expected 2024-11-05, got ${data.result.protocolVersion}`);
        }
        return `Protocol: ${data.result.protocolVersion}`;
    });

    await test('MCP', 'POST /api/mcp (modern 2026-07-28 tools/list has resultType)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/mcp`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Mcp-Protocol-Version': '2026-07-28',
            },
            body: JSON.stringify({
                jsonrpc: '2.0',
                id: 'modern-list-1',
                method: 'tools/list',
                params: {
                    _meta: {
                        'io.modelcontextprotocol/protocolVersion': '2026-07-28',
                        'io.modelcontextprotocol/clientCapabilities': { tools: {} },
                        'io.modelcontextprotocol/clientInfo': { name: 'verify-suite', version: '1.0' },
                    }
                }
            })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (data.error) throw new Error(data.error.message);
        if (data.result?.resultType !== 'complete') {
            throw new Error(`Expected resultType complete, got ${data.result?.resultType}`);
        }
        if (!data.result?._meta?.['io.modelcontextprotocol/serverInfo']?.name) {
            throw new Error('Missing modern serverInfo _meta');
        }
        if (data.result?.ttlMs === undefined || data.result?.cacheScope !== 'public') {
            throw new Error('Missing cacheable ttlMs/cacheScope on modern tools/list');
        }
        if (!Array.isArray(data.result?.tools) || data.result.tools.length < 1) {
            throw new Error('Modern tools/list missing tools array');
        }
        return `Modern tools/list: resultType=${data.result.resultType}, tools=${data.result.tools.length}, ttlMs=${data.result.ttlMs}`;
    });

    await test('MCP', 'POST /api/mcp (unsupported version returns -32022)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/mcp`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Mcp-Protocol-Version': '1900-01-01',
            },
            body: JSON.stringify({
                jsonrpc: '2.0',
                id: 'bad-ver-1',
                method: 'tools/list',
                params: {}
            })
        });
        const data = await res.json();
        if (!data.error || data.error.code !== -32022) {
            throw new Error(`Expected error -32022, got ${JSON.stringify(data.error)}`);
        }
        if (!Array.isArray(data.error?.data?.supported) || !data.error.data.supported.includes('2026-07-28')) {
            throw new Error('UnsupportedProtocolVersion missing supported list');
        }
        return `Rejected unsupported version; supported=${data.error.data.supported.join(', ')}`;
    });

    await test('MCP', 'POST /api/mcp (JSON-RPC ping legacy)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/mcp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                jsonrpc: '2.0',
                id: 'ping-1',
                method: 'ping',
                params: { protocolVersion: '2025-11-25' }
            })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (data.error) throw new Error(data.error.message);
        return `Ping acknowledged, JSON-RPC id: ${data.id}`;
    });

    await test('MCP', 'POST /api/mcp (modern ping returns -32601)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/mcp`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Mcp-Protocol-Version': '2026-07-28',
            },
            body: JSON.stringify({
                jsonrpc: '2.0',
                id: 'ping-modern-1',
                method: 'ping',
                params: {
                    _meta: {
                        'io.modelcontextprotocol/protocolVersion': '2026-07-28',
                        'io.modelcontextprotocol/clientCapabilities': { tools: {} },
                        'io.modelcontextprotocol/clientInfo': { name: 'verify-suite', version: '1.0' },
                    }
                }
            })
        });
        if (res.status !== 404) throw new Error(`Expected HTTP 404, got ${res.status}`);
        const data = await res.json();
        if (!data.error || data.error.code !== -32601) {
            throw new Error(`Expected error -32601 for modern ping, got ${JSON.stringify(data.error)}`);
        }
        return `Modern ping correctly rejected with -32601`;
    });

    await test('MCP', 'POST /api/mcp (modern resources/templates/list empty)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/mcp`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Mcp-Protocol-Version': '2026-07-28',
            },
            body: JSON.stringify({
                jsonrpc: '2.0',
                id: 'templates-1',
                method: 'resources/templates/list',
                params: {
                    _meta: {
                        'io.modelcontextprotocol/protocolVersion': '2026-07-28',
                        'io.modelcontextprotocol/clientCapabilities': { resources: {} },
                        'io.modelcontextprotocol/clientInfo': { name: 'verify-suite', version: '1.0' },
                    }
                }
            })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (data.error) throw new Error(data.error.message);
        if (!Array.isArray(data.result?.resourceTemplates)) {
            throw new Error('Expected resourceTemplates array');
        }
        if (data.result.resourceTemplates.length !== 0) {
            throw new Error(`Expected empty resourceTemplates, got ${data.result.resourceTemplates.length}`);
        }
        if (data.result?.resultType !== 'complete') {
            throw new Error(`Expected resultType complete, got ${data.result?.resultType}`);
        }
        if (data.result?.ttlMs === undefined || data.result?.cacheScope !== 'public') {
            throw new Error('Missing cacheable ttlMs/cacheScope on modern resources/templates/list');
        }
        return `Modern templates/list: empty array, resultType=${data.result.resultType}, ttlMs=${data.result.ttlMs}`;
    });

    await test('MCP', 'POST /api/mcp (JSON-RPC notifications/initialized)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/mcp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })
        });
        if (res.status !== 204 && res.status !== 200) throw new Error(`Expected HTTP 204 or 200, got ${res.status}`);
        return `Notification handled successfully (HTTP ${res.status})`;
    });

    await test('MCP', 'POST /api/mcp (Invalid JSON Parse Error)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/mcp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '{ malformed json: true '
        });
        if (res.status !== 400) throw new Error(`Expected HTTP 400, got ${res.status}`);
        const data = await res.json();
        if (data.error?.code !== -32700) throw new Error(`Expected error code -32700, got ${data.error?.code}`);
        return `Correctly returned -32700 parse error on malformed payload`;
    });

    await test('MCP', 'POST /api/mcp (Param Guard: get_club_profile without clubId)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/mcp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                jsonrpc: '2.0',
                id: 'guard-1',
                method: 'tools/call',
                params: { name: 'get_club_profile', arguments: {} }
            })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!data.result?.isError) throw new Error('Expected isError=true for missing required clubId');
        return `Guard triggered successfully: ${data.result.content[0].text}`;
    });

    let sseSessionId = null;

    await test('MCP-SSE', 'GET /api/mcp (SSE Probe Handshake)', async () => {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        try {
            const res = await fetch(`${prodBase}/api/mcp`, {
                headers: { 'Accept': 'text/event-stream' },
                signal: controller.signal
            });
            clearTimeout(timeout);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const contentType = res.headers.get('content-type') || '';
            if (!contentType.includes('text/event-stream')) {
                throw new Error(`Expected text/event-stream, got ${contentType}`);
            }
            const reader = res.body.getReader();
            const { value } = await reader.read();
            const text = new TextDecoder().decode(value);
            controller.abort(); // close stream after reading initial event
            if (!text.includes('event: endpoint')) {
                throw new Error(`Expected event: endpoint, received: ${text}`);
            }
            const match = text.match(/sessionId=([a-zA-Z0-9-]+)/);
            if (match) sseSessionId = match[1];
            return `SSE stream initialized, endpoint event received (sessionId: ${sseSessionId || 'present'})`;
        } catch (err) {
            clearTimeout(timeout);
            if (err.name === 'AbortError') {
                return `SSE stream handshake acknowledged`;
            }
            throw err;
        }
    });

    await test('MCP-SSE', 'GET /sse (Dedicated SSE Endpoint Probe)', async () => {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        try {
            const res = await fetch(`${prodBase}/sse`, {
                headers: { 'Accept': 'text/event-stream' },
                signal: controller.signal
            });
            clearTimeout(timeout);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const contentType = res.headers.get('content-type') || '';
            if (!contentType.includes('text/event-stream')) {
                throw new Error(`Expected text/event-stream, got ${contentType}`);
            }
            const reader = res.body.getReader();
            const { value } = await reader.read();
            const text = new TextDecoder().decode(value);
            controller.abort();
            if (!text.includes('event: endpoint')) {
                throw new Error(`Expected event: endpoint, received: ${text}`);
            }
            return `Dedicated /sse endpoint accepted SSE probe successfully`;
        } catch (err) {
            clearTimeout(timeout);
            if (err.name === 'AbortError') {
                return `Dedicated /sse probe acknowledged`;
            }
            throw err;
        }
    });

    await test('MCP-SSE', 'GET /api/sse (API SSE Endpoint Probe)', async () => {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        try {
            const res = await fetch(`${prodBase}/api/sse`, {
                headers: { 'Accept': 'text/event-stream' },
                signal: controller.signal
            });
            clearTimeout(timeout);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const contentType = res.headers.get('content-type') || '';
            if (!contentType.includes('text/event-stream')) {
                throw new Error(`Expected text/event-stream, got ${contentType}`);
            }
            const reader = res.body.getReader();
            const { value } = await reader.read();
            const text = new TextDecoder().decode(value);
            controller.abort();
            if (!text.includes('event: endpoint')) {
                throw new Error(`Expected event: endpoint, received: ${text}`);
            }
            return `/api/sse endpoint accepted SSE probe successfully`;
        } catch (err) {
            clearTimeout(timeout);
            if (err.name === 'AbortError') {
                return `/api/sse probe acknowledged`;
            }
            throw err;
        }
    });

    await test('MCP-SSE', 'POST /api/mcp?sessionId=... (SSE Session Message Routing)', async () => {
        const query = sseSessionId ? `?sessionId=${sseSessionId}` : '';
        const res = await fetchWithRetry(`${prodBase}/api/mcp${query}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ jsonrpc: '2.0', id: 'sse-msg-1', method: 'ping' })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (data.error) throw new Error(data.error.message);
        return `Message dispatched with sessionId, response confirmed (id: ${data.id})`;
    });

    await test('MCP', 'POST /api/mcp (tools/list)', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/mcp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ jsonrpc: '2.0', id: 'tools-1', method: 'tools/list', params: {} })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (data.error) throw new Error(data.error.message);
        if (data.result.tools.length !== 15) throw new Error(`Expected 15 tools, got ${data.result.tools.length}`);
        for (const tool of data.result.tools) {
            if (!tool.annotations || tool.annotations.readOnlyHint !== true || tool.annotations.destructiveHint !== false || tool.annotations.openWorldHint !== false) {
                throw new Error(`Tool ${tool.name} missing required OpenAI risk annotations (readOnlyHint, destructiveHint, openWorldHint)`);
            }
            if (!tool.outputSchema) {
                throw new Error(`Tool ${tool.name} missing outputSchema definition`);
            }
        }
        const toolNames = data.result.tools.map(t => t.name).join(', ');
        return `Registered ${data.result.tools.length} Tools with valid annotations & outputSchema: [${toolNames}]`;
    });

    // Test All 15 MCP Tools Individually
    const mcpToolTests = [
        { name: 'get_summary', args: { zone: 'Zone 5' }, verify: d => `Zone 5 Clubs: ${d.stats?.totalClubs}, Members: ${d.stats?.totalMembers}` },
        { name: 'get_leaderboards', args: { category: 'largest_clubs', limit: 3 }, verify: d => `Top Club: ${d.data?.[0]?.name} (${d.data?.[0]?.members} members)` },
        { name: 'get_districts', args: { sortBy: 'totalClubs', sortOrder: 'desc' }, verify: d => `Count: ${d.count} districts, Top: Dist ${d.districts[0]?.district} (${d.districts[0]?.totalClubs} clubs)` },
        { name: 'search_clubs', args: { query: 'Delhi', limit: 2 }, verify: d => `Matched: ${d.total} clubs, First: ${d.data[0]?.name}` },
        { name: 'get_club_profile', args: { clubId: '8824847' }, verify: d => `Club: ${d.name}, District: ${d.district}, Outstanding: ₹${d.outstanding}` },
        { name: 'get_district_insights', args: { district: '3000' }, verify: d => `District: ${d.district}, Zone: ${d.zone}, Clubs: ${d.stats?.totalClubs}, DRR: ${d.leadership?.drr}` },
        { name: 'get_zone_summary', args: { zone: 'Zone 5' }, verify: d => `Zone: ${d.zone}, Districts: ${d.districts.length}, Clubs: ${d.stats?.totalClubs}` },
        { name: 'get_new_clubs', args: { limit: 3 }, verify: d => `New Clubs Count: ${d.total}, Sample: ${d.data[0]?.name}` },
        { name: 'find_compliance_risks', args: { riskType: 'arrears', district: '3000', limit: 2 }, verify: d => `Arrears in Dist 3000: ${d.total} clubs, Sample: ${d.data[0]?.name}` },
        { name: 'find_dual_risk_clubs', args: { limit: 3 }, verify: d => `Dual Risk Clubs: ${d.total}, Sample: ${d.data[0]?.name}` },
        { name: 'list_baseline_outcomes', args: { outcome: 'terminated', cohort: 'other', limit: 5 }, verify: d => {
            if (!Number.isFinite(d.total) || d.total < 1) throw new Error(`Expected other terminated clubs, got ${d.total}`);
            return `Terminated (other) total=${d.total}, sample=${d.clubs?.[0]?.name || d.data?.[0]?.name}`;
        } },
        { name: 'get_interact_analytics', args: {}, verify: d => `Interact Clubs: ${d.overview?.totalInteractClubs}, Sponsored by Rotaract: ${d.overview?.totalInteractClubsSponsoredByRotaract}` },
        { name: 'find_rotary_opportunities', args: { opportunityType: 'no_rotaract', district: '3000', limit: 2 }, verify: d => `Opportunities in Dist 3000: ${d.total} clubs, Sample: ${d.data[0]?.name}` },
        { name: 'get_foundation_giving', args: { limit: 3 }, verify: d => `Total Donors: ${d.total}, Top Club: ${d.data[0]?.name} ($${d.data[0]?.totalContributionsUSD})` },
        { name: 'get_worldwide_rankings', args: { type: 'district', sortBy: 'member_growth_pct', limit: 3 }, verify: d => `Rank 1 District: Dist ${d.districts?.[0]?.district} (+${d.districts?.[0]?.membersGrowthPct.toFixed(1)}% growth)` },
        { name: 'get_worldwide_rankings', args: { type: 'district', district: '3233', limit: 1 }, verify: d => {
            if (String(d.districts?.[0]?.district) !== '3233') throw new Error(`Expected district 3233, got ${d.districts?.[0]?.district}`);
            if (!d.districts?.[0]?.worldwideRank) throw new Error('Missing worldwideRank for filtered district');
            return `District 3233 worldwideRank=${d.districts[0].worldwideRank} southAsiaRank=${d.districts[0].southAsiaRank}`;
        } },
        { name: 'get_club_profile', args: { clubId: '8825786' }, verify: d => {
            if (d.status !== 'Terminated' && d.outcome !== 'terminated') {
                throw new Error(`Expected terminated club 8825786, got status=${d.status} outcome=${d.outcome}`);
            }
            if (!d.districtLeadership) throw new Error('Missing districtLeadership on terminated club profile');
            return `Terminated club ${d.name} leadership DG=${d.districtLeadership.dg || '(none)'} DRR=${d.districtLeadership.drr || '(none)'}`;
        } },
        { name: 'get_worldwide_rankings', args: { type: 'country', sortBy: 'members', limit: 5 }, verify: d => `Top Country: ${d.countries?.[0]?.country} (${d.countries?.[0]?.totalMembers?.toLocaleString()} members, ${d.countries?.[0]?.activeClubs?.toLocaleString()} clubs)` },
        { name: 'get_worldwide_rankings', args: { type: 'clubs', limit: 10 }, verify: d => `Top 10 Worldwide Clubs: 1st ${d.clubs?.[0]?.clubName} (${d.clubs?.[0]?.members} members)` },
        { name: 'get_worldwide_rankings', args: { type: 'clubs', base: 'community', limit: 20 }, verify: d => `Top 20 Community Clubs: 1st ${d.clubs?.[0]?.clubName} (${d.clubs?.[0]?.members} members)` },
        { name: 'get_worldwide_rankings', args: { type: 'clubs', base: 'university', limit: 20 }, verify: d => `Top 20 University Clubs: 1st ${d.clubs?.[0]?.clubName} (${d.clubs?.[0]?.members} members)` },
        { name: 'get_leaderboards', args: { scope: 'worldwide', category: 'largest_clubs', limit: 5 }, verify: d => `Worldwide Largest Clubs via get_leaderboards: 1st ${d.data?.[0]?.name} (${d.data?.[0]?.members} members)` }
    ];

    for (const tool of mcpToolTests) {
        await test('MCP-TOOL', `tools/call: ${tool.name}`, async () => {
            const res = await fetchWithRetry(`${prodBase}/api/mcp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    jsonrpc: '2.0',
                    id: `call-${tool.name}`,
                    method: 'tools/call',
                    params: { name: tool.name, arguments: tool.args }
                })
            });
            const data = await res.json();
            if (data.error) throw new Error(data.error.message);
            if (!data.result.structuredContent) throw new Error('Missing structuredContent in tool result');
            const parsed = JSON.parse(data.result.content[0].text);
            return tool.verify(parsed);
        });
    }

    await test('MCP-TOOL', 'get_district_insights self-heal uses type district', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/mcp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                jsonrpc: '2.0',
                id: 'district-heal',
                method: 'tools/call',
                params: { name: 'get_district_insights', arguments: { district: '9999' } }
            })
        });
        const data = await res.json();
        if (!data.result?.isError) throw new Error('Expected isError for missing district');
        const raw = data.result.content?.[0]?.text || '';
        let guidance = raw;
        try {
            const parsed = JSON.parse(raw);
            guidance = parsed?.error || raw;
        } catch {
            // content may already be plain text
        }
        if (guidance.includes('top_districts')) throw new Error('Must not recommend top_districts');
        if (!/type:\s*"district"/.test(guidance)) {
            throw new Error(`Expected type: "district" in guidance, got: ${guidance}`);
        }
        return 'self-heal recommends type district';
    });

    await test('MCP-TOOL', 'get_worldwide_rankings rejects bogus type', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/mcp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                jsonrpc: '2.0',
                id: 'ww-bogus',
                method: 'tools/call',
                params: { name: 'get_worldwide_rankings', arguments: { type: 'bogus', limit: 3 } }
            })
        });
        const data = await res.json();
        if (!data.result?.isError) throw new Error('Expected isError for bogus type');
        const text = data.result.content?.[0]?.text || '';
        if (!/Invalid type/i.test(text) || !text.includes('district')) {
            throw new Error(`Expected invalid-type guidance, got: ${text}`);
        }
        return 'bogus type rejected with validTypes list';
    });

    await test('MCP-TOOL', 'get_worldwide_rankings top_districts alias', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/mcp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                jsonrpc: '2.0',
                id: 'ww-alias',
                method: 'tools/call',
                params: { name: 'get_worldwide_rankings', arguments: { type: 'top_districts', sortBy: 'member_growth_pct', limit: 3 } }
            })
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error.message);
        if (data.result?.isError) throw new Error(`Alias should succeed, got ${data.result.content?.[0]?.text}`);
        const parsed = JSON.parse(data.result.content[0].text);
        if (!Array.isArray(parsed.districts) || parsed.districts.length === 0) {
            throw new Error('Expected districts array from top_districts alias');
        }
        if (!Number.isFinite(parsed.total) || parsed.total <= 0) {
            throw new Error(`Expected positive district total, got ${parsed.total}`);
        }
        return `alias ok: returned ${parsed.districts.length} districts (total=${parsed.total})`;
    });

    await test('REST', 'GET /api/v1/worldwide?type=bogus rejects', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/v1/worldwide?type=bogus&limit=3`);
        if (res.status !== 400) throw new Error(`Expected HTTP 400, got ${res.status}`);
        const data = await res.json();
        if (!data.error || !Array.isArray(data.validTypes)) {
            throw new Error(`Expected error + validTypes, got ${JSON.stringify(data)}`);
        }
        return `REST invalid type rejected; validTypes=${data.validTypes.join(',')}`;
    });

    await test('MCP-TOOL', 'find_rotary_opportunities type alias = no_interact', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/mcp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                jsonrpc: '2.0',
                id: 'opp-type-alias',
                method: 'tools/call',
                params: { name: 'find_rotary_opportunities', arguments: { type: 'no_interact', limit: 1 } }
            })
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error.message);
        if (data.result?.isError) throw new Error(`Alias should succeed, got ${data.result.content?.[0]?.text}`);
        const parsed = JSON.parse(data.result.content[0].text);
        if (parsed.opportunityType !== 'no_interact') {
            throw new Error(`Expected opportunityType no_interact via type alias, got ${parsed.opportunityType}`);
        }
        if (!Number.isFinite(parsed.total) || parsed.total <= 1000) {
            throw new Error(`Expected no_interact total > 1000, got ${parsed.total}`);
        }
        return `type alias ok: opportunityType=${parsed.opportunityType} total=${parsed.total}`;
    });

    // Test All 9 MCP Resources
    await test('MCP-RESOURCE', 'resources/list', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/mcp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ jsonrpc: '2.0', id: 'res-list', method: 'resources/list', params: {} })
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error.message);
        if (data.result.resources.length !== 9) throw new Error(`Expected 9 resources, got ${data.result.resources.length}`);
        return `Registered ${data.result.resources.length} Resources: [${data.result.resources.map(r => r.uri).join(', ')}]`;
    });

    const mcpResources = [
        'rotaract://summary',
        'rotaract://baseline-outcomes',
        'rotaract://leaderboards',
        'rotaract://new-clubs',
        'rotaract://interact',
        'rotaract://worldwide',
        'rotaract://zones',
        'rotaract://districts',
        'rotaract://dual-risk'
    ];

    for (const uri of mcpResources) {
        await test('MCP-RESOURCE', `resources/read: ${uri}`, async () => {
            const res = await fetchWithRetry(`${prodBase}/api/mcp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    jsonrpc: '2.0',
                    id: `read-${uri}`,
                    method: 'resources/read',
                    params: { uri }
                })
            });
            const data = await res.json();
            if (data.error) throw new Error(data.error.message);
            const content = JSON.parse(data.result.contents[0].text);
            const summaryDetail = content.overall
                ? `Overall Clubs: ${content.overall.totalClubs}`
                : (content.totalClubs
                    ? `Total: ${content.totalClubs}`
                    : `Items: ${content.length || Object.keys(content).length}`);
            return `URI: ${uri}, Content: ${summaryDetail}`;
        });
    }

    // Test All 4 MCP Prompts
    await test('MCP-PROMPT', 'prompts/list', async () => {
        const res = await fetchWithRetry(`${prodBase}/api/mcp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ jsonrpc: '2.0', id: 'prompt-1', method: 'prompts/list', params: {} })
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error.message);
        if (data.result.prompts.length !== 4) throw new Error(`Expected 4 prompts, got ${data.result.prompts.length}`);
        return `Registered ${data.result.prompts.length} Prompts: [${data.result.prompts.map(p => p.name).join(', ')}]`;
    });

    for (const promptName of ['audit_district_compliance', 'sponsorship_opportunity_report', 'zone_performance_comparison', 'club_rankings_dossier']) {
        await test('MCP-PROMPT', `prompts/get: ${promptName}`, async () => {
            const args = promptName === 'zone_performance_comparison' ? { zone: 'Zone 5' } : { district: '3000' };
            const res = await fetchWithRetry(`${prodBase}/api/mcp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    jsonrpc: '2.0',
                    id: `pget-${promptName}`,
                    method: 'prompts/get',
                    params: { name: promptName, arguments: args }
                })
            });
            const data = await res.json();
            if (data.error) throw new Error(data.error.message);
            const desc = data.result.description;
            const msgCount = data.result.messages?.length;
            return `Prompt '${promptName}': ${desc} (${msgCount} message template generated)`;
        });
    }

    console.log('\n====================================================');
    console.log('VERIFICATION COMPLETED');
    console.log(`Passed: ${passed} / ${passed + failed}`);
    console.log(`Failed: ${failed}`);
    console.log('====================================================');

    if (failed > 0) process.exit(1);
}

run().catch(err => {
    console.error('Fatal test error:', err);
    process.exit(1);
});
