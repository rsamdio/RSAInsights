import {
    getDashboardSummary,
    getZoneSummary,
    getAllClubs,
    getClubDetails,
    getArrears,
    getNoOfficers,
    getUnifiedIssues,
    getRotaryNoSponsor,
    getRotaryNoInteract,
    getNewClubs,
    getTRFContributions,
    getDistrictOfficers,
    getWorldwideSummary,
    getWorldwideClubs,
    getZoneData,
    getDistrictData,
    getClubMap,
    getDataAsOfDate,
    getBaselineComplianceOutcomes as readBaselineComplianceOutcomes
} from '../api.js';

export const SOUTH_ASIA_ZONES = [4, 5, 6, 7];

/**
 * Maps a Rotary Zone number (1-34) to its recognized global geographic region.
 * @param {string|number} zoneNumber
 * @returns {string}
 */
export function getZoneRegionName(zoneNumber) {
    const z = parseInt(zoneNumber, 10);
    if (SOUTH_ASIA_ZONES.includes(z)) return 'South Asia';
    if ([1, 2, 3].includes(z)) return 'Japan & East Asia';
    if (z === 8) return 'Australia / New Zealand / Pacific';
    if ([9, 10].includes(z)) return 'Southeast Asia & East Asia';
    if (z >= 11 && z <= 20) return 'Europe, Middle East & Africa';
    if (z >= 21 && z <= 25) return 'Latin America & Caribbean';
    if (z >= 26 && z <= 34) return 'North America';
    return 'Worldwide';
}

/**
 * Parses zone input strings (single, multi-zone, or named regions) into an array of zone numbers.
 * Supports: "5", "Zone 6", "4,5,6,7", "South Asia", "Southeast Asia", "Pacific", etc.
 * @param {string|number} [zoneInput]
 * @param {string} [regionInput]
 * @returns {number[]|null} Array of zone numbers to filter by, or null for all zones
 */
export function parseZoneFilter(zoneInput, regionInput = '') {
    const raw = `${zoneInput || ''} ${regionInput || ''}`.toLowerCase().replace(/[_-]/g, ' ').trim();
    if (!raw) return null;

    // Longer / exact aliases first so "usa" does not match substring "sa"
    if (raw.includes('south asia') || raw.includes('southasia') || /(^|\s)sa(\s|$)/.test(raw)) {
        return [4, 5, 6, 7];
    }
    if (raw.includes('southeast') || raw.includes('south east') || /(^|\s)sea(\s|$)/.test(raw)) {
        return [9, 10];
    }
    if (raw.includes('pacific') || raw.includes('australia') || raw.includes('oceania')) {
        return [8];
    }
    if (raw.includes('europe') || raw.includes('middle east') || raw.includes('africa')) {
        return [11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
    }
    if (
        raw.includes('north america')
        || raw.includes('united states')
        || /(^|\s)usa(\s|$)/.test(raw)
        || /(^|\s)us(\s|$)/.test(raw)
        || raw.includes('canada')
    ) {
        return [26, 27, 28, 29, 30, 31, 32, 33, 34];
    }
    if (raw.includes('latin') || raw.includes('south america') || raw.includes('caribbean')) {
        return [21, 22, 23, 24, 25];
    }
    if (raw.includes('worldwide') || raw.includes('global') || /(^|\s)all(\s|$)/.test(raw)) {
        return null;
    }

    const numbers = raw.match(/\d+/g);
    if (numbers && numbers.length > 0) {
        return numbers.map(n => parseInt(n, 10)).filter(n => n > 0 && n <= 34);
    }

    return null;
}

/**
 * Coerces query/MCP boolean-like values. Strings "false", "0", "no" are false.
 * @param {*} val
 * @returns {boolean|undefined} undefined when value is absent
 */
export function parseBool(val) {
    if (val === undefined || val === null || val === '') return undefined;
    if (typeof val === 'boolean') return val;
    if (typeof val === 'number') return val !== 0;
    const s = String(val).trim().toLowerCase();
    if (['true', '1', 'yes', 'y'].includes(s)) return true;
    if (['false', '0', 'no', 'n'].includes(s)) return false;
    return Boolean(val);
}

let _southAsiaDistrictAllowlist = null;

function getSouthAsiaDistrictAllowlist() {
    if (_southAsiaDistrictAllowlist) return _southAsiaDistrictAllowlist;
    const map = Object.create(null);
    try {
        const zoneSummary = getZoneSummary() || [];
        for (const row of zoneSummary) {
            const id = normalizeDistrictId(row['RI District'] || row.District || row.district);
            const zoneNum = parseInt(String(row['RI Zone'] || row.Zone || '').replace(/\D/g, ''), 10);
            if (id && SOUTH_ASIA_ZONES.includes(zoneNum)) {
                map[id] = `Zone ${zoneNum}`;
            }
        }
    } catch {
        // allowlist stays empty; callers with explicit map still work
    }
    _southAsiaDistrictAllowlist = map;
    return map;
}

/**
 * True when a district is in the South Asia Zone45678 allowlist (excludes suspended 3291).
 * @param {string|number} districtId
 * @param {Object} [districtToZoneMap]
 * @returns {boolean}
 */
export function isSouthAsiaDistrict(districtId, districtToZoneMap = null) {
    const id = normalizeDistrictId(districtId);
    if (!id) return false;
    if (id === '3291') return false;
    if (districtToZoneMap && typeof districtToZoneMap === 'object') {
        return Boolean(districtToZoneMap[id]);
    }
    return Boolean(getSouthAsiaDistrictAllowlist()[id]);
}

/**
 * Exact / alias country match (avoids substring over-match like "ind" -> India+Indonesia).
 * @param {string} itemCountry
 * @param {string} targetCountry
 * @returns {boolean}
 */
export function matchesCountry(itemCountry, targetCountry) {
    if (!targetCountry) return true;
    const target = String(targetCountry).toLowerCase().trim();
    if (!target) return true;
    const item = String(itemCountry || '').toLowerCase().trim();
    if (!item) return false;
    if (item === target) return true;
    const aliases = {
        india: ['india', 'bharat'],
        nepal: ['nepal'],
        'sri lanka': ['sri lanka', 'srilanka', 'lanka'],
        'united states': ['united states', 'usa', 'us', 'u.s.', 'u.s.a.', 'america'],
        philippines: ['philippines', 'ph'],
        indonesia: ['indonesia', 'id']
    };
    for (const [canonical, list] of Object.entries(aliases)) {
        if (list.includes(target) || target === canonical) {
            return list.includes(item) || item === canonical;
        }
    }
    // Require whole-token equality for short inputs; otherwise exact only
    if (target.length <= 3) return item === target;
    return item === target;
}

/**
 * Checks whether an item's zone matches the requested target zone input.
 * Supports single zone ("5", "Zone 5"), multi-zone ("4,5,6,7"), and region aliases ("South Asia").
 * @param {string|number} itemZone
 * @param {string|number} [targetZoneInput]
 * @returns {boolean}
 */
export function matchesZone(itemZone, targetZoneInput) {
    if (!targetZoneInput) return true;
    const allowed = parseZoneFilter(targetZoneInput);
    if (!allowed || allowed.length === 0) return true;
    const itemNum = parseInt(String(itemZone || '').replace(/\D/g, ''), 10);
    return allowed.includes(itemNum);
}

/**
 * Returns the country name for a South Asian district.
 * District 3220 is Sri Lanka (and Maldives), District 3292 is Nepal (and Bhutan),
 * and the remaining 42 South Asian districts are in India.
 * @param {string|number} districtId
 * @returns {string}
 */
export function getSouthAsiaDistrictCountry(districtId) {
    const d = String(districtId).trim();
    if (d === '3220') return 'Sri Lanka';
    if (d === '3292') return 'Nepal';
    return 'India';
}

/**
 * Normalizes zone identifier to "Zone X" format.
 * @param {string|number} zone
 * @returns {string}
 */
export function normalizeZoneName(zone) {
    if (!zone) return '';
    const str = zone.toString().trim();
    if (/^zone\s*\d+/i.test(str)) {
        const num = str.replace(/[^0-9]/g, '');
        return `Zone ${num}`;
    }
    const cleanNum = str.replace(/[^0-9]/g, '');
    return cleanNum ? `Zone ${cleanNum}` : str;
}

/**
 * Normalizes district identifier to pure string digits (e.g. "3000").
 * @param {string|number} district
 * @returns {string}
 */
export function normalizeDistrictId(district) {
    if (!district) return '';
    return district.toString().replace(/[^0-9]/g, '').trim();
}

/**
 * Sanitizes pagination options with safe boundary limits.
 * @param {number|string} limit
 * @param {number|string} offset
 * @returns {{ limit: number, offset: number }}
 */
export function sanitizePagination(limit = 25, offset = 0, maxLimit = 100) {
    const requested = limit === undefined || limit === null || limit === ''
        ? 25
        : parseInt(limit, 10);
    const rawLimit = Number.isFinite(requested) && requested > 0 ? requested : 25;
    const parsedLimit = Math.max(1, Math.min(maxLimit, rawLimit));
    const parsedOffset = Math.max(0, parseInt(offset, 10) || 0);
    return {
        limit: parsedLimit,
        offset: parsedOffset,
        limitRequested: rawLimit,
        limitCapped: rawLimit > maxLimit
    };
}

/**
 * Safely validates whether a value is a non-empty, finite number.
 * @param {*} val
 * @returns {boolean}
 */
export function isValidNumber(val) {
    return val !== undefined && val !== null && val !== '' && !isNaN(Number(val));
}

const BASELINE_COMPLIANCE_NOTE =
    'Terminated means the club is no longer active (compared with the July 1 club list). Other = terminated with no July 1 arrears or missing-officer issue. Resolved and still_open apply only to arrears/missing-officer compliance tracking. Termination is never counted as resolution.';

function emptyBaselineTotals() {
    return {
        arrearsTerminated: 0,
        arrearsResolved: 0,
        arrearsStillOpen: 0,
        noOfficersTerminated: 0,
        noOfficersResolved: 0,
        noOfficersStillOpen: 0,
        otherTerminated: 0,
        uniqueTerminatedClubs: 0
    };
}

function extractPreviousComplianceCounts(stats) {
    if (!stats) return emptyBaselineTotals();
    return {
        arrearsTerminated: Number(stats.arrearsTerminated || 0),
        arrearsResolved: Number(stats.arrearsResolved || 0),
        arrearsStillOpen: 0,
        noOfficersTerminated: Number(stats.noOfficersTerminated || 0),
        noOfficersResolved: Number(stats.noOfficersResolved || 0),
        noOfficersStillOpen: 0,
        otherTerminated: Number(stats.otherTerminated || 0),
        uniqueTerminatedClubs: Number(stats.uniqueTerminatedClubs || 0)
    };
}

function cohortDisplayLabel(cohort, cohorts) {
    const list = Array.isArray(cohorts) && cohorts.length
        ? cohorts
        : [cohort].filter(Boolean);
    // Plain-language labels for UI, MCP, and ChatGPT/Claude tables (never say "Both issues").
    if (list.includes('other') && list.length === 1) {
        return 'Neither unpaid dues nor missing officer report on July 1';
    }
    if (list.includes('arrears') && list.includes('missing_officers')) {
        return 'Unpaid dues and missing officer reports';
    }
    if (list.includes('arrears')) return 'Unpaid dues';
    if (list.includes('missing_officers')) return 'Missing officer reports';
    if (list.includes('other')) {
        return 'Neither unpaid dues nor missing officer report on July 1';
    }
    if (cohort === 'both') return 'Unpaid dues and missing officer reports';
    return cohort || '';
}

function buildBaselineComplianceBlock(totals, samples = [], baselineDate = '1 July 2026', meta = {}) {
    return {
        baselineDate,
        note: BASELINE_COMPLIANCE_NOTE,
        totals: {
            arrearsTerminated: Number(totals?.arrearsTerminated || 0),
            arrearsResolved: Number(totals?.arrearsResolved || 0),
            arrearsStillOpen: Number(totals?.arrearsStillOpen || 0),
            noOfficersTerminated: Number(totals?.noOfficersTerminated || 0),
            noOfficersResolved: Number(totals?.noOfficersResolved || 0),
            noOfficersStillOpen: Number(totals?.noOfficersStillOpen || 0),
            otherTerminated: Number(totals?.otherTerminated || 0),
            uniqueTerminatedClubs: Number(meta.uniqueTerminatedClubs ?? totals?.uniqueTerminatedClubs ?? samples.length ?? 0)
        },
        samples,
        samplesTotal: Number(meta.uniqueTerminatedClubs ?? totals?.uniqueTerminatedClubs ?? samples.length ?? 0),
        samplesTruncated: Boolean(meta.samplesTruncated)
    };
}

/**
 * Query July baseline compliance cohort outcomes (terminated / resolved / still_open).
 * @param {Object} options
 * @returns {{ total: number, clubs: Array, totals: Object, baselineDate: string, dataAsOf: string, note: string, pagination: Object }}
 */
export async function getBaselineComplianceOutcomes({
    cohort = '',
    outcome = '',
    zone = '',
    district = '',
    country = '',
    base = '',
    limit = 25,
    offset = 0,
    dedupeTerminated = false,
    maxLimit = 500
} = {}) {
    const payload = readBaselineComplianceOutcomes();
    const { limit: safeLimit, offset: safeOffset } = sanitizePagination(limit, offset, maxLimit);
    const allClubs = Array.isArray(payload?.clubs) ? payload.clubs : [];
    const fileTotals = payload?.totals || emptyBaselineTotals();

    const targetDistricts = district
        ? String(district).split(',').map(d => normalizeDistrictId(d)).filter(Boolean)
        : [];
    const targetZone = zone || '';
    const targetBase = base ? base.toLowerCase().trim() : '';
    const targetCountry = country ? country.toLowerCase().trim() : '';
    const targetCohort = cohort ? String(cohort).toLowerCase().trim() : '';
    const targetOutcome = outcome ? String(outcome).toLowerCase().trim() : '';

    const cohortNorm = targetCohort ? targetCohort.replace(/[\s-]+/g, '_') : '';
    // Raw payload never stores cohort="both"; dual-issue clubs are two rows. Defer both
    // until after geo/outcome filters, then keep IDs present in arrears + missing_officers.
    const deferBothCohort = cohortNorm === 'both';

    let filtered = allClubs.filter(c => {
        if (targetOutcome && c.outcome !== targetOutcome) return false;
        if (targetCohort && !deferBothCohort) {
            if (cohortNorm === 'officers' || cohortNorm === 'no_officers') {
                if (c.cohort !== 'missing_officers') return false;
            } else if (cohortNorm === 'other') {
                if (c.cohort !== 'other') return false;
            } else if (c.cohort !== cohortNorm && c.cohort !== targetCohort) {
                return false;
            }
        }
        if (targetDistricts.length > 0 && !targetDistricts.includes(String(c.district))) return false;
        if (targetZone && !matchesZone(c.zone, targetZone)) return false;
        if (targetBase) {
            const cBase = (c.base || '').toLowerCase();
            if (!cBase.includes(targetBase)) return false;
        }
        if (targetCountry) {
            const cCountry = getSouthAsiaDistrictCountry(c.district).toLowerCase();
            if (!cCountry.includes(targetCountry)) return false;
        }
        return true;
    });

    if (deferBothCohort) {
        const cohortsById = new Map();
        filtered.forEach(c => {
            if (!c.id) return;
            if (!cohortsById.has(c.id)) cohortsById.set(c.id, new Set());
            cohortsById.get(c.id).add(c.cohort);
        });
        const dualIds = new Set(
            [...cohortsById.entries()]
                .filter(([, set]) => set.has('arrears') && set.has('missing_officers'))
                .map(([id]) => id)
        );
        filtered = filtered.filter(c => dualIds.has(c.id));
    }

    const scopedTotals = emptyBaselineTotals();
    const scopedTerminatedIds = new Set();
    filtered.forEach(c => {
        if (c.cohort === 'arrears') {
            if (c.outcome === 'terminated') scopedTotals.arrearsTerminated += 1;
            else if (c.outcome === 'resolved') scopedTotals.arrearsResolved += 1;
            else scopedTotals.arrearsStillOpen += 1;
        } else if (c.cohort === 'missing_officers') {
            if (c.outcome === 'terminated') scopedTotals.noOfficersTerminated += 1;
            else if (c.outcome === 'resolved') scopedTotals.noOfficersResolved += 1;
            else scopedTotals.noOfficersStillOpen += 1;
        } else if (c.cohort === 'other' && c.outcome === 'terminated') {
            scopedTotals.otherTerminated += 1;
        }
        if (c.outcome === 'terminated' && c.id) scopedTerminatedIds.add(String(c.id));
    });
    scopedTotals.uniqueTerminatedClubs = scopedTerminatedIds.size;

    if (dedupeTerminated) {
        const byId = new Map();
        filtered.forEach(c => {
            if (c.outcome !== 'terminated') return;
            const prev = byId.get(c.id);
            if (!prev) {
                byId.set(c.id, {
                    ...c,
                    cohorts: [c.cohort],
                    cohortLabel: cohortDisplayLabel(c.cohort, [c.cohort])
                });
            } else {
                if (!prev.cohorts.includes(c.cohort)) prev.cohorts.push(c.cohort);
                if (c.cohort === 'arrears') {
                    prev.outstandingINR = Number(c.outstandingINR || 0);
                    prev.outstandingUSD = Number(c.outstandingUSD || 0);
                    if (c.base && c.base !== 'Unknown') prev.base = c.base;
                }
                if (c.previousMembers != null && prev.previousMembers == null) {
                    prev.previousMembers = c.previousMembers;
                }
                prev.cohortLabel = cohortDisplayLabel(null, prev.cohorts);
                const issueCohorts = prev.cohorts.filter(x => x === 'arrears' || x === 'missing_officers');
                if (issueCohorts.length > 1) prev.cohort = 'both';
                else if (issueCohorts.length === 1) prev.cohort = issueCohorts[0];
                else prev.cohort = prev.cohorts[0];
            }
        });
        filtered = Array.from(byId.values()).sort((a, b) => {
            const d = String(a.district || '').localeCompare(String(b.district || ''), undefined, { numeric: true });
            if (d !== 0) return d;
            return String(a.name || '').localeCompare(String(b.name || ''));
        });
    }

    const total = filtered.length;
    const clubs = filtered.slice(safeOffset, safeOffset + safeLimit).map(c => {
        const issueOnJuly1 = c.cohortLabel || cohortDisplayLabel(c.cohort, c.cohorts);
        const clubId = String(c.id || '');
        return {
            id: clubId,
            clubId,
            name: c.name || '',
            district: String(c.district || ''),
            zone: normalizeZoneName(c.zone),
            base: c.base || 'Unknown',
            clubType: c.base || 'Unknown',
            cohort: c.cohort || '',
            cohortLabel: issueOnJuly1,
            issueOnJuly1,
            outcome: c.outcome || '',
            outstandingINR: Number(c.outstandingINR || 0),
            outstandingUSD: Number(c.outstandingUSD || 0),
            previousMembers: c.previousMembers != null ? Number(c.previousMembers) : null,
            membersOnJuly1: c.previousMembers != null ? Number(c.previousMembers) : null
        };
    });

    const hasScope = Boolean(targetDistricts.length || targetZone || targetCountry || targetBase || targetCohort || targetOutcome);
    const totalsOut = hasScope ? scopedTotals : {
        ...emptyBaselineTotals(),
        ...fileTotals,
        otherTerminated: Number(fileTotals.otherTerminated || 0),
        uniqueTerminatedClubs: Number(fileTotals.uniqueTerminatedClubs || 0)
    };
    return {
        baselineDate: payload?.baselineDate || '1 July 2026',
        dataAsOf: payload?.dataAsOf || getDataAsOfDate(),
        note: payload?.note || BASELINE_COMPLIANCE_NOTE,
        totals: totalsOut,
        clubs,
        data: clubs,
        total,
        limit: safeLimit,
        offset: safeOffset,
        pagination: {
            total,
            limit: safeLimit,
            offset: safeOffset,
            hasMore: safeOffset + safeLimit < total
        }
    };
}

/**
 * Deduped terminated clubs table rows for Deep Data Drilldown.
 */
export async function getTerminatedClubsTable({
    zone = '',
    district = '',
    country = '',
    base = '',
    limit = 5000,
    offset = 0
} = {}) {
    const result = await getBaselineComplianceOutcomes({
        outcome: 'terminated',
        zone,
        district,
        country,
        base,
        limit,
        offset,
        dedupeTerminated: true,
        maxLimit: 5000
    });
    const rows = result.clubs.map(c => ({
        District: c.district,
        'Club Name': c.name,
        'Club Base': c.base,
        'Issue on July 1': c.issueOnJuly1 || c.cohortLabel,
        Cohort: c.issueOnJuly1 || c.cohortLabel,
        'July Members': c.previousMembers != null ? c.previousMembers : '',
        'Outstanding INR': c.outstandingINR,
        ' USD Outstanding ': c.outstandingUSD,
        'Club ID': c.id,
        'RI Zone': c.zone
    }));
    return {
        ...result,
        clubs: rows,
        data: rows
    };
}

/**
 * Retrieves executive summary metrics, optionally scoped to a single zone.
 * @param {string|number} [zoneId]
 * @returns {Object|null}
 */
export async function getSummary(zoneId) {
    const summary = await getDashboardSummary();
    if (!summary || !summary.current) return null;

    const dataAsOf = getDataAsOfDate();
    const outcomesPayload = readBaselineComplianceOutcomes();
    const baselineDate = outcomesPayload?.baselineDate || '1 July 2026';

    if (zoneId) {
        const rawZone = String(zoneId).toLowerCase().replace(/[_-]/g, ' ').trim();
        if (rawZone === 'all' || rawZone === 'south asia' || rawZone === 'sa' || rawZone === '4,5,6,7' || rawZone === '4 5 6 7' || rawZone === 'zones 4, 5, 6, 7' || rawZone === 'zones 4 5 6 7') {
            // Treat as overall South Asia summary
            const totalClubs = summary.current.overall?.totalClubs || 0;
            const totalMembers = summary.current.overall?.totalMembers || 0;
            const avgMembersPerClub = totalClubs > 0 ? Number((totalMembers / totalClubs).toFixed(1)) : 0;
            const sampleResult = await getBaselineComplianceOutcomes({
                outcome: 'terminated',
                dedupeTerminated: true,
                limit: 5,
                offset: 0
            });
            const prevOverall = summary.previous?.overall || null;
            return {
                dataAsOf,
                scope: 'South Asia (Zones 4, 5, 6, 7)',
                overall: {
                    ...summary.current.overall,
                    avgMembersPerClub
                },
                previousOverall: prevOverall,
                baselineCompliance: buildBaselineComplianceBlock(
                    {
                        ...extractPreviousComplianceCounts(prevOverall),
                        arrearsStillOpen: outcomesPayload?.totals?.arrearsStillOpen || 0,
                        noOfficersStillOpen: outcomesPayload?.totals?.noOfficersStillOpen || 0,
                        otherTerminated: Number(outcomesPayload?.totals?.otherTerminated || sampleResult.totals?.otherTerminated || 0)
                    },
                    sampleResult.clubs,
                    baselineDate,
                    {
                        uniqueTerminatedClubs: sampleResult.total,
                        samplesTruncated: sampleResult.clubs.length < sampleResult.total
                    }
                ),
                averages: {
                    avgMembersPerClub
                },
                zonesSummary: Object.keys(summary.current.zones || {}).map(zKey => {
                    const zStats = summary.current.zones[zKey]?.stats || {};
                    const zClubs = zStats.totalClubs || 0;
                    const zMembers = zStats.totalMembers || 0;
                    return {
                        zone: zKey,
                        totalClubs: zClubs,
                        totalMembers: zMembers,
                        avgMembersPerClub: zClubs > 0 ? Number((zMembers / zClubs).toFixed(1)) : 0
                    };
                })
            };
        }

        const normalizedZone = normalizeZoneName(zoneId);
        const zoneObj = summary.current.zones?.[normalizedZone];
        if (!zoneObj) return null;

        const prevZoneObj = summary.previous?.zones?.[normalizedZone];
        const totalClubs = zoneObj.stats?.totalClubs || 0;
        const totalMembers = zoneObj.stats?.totalMembers || 0;
        const avgMembersPerClub = totalClubs > 0 ? Number((totalMembers / totalClubs).toFixed(1)) : 0;
        const zoneSamples = await getBaselineComplianceOutcomes({
            outcome: 'terminated',
            zone: normalizedZone,
            dedupeTerminated: true,
            limit: 5,
            offset: 0
        });

        return {
            zone: normalizedZone,
            dataAsOf,
            stats: {
                ...zoneObj.stats,
                avgMembersPerClub
            },
            previousStats: prevZoneObj?.stats || null,
            baselineCompliance: buildBaselineComplianceBlock(
                {
                    ...extractPreviousComplianceCounts(prevZoneObj?.stats),
                    otherTerminated: Number(zoneSamples.totals?.otherTerminated || 0)
                },
                zoneSamples.clubs,
                baselineDate,
                {
                    uniqueTerminatedClubs: zoneSamples.total,
                    samplesTruncated: zoneSamples.clubs.length < zoneSamples.total
                }
            ),
            districtCount: Object.keys(zoneObj.districts || {}).length,
            averages: {
                avgMembersPerClub,
                avgClubsPerDistrict: Object.keys(zoneObj.districts || {}).length > 0 ? Number((totalClubs / Object.keys(zoneObj.districts || {}).length).toFixed(1)) : 0
            }
        };
    }

    const totalClubs = summary.current.overall?.totalClubs || 0;
    const totalMembers = summary.current.overall?.totalMembers || 0;
    const avgMembersPerClub = totalClubs > 0 ? Number((totalMembers / totalClubs).toFixed(1)) : 0;
    const sampleResult = await getBaselineComplianceOutcomes({
        outcome: 'terminated',
        dedupeTerminated: true,
        limit: 5,
        offset: 0
    });
    const prevOverall = summary.previous?.overall || null;

    return {
        dataAsOf,
        overall: {
            ...summary.current.overall,
            avgMembersPerClub
        },
        previousOverall: prevOverall,
        baselineCompliance: buildBaselineComplianceBlock(
            {
                ...extractPreviousComplianceCounts(prevOverall),
                arrearsStillOpen: outcomesPayload?.totals?.arrearsStillOpen || 0,
                noOfficersStillOpen: outcomesPayload?.totals?.noOfficersStillOpen || 0,
                otherTerminated: Number(outcomesPayload?.totals?.otherTerminated || sampleResult.totals?.otherTerminated || 0)
            },
            sampleResult.clubs,
            baselineDate,
            {
                uniqueTerminatedClubs: sampleResult.total,
                samplesTruncated: sampleResult.clubs.length < sampleResult.total
            }
        ),
        averages: {
            avgMembersPerClub
        },
        zonesSummary: Object.keys(summary.current.zones || {}).map(zKey => {
            const zStats = summary.current.zones[zKey]?.stats || {};
            const zClubs = zStats.totalClubs || 0;
            const zMembers = zStats.totalMembers || 0;
            return {
                zone: zKey,
                stats: {
                    ...zStats,
                    avgMembersPerClub: zClubs > 0 ? Number((zMembers / zClubs).toFixed(1)) : 0
                },
                districtCount: Object.keys(summary.current.zones[zKey]?.districts || {}).length
            };
        })
    };
}

/**
 * Retrieves all 4 South Asia zones with top-level metrics.
 * @returns {Array<Object>}
 */
export async function getZones() {
    const summary = await getDashboardSummary();
    if (!summary || !summary.current || !summary.current.zones) return [];

    return Object.keys(summary.current.zones).map(zKey => {
        const zData = summary.current.zones[zKey];
        const stats = zData.stats || {};
        const totalClubs = stats.totalClubs || 0;
        const totalMembers = stats.totalMembers || 0;
        return {
            zone: zKey,
            zoneNumber: parseInt(zKey.replace(/[^0-9]/g, ''), 10),
            stats: {
                ...stats,
                avgMembersPerClub: totalClubs > 0 ? Number((totalMembers / totalClubs).toFixed(1)) : 0
            },
            districts: Object.keys(zData.districts || {}).sort((a, b) => Number(a) - Number(b))
        };
    });
}

/**
 * Retrieves granular statistics and district list for a specific zone.
 * @param {string|number} zoneId
 * @returns {Object|null}
 */
export async function getZoneDetails(zoneId) {
    const normalized = normalizeZoneName(zoneId);
    const zoneData = getZoneData(normalized);
    if (!zoneData) return null;

    const officersList = await getDistrictOfficers() || [];
    const officerMap = new Map();
    officersList.forEach(o => {
        officerMap.set(o.District.toString(), o);
    });

    const districtsArray = Object.keys(zoneData.districts || {}).map(dId => {
        const distStats = zoneData.districts[dId];
        const leadership = officerMap.get(dId.toString()) || null;
        return {
            district: dId,
            stats: distStats,
            leadership: leadership ? {
                dg: leadership.DG || '',
                drr: leadership.DRR || '',
                drc: leadership.DRC || ''
            } : null
        };
    }).sort((a, b) => Number(a.district) - Number(b.district));

    const totalClubs = zoneData.stats?.totalClubs || 0;
    const totalMembers = zoneData.stats?.totalMembers || 0;
    const avgMembersPerClub = totalClubs > 0 ? Number((totalMembers / totalClubs).toFixed(1)) : 0;
    const avgClubsPerDistrict = districtsArray.length > 0 ? Number((totalClubs / districtsArray.length).toFixed(1)) : 0;

    // District leaderboards within this zone
    const topDistrictsByClubs = [...districtsArray]
        .sort((a, b) => Number(b.stats?.totalClubs || 0) - Number(a.stats?.totalClubs || 0))
        .slice(0, 5)
        .map((d, idx) => ({
            rank: idx + 1,
            district: d.district,
            totalClubs: Number(d.stats?.totalClubs || 0),
            members: Number(d.stats?.totalMembers || 0),
            drr: d.leadership?.drr || 'Active'
        }));

    const topDistrictsByMembers = [...districtsArray]
        .sort((a, b) => Number(b.stats?.totalMembers || 0) - Number(a.stats?.totalMembers || 0))
        .slice(0, 5)
        .map((d, idx) => ({
            rank: idx + 1,
            district: d.district,
            members: Number(d.stats?.totalMembers || 0),
            totalClubs: Number(d.stats?.totalClubs || 0),
            drr: d.leadership?.drr || 'Active'
        }));

    const topDistrictsByTRF = [...districtsArray]
        .filter(d => Number(d.stats?.trfContributionsUSD || 0) > 0)
        .sort((a, b) => Number(b.stats?.trfContributionsUSD || 0) - Number(a.stats?.trfContributionsUSD || 0))
        .slice(0, 5)
        .map((d, idx) => ({
            rank: idx + 1,
            district: d.district,
            trfContributionsUSD: Number(d.stats?.trfContributionsUSD || 0),
            drr: d.leadership?.drr || 'Active'
        }));

    const topDistrictsByArrears = [...districtsArray]
        .filter(d => Number(d.stats?.outstanding || 0) > 0)
        .sort((a, b) => Number(b.stats?.outstanding || 0) - Number(a.stats?.outstanding || 0))
        .slice(0, 5)
        .map((d, idx) => ({
            rank: idx + 1,
            district: d.district,
            outstandingINR: Number(d.stats?.outstanding || 0),
            arrearsClubs: Number(d.stats?.arrearsClubs || 0),
            drr: d.leadership?.drr || 'Active'
        }));

    // Largest clubs in this zone
    const allClubs = await getAllClubs() || [];
    const zoneClubs = allClubs.filter(c => normalizeZoneName(c['RI Zone'] || c.Zone || c.zone) === normalized);
    const topClubsInZone = [...zoneClubs]
        .sort((a, b) => Number(b['Total Reported Members'] ?? b.members ?? 0) - Number(a['Total Reported Members'] ?? a.members ?? 0))
        .slice(0, 10)
        .map((c, idx) => ({
            rank: idx + 1,
            id: String(c['Club ID'] || c.id || ''),
            name: c['Club Name'] || c.name || '',
            district: String(c.District || c.district || ''),
            base: c['Rotaract Club Base'] || c.base || 'Unknown',
            members: Number(c['Total Reported Members'] ?? c.members ?? 0),
            sponsorClubs: c['Sponsor Clubs'] || c.sponsorClubs || ''
        }));

    const summary = await getDashboardSummary();
    const prevStats = summary?.previous?.zones?.[zoneData.name]?.stats || null;
    const membersGrowthAbs = prevStats ? totalMembers - (prevStats.totalMembers || 0) : 0;
    const membersGrowthPct = (prevStats && prevStats.totalMembers > 0)
        ? Number(((membersGrowthAbs / prevStats.totalMembers) * 100).toFixed(2))
        : 0;
    const clubsGrowthAbs = prevStats ? totalClubs - (prevStats.totalClubs || 0) : 0;
    const clubsGrowthPct = (prevStats && prevStats.totalClubs > 0)
        ? Number(((clubsGrowthAbs / prevStats.totalClubs) * 100).toFixed(2))
        : 0;
    const zoneTerminated = await getBaselineComplianceOutcomes({
        outcome: 'terminated',
        zone: zoneData.name,
        dedupeTerminated: true,
        limit: 5,
        offset: 0
    });

    return {
        zone: zoneData.name,
        zoneNumber: parseInt(zoneData.name.replace(/[^0-9]/g, ''), 10),
        stats: {
            ...zoneData.stats,
            avgMembersPerClub,
            membersGrowthAbs,
            membersGrowthPct,
            clubsGrowthAbs,
            clubsGrowthPct
        },
        kpis: {
            ...zoneData.stats,
            avgMembersPerClub,
            membersGrowthAbs,
            membersGrowthPct,
            clubsGrowthAbs,
            clubsGrowthPct
        },
        districtsCount: districtsArray.length,
        growth: {
            membersGrowthAbs,
            membersGrowthPct,
            clubsGrowthAbs,
            clubsGrowthPct
        },
        averages: {
            avgMembersPerClub,
            avgClubsPerDistrict
        },
        previousStats: prevStats,
        baselineCompliance: buildBaselineComplianceBlock(
            {
                ...extractPreviousComplianceCounts(prevStats),
                otherTerminated: Number(zoneTerminated.totals?.otherTerminated || 0)
            },
            zoneTerminated.clubs,
            (readBaselineComplianceOutcomes()?.baselineDate) || '1 July 2026',
            {
                uniqueTerminatedClubs: zoneTerminated.total,
                samplesTruncated: zoneTerminated.clubs.length < zoneTerminated.total
            }
        ),
        districts: districtsArray,
        rankings: {
            topDistrictsByClubs,
            topDistrictsByMembers,
            topDistrictsByTRF,
            topDistrictsByArrears
        },
        topClubs: {
            largestClubs: topClubsInZone
        }
    };
}

/**
 * Retrieves Rotary districts with key performance indicators, leadership, and growth metrics.
 * Supports sorting by totalClubs, members, arrearsClubs, outstanding, trf, newClubs, interactGrowth, noOfficers, district.
 * @param {string|number} [zoneId]
 * @param {string} [sortBy='district']
 * @param {string} [sortOrder='asc']
 * @returns {Array<Object>}
 */
export async function getDistricts(zoneId, sortBy = 'district', sortOrder = 'asc', country = '') {
    let targetZone = '';
    let targetSortBy = sortBy;
    let targetSortOrder = sortOrder;
    let targetCountry = country;

    if (zoneId && typeof zoneId === 'object') {
        targetZone = zoneId.zone || zoneId.zoneId || '';
        targetSortBy = zoneId.sortBy || sortBy;
        targetSortOrder = zoneId.sortOrder || sortOrder;
        targetCountry = zoneId.country || country;
    } else {
        targetZone = zoneId || '';
    }

    const zoneSummaryData = await getZoneSummary() || [];
    const officersList = await getDistrictOfficers() || [];
    const officerMap = new Map();
    officersList.forEach(o => {
        officerMap.set(o.District.toString(), o);
    });
    const dashboardSummary = await getDashboardSummary();
    const previousZones = dashboardSummary?.previous?.zones || {};

    let filtered = zoneSummaryData;
    if (targetZone) {
        filtered = filtered.filter(d => matchesZone(d['RI Zone'], targetZone));
    }
    if (targetCountry) {
        const cLower = targetCountry.toLowerCase().trim();
        filtered = filtered.filter(d => getSouthAsiaDistrictCountry(d['RI District'].toString()).toLowerCase() === cLower);
    }

    const mapped = filtered.map(d => {
        const dId = d['RI District'].toString();
        const leadership = officerMap.get(dId) || null;
        const totalClubs = Number(d['Total Clubs'] || 0);
        const members = Number(d['Total Reported Members'] ?? d['Members'] ?? 0);
        const avgMembership = totalClubs > 0 ? Number((members / totalClubs).toFixed(1)) : 0;
        const arrearsClubs = Number(d.TotalClubsArrears ?? d.arrearsClubs ?? 0);
        const outstandingINR = Number(d.TotalINR ?? d['Total Outstanding (INR)'] ?? 0);
        const zoneName = normalizeZoneName(d['RI Zone']);
        const prevDistStats = previousZones?.[zoneName]?.districts?.[dId] || null;

        return {
            district: dId,
            zone: zoneName,
            country: getSouthAsiaDistrictCountry(dId),
            totalClubs,
            clubs: totalClubs,
            members,
            avgMembership,
            rotaryClubs: Number(d['Total Rotary Clubs'] || 0),
            rotaryWithoutRotaract: Number(d['Rotary without Rotaract Club'] || 0),
            interactClubs: Number(d['TotalInteractClubs'] || 0),
            suspendedInteractClubs: Number(d['SuspendedInteractClubs'] || 0),
            rotaryWithoutInteract: Number(d['Rotary without Interact Club'] || 0),
            outstandingINR,
            arrearsClubs,
            noOfficersClubs: Number(d['No Officer Total'] || 0),
            trfContributionsUSD: Number(d['Total Contributions USD'] || 0),
            newClubs: Number(d['NewTotalClubs'] || 0),
            // Quarter-over-quarter growth metrics from zone_summary.json
            interactGrowthAbs: Number(d['Interact Growth Abs'] ?? 0),
            interactGrowthPct: Number(d['Interact Growth (%)'] ?? 0),
            arrearsResolved: Number(prevDistStats?.arrearsResolved || 0),
            arrearsTerminated: Number(prevDistStats?.arrearsTerminated || 0),
            noOfficersResolved: Number(prevDistStats?.noOfficersResolved || 0),
            noOfficersTerminated: Number(prevDistStats?.noOfficersTerminated || 0),
            leadership: leadership ? {
                dg: leadership.DG || '',
                drr: leadership.DRR || '',
                drc: leadership.DRC || ''
            } : null
        };
    });

    const isDesc = (targetSortOrder || 'asc').toLowerCase() === 'desc';
    const sortFns = {
        totalClubs: (a, b) => isDesc ? b.totalClubs - a.totalClubs : a.totalClubs - b.totalClubs,
        members: (a, b) => isDesc ? b.members - a.members : a.members - b.members,
        arrearsClubs: (a, b) => isDesc ? b.arrearsClubs - a.arrearsClubs : a.arrearsClubs - b.arrearsClubs,
        outstanding: (a, b) => isDesc ? b.outstandingINR - a.outstandingINR : a.outstandingINR - b.outstandingINR,
        trf: (a, b) => isDesc ? b.trfContributionsUSD - a.trfContributionsUSD : a.trfContributionsUSD - b.trfContributionsUSD,
        newClubs: (a, b) => isDesc ? b.newClubs - a.newClubs : a.newClubs - b.newClubs,
        interactGrowth: (a, b) => isDesc ? b.interactGrowthAbs - a.interactGrowthAbs : a.interactGrowthAbs - b.interactGrowthAbs,
        noOfficers: (a, b) => isDesc ? b.noOfficersClubs - a.noOfficersClubs : a.noOfficersClubs - b.noOfficersClubs,
        district: (a, b) => isDesc ? Number(b.district) - Number(a.district) : Number(a.district) - Number(b.district)
    };
    const sortFn = sortFns[targetSortBy] || sortFns.district;
    return mapped.sort(sortFn);
}


/**
 * Retrieves full analytical dossier for a single district.
 * Includes demographics, leadership, and top clubs (largest, TRF, arrears, new).
 * @param {string|number} districtId
 * @returns {Object|null}
 */
export async function getDistrictDetails(districtId) {
    const cleanId = normalizeDistrictId(districtId);
    const distData = getDistrictData(cleanId);
    if (!distData) return null;

    const officersList = await getDistrictOfficers() || [];
    const leadership = officersList.find(o => o.District.toString() === cleanId) || null;

    const allClubs = await getAllClubs() || [];
    const districtClubs = allClubs.filter(c => String(c.District || c.district) === cleanId);

    const arrearsData = await getArrears() || [];
    const districtArrears = arrearsData.filter(c => String(c.District) === cleanId);

    const noOfficersData = await getNoOfficers() || [];
    const districtNoOfficers = noOfficersData.filter(c => String(c.District) === cleanId);

    const trfData = await getTRFContributions() || [];
    const districtTRF = trfData.filter(c => String(c.District) === cleanId);

    const newClubsData = await getNewClubs() || [];
    const districtNewClubs = newClubsData.filter(c => String(c.District || c.DISTRICT) === cleanId);

    // 1. Largest Clubs by Members in this District
    const largestClubs = [...districtClubs]
        .sort((a, b) => Number(b['Total Reported Members'] ?? b.members ?? 0) - Number(a['Total Reported Members'] ?? a.members ?? 0))
        .slice(0, 5)
        .map((c, idx) => ({
            rank: idx + 1,
            id: String(c['Club ID'] || c.id || ''),
            name: c['Club Name'] || c.name || '',
            base: c['Rotaract Club Base'] || c.base || 'Unknown',
            members: Number(c['Total Reported Members'] ?? c.members ?? 0),
            sponsorClubs: c['Sponsor Clubs'] || c.sponsorClubs || ''
        }));

    // 2. Highest TRF Contributors in this District
    const topTRFClubs = [...districtTRF]
        .sort((a, b) => Number(b['Total Contributions USD'] || 0) - Number(a['Total Contributions USD'] || 0))
        .filter(c => Number(c['Total Contributions USD'] || 0) > 0)
        .slice(0, 5)
        .map((c, idx) => ({
            rank: idx + 1,
            id: String(c['Club No.'] || c['Club No'] || c.id || ''),
            name: c['Club Name'] || c.name || '',
            totalContributionsUSD: Number(c['Total Contributions USD'] || 0),
            annualFundUSD: Number(c['Annual Fund Contribution USD'] || 0),
            sponsorClubs: c['Sponsor Clubs'] || c.sponsorClubs || ''
        }));

    // 3. Highest Outstanding Dues in this District
    const highestArrearsClubs = [...districtArrears]
        .map(c => ({
            ...c,
            _inr: Number(c['Outstanding INR'] ?? c.outstanding ?? c.outstandingINR ?? c[' USD Outstanding '] ?? 0)
        }))
        .filter(c => c._inr > 0)
        .sort((a, b) => b._inr - a._inr)
        .slice(0, 5)
        .map((c, idx) => ({
            rank: idx + 1,
            id: String(c['NF Cust Number'] || c['Club ID'] || c.id || ''),
            name: c['Club Name'] || c.name || '',
            base: c['Club Base'] || c.base || 'Unknown',
            outstandingINR: c._inr,
            outstandingUSD: Number(c[' USD Outstanding '] ?? c.outstandingUSD ?? 0),
            isAtRisk: Boolean(c.isAtRisk || Number(c[' USD Outstanding '] || 0) >= 75)
        }));

    // 4. Newly Chartered Clubs in this District
    const newClubs = districtNewClubs.map((c, idx) => ({
        rank: idx + 1,
        id: String(c['Club ID'] || ''),
        name: c['Club Name'] || '',
        base: c['Club Subtype'] || c.base || 'Unknown',
        charterDate: c['Club Charter Date'] || '',
        members: Number(c['Member Count'] || 0),
        sponsorClubs: c['Sponsor Clubs'] || ''
    }));

    const totalClubsCount = districtClubs.length;
    const totalMembersCount = distData.stats?.totalMembers || 0;
    const avgMembersPerClub = totalClubsCount > 0 ? Number((totalMembersCount / totalClubsCount).toFixed(1)) : 0;
    const avgArrearsPerArrearsClub = districtArrears.length > 0 ? Math.round((distData.stats?.outstanding || 0) / districtArrears.length) : 0;

    const dashboardSummary = await getDashboardSummary();
    const prevDistStats = dashboardSummary?.previous?.zones?.[distData.zone]?.districts?.[cleanId] || null;
    const districtTerminated = await getBaselineComplianceOutcomes({
        outcome: 'terminated',
        district: cleanId,
        dedupeTerminated: true,
        limit: 100,
        offset: 0
    });

    return {
        district: cleanId,
        zone: distData.zone,
        country: getSouthAsiaDistrictCountry(cleanId),
        stats: {
            ...distData.stats,
            avgMembersPerClub
        },
        averages: {
            avgMembersPerClub,
            avgArrearsPerArrearsClub
        },
        previousStats: prevDistStats,
        baselineCompliance: buildBaselineComplianceBlock(
            {
                ...extractPreviousComplianceCounts(prevDistStats),
                otherTerminated: Number(districtTerminated.totals?.otherTerminated || 0)
            },
            districtTerminated.clubs,
            (readBaselineComplianceOutcomes()?.baselineDate) || '1 July 2026',
            {
                uniqueTerminatedClubs: districtTerminated.total,
                samplesTruncated: districtTerminated.clubs.length < districtTerminated.total
            }
        ),
        leadership: leadership ? {
            dg: leadership.DG || '',
            drr: leadership.DRR || '',
            drc: leadership.DRC || ''
        } : null,
        counts: {
            totalClubs: totalClubsCount,
            arrearsClubs: districtArrears.length,
            noOfficersClubs: districtNoOfficers.length,
            trfContributingClubs: districtTRF.length,
            newClubs: districtNewClubs.length
        },
        topClubs: {
            largestClubs,
            topTRFClubs,
            highestArrearsClubs,
            newClubs
        },
        summary: {
            ...distData.stats,
            avgMembersPerClub
        },
        officers: leadership ? {
            dg: leadership.DG || '',
            drr: leadership.DRR || '',
            drc: leadership.DRC || ''
        } : null,
        clubsCount: totalClubsCount,
        issuesCount: districtArrears.length + districtNoOfficers.length
    };
}

/**
 * Searches, filters, and sorts the master roster of Rotaract clubs.
 * Supports sorting by membership, arrears dues, name, ID, or charter date.
 * @param {Object} options
 * @returns {{ clubs: Array<Object>, data: Array<Object>, total: number, limit: number, offset: number, pagination: Object }}
 */
export async function searchClubs({
    q = '',
    query = '',
    district = '',
    zone = '',
    base = '',
    country = '',
    status = '',
    sponsorsInteract,
    sponsors_interact,
    isArrears,
    is_arrears,
    isAtRisk,
    is_at_risk,
    isNoOfficers,
    is_no_officers,
    isDualRisk,
    is_dual_risk,
    isNewClub,
    is_new_club,
    minMembers,
    maxMembers,
    minOutstanding,
    maxOutstanding,
    sortBy = '',
    sortOrder = '',
    limit = 25,
    offset = 0
} = {}) {
    const allClubs = await getAllClubs() || [];
    const { limit: safeLimit, offset: safeOffset, limitRequested, limitCapped } = sanitizePagination(limit, offset);

    const queryLower = (q || query || '').toLowerCase().trim();
    const targetDistrict = district ? normalizeDistrictId(district) : '';
    // Keep raw zone string so multi-zone "4,5,6,7" and "South Asia" work via matchesZone/parseZoneFilter
    const targetZone = zone ? String(zone).trim() : '';
    const targetBase = base ? base.toLowerCase().trim() : '';
    const targetCountry = country ? country.toLowerCase().trim() : '';
    const targetStatus = status ? status.toLowerCase().trim() : '';

    const effectiveIsArrears = parseBool(isArrears !== undefined ? isArrears : is_arrears);
    const effectiveIsAtRisk = parseBool(isAtRisk !== undefined ? isAtRisk : is_at_risk);
    const effectiveIsNoOfficers = parseBool(isNoOfficers !== undefined ? isNoOfficers : is_no_officers);
    const effectiveIsDualRisk = parseBool(isDualRisk !== undefined ? isDualRisk : is_dual_risk);
    const effectiveIsNewClub = parseBool(isNewClub !== undefined ? isNewClub : is_new_club);
    const effectiveSponsorsInteract = parseBool(sponsorsInteract !== undefined ? sponsorsInteract : sponsors_interact);

    let filtered = allClubs.filter(c => {
        if (targetDistrict && String(c.District || c.district) !== targetDistrict) return false;
        if (targetZone && !matchesZone(c['RI Zone'] || c.Zone || c.zone, targetZone)) return false;
        if (targetBase) {
            const cBase = (c['Rotaract Club Base'] || c['Club Base'] || c.base || '').toLowerCase();
            if (!cBase.includes(targetBase)) return false;
        }
        if (targetStatus) {
            const cStatus = (c['Rotaract Club Status'] || c['Club Status'] || c.status || '').toLowerCase();
            if (!cStatus.includes(targetStatus)) return false;
        }
        if (targetCountry && !matchesCountry(c['Country/Geographic Area'] || c.country, targetCountry)) return false;
        if (effectiveSponsorsInteract !== undefined) {
            const hasInteract = Boolean((c.sponsoredInteractCount || 0) > 0 || (c.sponsoredInteractClubs?.length || 0) > 0);
            if (hasInteract !== effectiveSponsorsInteract) return false;
        }
        if (effectiveIsArrears !== undefined) {
            const clubArrears = Boolean(c.isArrears || c.Arrears === 'Yes');
            if (clubArrears !== effectiveIsArrears) return false;
        }
        if (effectiveIsAtRisk !== undefined) {
            const clubAtRisk = Boolean(c.isAtRisk || Number(c.outstandingUSD || 0) >= 75);
            if (clubAtRisk !== effectiveIsAtRisk) return false;
        }
        if (effectiveIsNoOfficers !== undefined) {
            const clubNoOfficers = Boolean(c.isNoOfficers || c.Officers === 'No');
            if (clubNoOfficers !== effectiveIsNoOfficers) return false;
        }
        if (effectiveIsDualRisk !== undefined) {
            const clubDualRisk = Boolean((c.isArrears || c.Arrears === 'Yes') && (c.isNoOfficers || c.Officers === 'No'));
            if (clubDualRisk !== effectiveIsDualRisk) return false;
        }
        if (effectiveIsNewClub !== undefined) {
            if (Boolean(c.isNewClub) !== effectiveIsNewClub) return false;
        }
        if (isValidNumber(minMembers) && Number(minMembers) >= 0) {
            const mem = Number(c['Total Reported Members'] ?? c.members ?? 0);
            if (mem < Number(minMembers)) return false;
        }
        if (isValidNumber(maxMembers) && Number(maxMembers) >= 0) {
            const mem = Number(c['Total Reported Members'] ?? c.members ?? 0);
            if (mem > Number(maxMembers)) return false;
        }
        if (isValidNumber(minOutstanding) && Number(minOutstanding) >= 0) {
            const dues = Number(c.outstandingINR ?? c.outstanding ?? 0);
            if (dues < Number(minOutstanding)) return false;
        }
        if (isValidNumber(maxOutstanding) && Number(maxOutstanding) >= 0) {
            const dues = Number(c.outstandingINR ?? c.outstanding ?? 0);
            if (dues > Number(maxOutstanding)) return false;
        }
        if (queryLower) {
            const name = (c['Club Name'] || c['Rotaract Club Name'] || c.name || '').toLowerCase();
            const id = String(c['Club ID'] || c['Rotaract Club ID'] || c.id || '').toLowerCase();
            const sponsor = (c['Sponsor Clubs'] || c.sponsorClubs || '').toLowerCase();
            const country = (c['Country/Geographic Area'] || c.country || '').toLowerCase();
            if (!name.includes(queryLower) && !id.includes(queryLower) && !sponsor.includes(queryLower) && !country.includes(queryLower)) {
                return false;
            }
        }
        return true;
    });

    // Sorting logic
    const cleanSortBy = (sortBy || '').toLowerCase().trim();
    const cleanOrder = (sortOrder || '').toLowerCase().trim();
    const isDesc = cleanOrder === 'desc' || (!cleanOrder && ['members', 'outstanding', 'trf', 'interact'].includes(cleanSortBy));

    if (cleanSortBy === 'members') {
        filtered.sort((a, b) => {
            const mA = Number(a['Total Reported Members'] ?? a.members ?? 0);
            const mB = Number(b['Total Reported Members'] ?? b.members ?? 0);
            return isDesc ? mB - mA : mA - mB;
        });
    } else if (cleanSortBy === 'member_growth_pct' || cleanSortBy === 'membergrowthpct' || cleanSortBy === 'growth_pct') {
        // Match clubs_by_member_growth: July baseline required for meaningful %.
        // New clubs (previousMembers=0, synthetic 100%) sort after baseline-ranked clubs.
        filtered.sort((a, b) => {
            const prevA = Number(a.previousMembers ?? 0) > 0 ? 1 : 0;
            const prevB = Number(b.previousMembers ?? 0) > 0 ? 1 : 0;
            if (prevA !== prevB) return prevB - prevA;
            const gA = Number(a.memberGrowthPct ?? 0);
            const gB = Number(b.memberGrowthPct ?? 0);
            if (gA !== gB) return isDesc ? gB - gA : gA - gB;
            return Number(b.memberGrowthAbs ?? 0) - Number(a.memberGrowthAbs ?? 0);
        });
    } else if (cleanSortBy === 'member_growth_abs' || cleanSortBy === 'membergrowthabs' || cleanSortBy === 'growth_abs') {
        filtered.sort((a, b) => {
            const prevA = Number(a.previousMembers ?? 0) > 0 ? 1 : 0;
            const prevB = Number(b.previousMembers ?? 0) > 0 ? 1 : 0;
            if (prevA !== prevB) return prevB - prevA;
            const gA = Number(a.memberGrowthAbs ?? 0);
            const gB = Number(b.memberGrowthAbs ?? 0);
            return isDesc ? gB - gA : gA - gB;
        });
    } else if (cleanSortBy === 'outstanding' || cleanSortBy === 'dues') {
        filtered.sort((a, b) => {
            const dA = Number(a.outstandingINR ?? a.outstanding ?? 0);
            const dB = Number(b.outstandingINR ?? b.outstanding ?? 0);
            return isDesc ? dB - dA : dA - dB;
        });
    } else if (cleanSortBy === 'trf') {
        filtered.sort((a, b) => {
            const tA = Number(a.trfTotal || 0);
            const tB = Number(b.trfTotal || 0);
            return isDesc ? tB - tA : tA - tB;
        });
    } else if (cleanSortBy === 'interact') {
        filtered.sort((a, b) => {
            const iA = Number(a.sponsoredInteractCount || 0);
            const iB = Number(b.sponsoredInteractCount || 0);
            return isDesc ? iB - iA : iA - iB;
        });
    } else if (cleanSortBy === 'name') {
        filtered.sort((a, b) => {
            const nA = (a['Club Name'] || a.name || '').toLowerCase();
            const nB = (b['Club Name'] || b.name || '').toLowerCase();
            return isDesc ? nB.localeCompare(nA) : nA.localeCompare(nB);
        });
    } else if (cleanSortBy === 'district') {
        filtered.sort((a, b) => {
            const dA = Number(a.District || a.district || 0);
            const dB = Number(b.District || b.district || 0);
            return isDesc ? dB - dA : dA - dB;
        });
    } else if (cleanSortBy === 'id') {
        filtered.sort((a, b) => {
            const idA = String(a['Club ID'] || a['Rotaract Club ID'] || a.id || '');
            const idB = String(b['Club ID'] || b['Rotaract Club ID'] || b.id || '');
            return isDesc
                ? idB.localeCompare(idA, undefined, { numeric: true })
                : idA.localeCompare(idB, undefined, { numeric: true });
        });
    } else if (cleanSortBy === 'charterdate' || cleanSortBy === 'charter_date') {
        filtered.sort((a, b) => {
            const dateA = new Date(a.charterDate || 0).getTime();
            const dateB = new Date(b.charterDate || 0).getTime();
            return isDesc ? dateB - dateA : dateA - dateB;
        });
    }

    const total = filtered.length;
    const paginated = filtered.slice(safeOffset, safeOffset + safeLimit).map(c => ({
        id: String(c['Club ID'] || c['Rotaract Club ID'] || c.id || ''),
        name: c['Club Name'] || c['Rotaract Club Name'] || c.name || '',
        district: String(c.District || c.district || ''),
        zone: normalizeZoneName(c['RI Zone'] || c.Zone || c.zone),
        base: c['Rotaract Club Base'] || c['Club Base'] || c.base || 'Unknown',
        status: c['Rotaract Club Status'] || c['Club Status'] || c.status || 'Active',
        country: c['Country/Geographic Area'] || c.country || 'Unknown',
        sponsorClubs: (c['Sponsor Clubs'] && c['Sponsor Clubs'] !== 'None Reported') ? c['Sponsor Clubs'] : (c.sponsorClubs || ''),
        members: Number(c['Total Reported Members'] ?? c.members ?? 0),
        previousMembers: Number(c.previousMembers ?? 0),
        memberGrowthAbs: Number(c.memberGrowthAbs ?? 0),
        memberGrowthPct: Number(c.memberGrowthPct ?? 0),
        isArrears: Boolean(c.isArrears || c.Arrears === 'Yes'),
        outstandingINR: Number(c.outstandingINR ?? c.outstanding ?? 0),
        outstandingUSD: Number(c.outstandingUSD ?? 0),
        isAtRisk: Boolean(c.isAtRisk),
        isNoOfficers: Boolean(c.isNoOfficers || c.Officers === 'No'),
        isNewClub: Boolean(c.isNewClub),
        sponsoredInteractCount: Number(c.sponsoredInteractCount || 0),
        sponsoredInteractClubs: c.sponsoredInteractClubs || []
    }));

    return {
        data: paginated,
        clubs: paginated,
        pagination: {
            total,
            limit: safeLimit,
            offset: safeOffset,
            hasMore: safeOffset + safeLimit < total,
            limitRequested,
            limitCapped
        },
        total,
        limit: safeLimit,
        offset: safeOffset,
        limitRequested,
        limitCapped
    };
}

function buildTerminatedClubProfile(match) {
    const district = String(match.district || '');
    const officers = getDistrictOfficers() || [];
    const officer = officers.find(o => String(o.District || o.district || '') === district) || null;
    return {
        id: String(match.id || ''),
        clubId: String(match.id || match.clubId || ''),
        name: match.name || '',
        district,
        zone: normalizeZoneName(match.zone),
        base: match.base || 'Unknown',
        status: 'Terminated',
        country: match.country || getSouthAsiaDistrictCountry(district) || 'Unknown',
        members: 0,
        previousMembers: match.previousMembers != null ? Number(match.previousMembers) : null,
        memberGrowthAbs: null,
        memberGrowthPct: null,
        isArrears: false,
        outstanding: Number(match.outstandingINR || 0),
        outstandingINR: Number(match.outstandingINR || 0),
        outstandingUSD: Number(match.outstandingUSD || 0),
        isAtRisk: false,
        isNoOfficers: false,
        outcome: 'terminated',
        cohort: match.cohort || '',
        cohortLabel: match.cohortLabel || cohortDisplayLabel(match.cohort, match.cohorts),
        issueOnJuly1: match.cohortLabel || match.issueOnJuly1 || cohortDisplayLabel(match.cohort, match.cohorts),
        membersOnJuly1: match.previousMembers != null ? Number(match.previousMembers) : null,
        clubType: match.base || 'Unknown',
        note: 'This club is no longer active (compared with the July 1 club list). Termination is never counted as resolution. Use list_baseline_outcomes for full terminated lists. When speaking to users, include Club ID (clubId), use issueOnJuly1 (for example "Unpaid dues and missing officer reports"), and do not say "Both issues" or "cohort".',
        districtLeadership: {
            dg: officer?.DG || officer?.dg || '',
            drr: officer?.DRR || officer?.drr || '',
            drc: officer?.DRC || officer?.drc || officer?.['DRC Chair'] || ''
        }
    };
}

/**
 * Retrieves a club profile (active club first; terminated since July 1 as fallback).
 * @param {string|number|Object} clubIdOrOpts
 * @returns {Object|null}
 */
export async function getClubProfile(clubIdOrOpts) {
    const clubId = (clubIdOrOpts && typeof clubIdOrOpts === 'object')
        ? (clubIdOrOpts.clubId || clubIdOrOpts.club_id || clubIdOrOpts.clubName || clubIdOrOpts.club_name
            || clubIdOrOpts.name || clubIdOrOpts.id || clubIdOrOpts.query || clubIdOrOpts.q || clubIdOrOpts.club)
        : clubIdOrOpts;
    if (!clubId) return null;
    let profile = getClubDetails(clubId);
    if (!profile) {
        // Fallback search by club name if clubId was name or partial
        const cleanSearch = String(clubId).toLowerCase().trim();
        const allClubs = await getAllClubs() || [];
        const match = allClubs.find(c => {
            const name = (c['Club Name'] || c['Rotaract Club Name'] || c.name || '').toLowerCase();
            const id = String(c['Club ID'] || c['Rotaract Club ID'] || c.id || '').toLowerCase();
            return name === cleanSearch || name.includes(cleanSearch) || id === cleanSearch;
        });
        if (match) {
            const foundId = match['Club ID'] || match['Rotaract Club ID'] || match.id;
            if (foundId) {
                profile = getClubDetails(foundId);
            }
        }
    }
    if (!profile) {
        // Terminated since July 1: still answerable for reviews and "what happened to this club?" queries.
        const cleanSearch = String(clubId).toLowerCase().trim();
        const payload = readBaselineComplianceOutcomes();
        const terminated = (payload?.clubs || []).filter(c => c.outcome === 'terminated');
        let match = terminated.find(c => String(c.id || '') === String(clubId) || String(c.id || '').toLowerCase() === cleanSearch);
        if (!match) {
            match = terminated.find(c => String(c.name || '').toLowerCase() === cleanSearch);
        }
        if (!match) {
            match = terminated.find(c => String(c.name || '').toLowerCase().includes(cleanSearch));
        }
        if (match) {
            profile = buildTerminatedClubProfile(match);
        }
    }
    return profile;
}

/**
 * Retrieves clubs in arrears with optional filtering, sorting, and pagination.
 * Defaults to sorting by highest outstanding balance descending.
 * @param {Object} options
 * @returns {{ clubs: Array<Object>, data: Array<Object>, total: number, limit: number, offset: number, pagination: Object }}
 */
export async function getArrearsList({
    district = '',
    zone = '',
    atRiskOnly = false,
    at_risk_only = false,
    base = '',
    country = '',
    minOutstanding,
    maxOutstanding,
    sortBy = 'outstanding',
    sortOrder = 'desc',
    limit = 25,
    offset = 0
} = {}) {
    const arrearsData = await getArrears() || [];
    const { limit: safeLimit, offset: safeOffset } = sanitizePagination(limit, offset);

    const targetDistrict = district ? normalizeDistrictId(district) : '';
    const targetZone = zone ? normalizeZoneName(zone) : '';
    const targetBase = base ? base.toLowerCase().trim() : '';
    const targetCountry = country ? country.toLowerCase().trim() : '';
    const filterAtRisk = Boolean(atRiskOnly || at_risk_only);

    let filtered = arrearsData.filter(c => {
        if (targetDistrict && String(c.District) !== targetDistrict) return false;
        if (targetZone && !matchesZone(c['RI Zone'] || c['Current Zone'] || c.Zone, targetZone)) return false;
        if (targetBase) {
            const cBase = (c['Club Base'] || '').toLowerCase();
            if (!cBase.includes(targetBase)) return false;
        }
        if (targetCountry && !matchesCountry(c.Country || c.country, targetCountry)) return false;
        if (filterAtRisk && !c.isAtRisk && Number(c[' USD Outstanding '] || 0) < 75) return false;
        if (isValidNumber(minOutstanding) && Number(minOutstanding) >= 0) {
            const dues = Number(c['Outstanding INR'] ?? c.outstanding ?? c.outstandingINR ?? 0);
            if (dues < Number(minOutstanding)) return false;
        }
        if (isValidNumber(maxOutstanding) && Number(maxOutstanding) >= 0) {
            const dues = Number(c['Outstanding INR'] ?? c.outstanding ?? c.outstandingINR ?? 0);
            if (dues > Number(maxOutstanding)) return false;
        }
        return true;
    });

    const isDesc = (sortOrder || 'desc').toLowerCase() === 'desc';
    if (sortBy === 'outstanding' || sortBy === 'dues') {
        filtered.sort((a, b) => {
            const vA = Number(a['Outstanding INR'] ?? a.outstanding ?? a.outstandingINR ?? 0);
            const vB = Number(b['Outstanding INR'] ?? b.outstanding ?? b.outstandingINR ?? 0);
            return isDesc ? vB - vA : vA - vB;
        });
    } else if (sortBy === 'members') {
        filtered.sort((a, b) => {
            const mA = Number(a['Billable Member Count'] || 0);
            const mB = Number(b['Billable Member Count'] || 0);
            return isDesc ? mB - mA : mA - mB;
        });
    } else if (sortBy === 'name') {
        filtered.sort((a, b) => {
            const nA = (a['Club Name'] || '').toLowerCase();
            const nB = (b['Club Name'] || '').toLowerCase();
            return isDesc ? nB.localeCompare(nA) : nA.localeCompare(nB);
        });
    }

    const total = filtered.length;
    const paginated = filtered.slice(safeOffset, safeOffset + safeLimit).map(c => ({
        id: String(c['NF Cust Number'] || c['Club ID'] || ''),
        name: c['Club Name'] || '',
        district: String(c.District || ''),
        zone: normalizeZoneName(c['RI Zone'] || c['Current Zone'] || c.Zone),
        country: c.Country || '',
        base: c['Club Base'] || 'Unknown',
        sponsorClubs: c['Sponsor Clubs'] || c.sponsorClubs || '',
        billableMembers: Number(c['Billable Member Count'] || 0),
        outstandingINR: Number(c['Outstanding INR'] ?? c.outstanding ?? c.outstandingINR ?? 0),
        outstandingUSD: Number(c[' USD Outstanding '] ?? c.outstandingUSD ?? 0),
        isAtRisk: Boolean(c.isAtRisk || Number(c[' USD Outstanding '] || 0) >= 75)
    }));

    return {
        data: paginated,
        clubs: paginated,
        pagination: {
            total,
            limit: safeLimit,
            offset: safeOffset,
            hasMore: safeOffset + safeLimit < total
        },
        total,
        limit: safeLimit,
        offset: safeOffset
    };
}

/**
 * Retrieves clubs missing reported officers on MyRotary.
 * Supports filtering by district, zone, base, country, and lastReportedBefore year.
 * Supports sorting by name, district, or lastReported.
 * @param {Object} options
 * @returns {{ clubs: Array<Object>, data: Array<Object>, total: number, limit: number, offset: number, pagination: Object }}
 */
export async function getMissingOfficersList({
    district = '',
    zone = '',
    base = '',
    country = '',
    lastReportedBefore = '',
    sortBy = 'name',
    sortOrder = 'asc',
    limit = 25,
    offset = 0
} = {}) {
    const noOfficersData = await getNoOfficers() || [];
    const { limit: safeLimit, offset: safeOffset } = sanitizePagination(limit, offset);

    const targetDistrict = district ? normalizeDistrictId(district) : '';
    const targetZone = zone ? normalizeZoneName(zone) : '';
    const targetBase = base ? base.toLowerCase().trim() : '';
    const targetCountry = country ? country.toLowerCase().trim() : '';
    const targetLastReportedBefore = lastReportedBefore ? lastReportedBefore.toString().trim() : '';

    // Build district-to-country map if country filter requested
    let districtCountryMap = null;
    if (targetCountry) {
        const allClubs = await getAllClubs() || [];
        districtCountryMap = new Map();
        allClubs.forEach(c => {
            const dist = String(c.District || '');
            if (dist && !districtCountryMap.has(dist)) {
                districtCountryMap.set(dist, (c['Country/Geographic Area'] || '').toLowerCase());
            }
        });
    }

    let filtered = noOfficersData.filter(c => {
        if (targetDistrict && String(c.District) !== targetDistrict) return false;
        if (targetZone && !matchesZone(c['RI Zone'] || c.Zone, targetZone)) return false;
        if (targetBase) {
            const cBase = (c['Club Base'] || '').toLowerCase();
            if (!cBase.includes(targetBase)) return false;
        }
        if (targetCountry && districtCountryMap) {
            const cCountry = districtCountryMap.get(String(c.District || '')) || '';
            if (!cCountry.includes(targetCountry)) return false;
        }
        if (targetLastReportedBefore) {
            const lr = (c['Last Reported'] || '').toString().trim();
            // Keep only clubs that have never reported or whose last report year < threshold
            if (lr && lr !== 'Unknown' && lr >= targetLastReportedBefore) return false;
        }
        return true;
    });

    const isDesc = (sortOrder || 'asc').toLowerCase() === 'desc';
    if (sortBy === 'district') {
        filtered.sort((a, b) => {
            const dA = Number(a.District || 0);
            const dB = Number(b.District || 0);
            return isDesc ? dB - dA : dA - dB;
        });
    } else if (sortBy === 'lastReported') {
        filtered.sort((a, b) => {
            const rA = (a['Last Reported'] || '0000').toLowerCase();
            const rB = (b['Last Reported'] || '0000').toLowerCase();
            return isDesc ? rB.localeCompare(rA) : rA.localeCompare(rB);
        });
    } else {
        filtered.sort((a, b) => {
            const nA = (a['Rotaract Club Name'] || a['Club Name'] || '').toLowerCase();
            const nB = (b['Rotaract Club Name'] || b['Club Name'] || '').toLowerCase();
            return isDesc ? nB.localeCompare(nA) : nA.localeCompare(nB);
        });
    }

    const total = filtered.length;
    const paginated = filtered.slice(safeOffset, safeOffset + safeLimit).map(c => ({
        id: String(c['Club ID'] || ''),
        name: c['Rotaract Club Name'] || c['Club Name'] || '',
        district: String(c.District || ''),
        zone: normalizeZoneName(c['RI Zone'] || c.Zone),
        base: c['Club Base'] || 'Unknown',
        sponsorClubs: c['Sponsor Clubs'] || c.sponsorClubs || '',
        officerRole: c['Rotaract Role'] || 'Rotaract President',
        officerLastReported: c['Last Reported'] || c['President /Advisor Term Reported'] || c['President / Advisor Term Reported'] || 'Never Reported'
    }));

    return {
        data: paginated,
        clubs: paginated,
        pagination: {
            total,
            limit: safeLimit,
            offset: safeOffset,
            hasMore: safeOffset + safeLimit < total
        },
        total,
        limit: safeLimit,
        offset: safeOffset
    };
}

/**
 * Retrieves Rotary clubs with expansion opportunities (no Rotaract or no Interact).
 * @param {Object} options
 * @returns {{ data: Array<Object>, total: number, limit: number, offset: number, pagination: Object }}
 */
export async function getRotaryOpportunityList({
    opportunity_type,
    type,
    opportunityType,
    district = '',
    zone = '',
    sortBy = 'district',
    sort_by,
    sortOrder = 'asc',
    sort_order,
    limit = 25,
    offset = 0
} = {}) {
    const effectiveType = opportunity_type || opportunityType || type || 'no_rotaract';
    const isNoInteract = effectiveType === 'no_interact';
    const rawData = isNoInteract ? (await getRotaryNoInteract() || []) : (await getRotaryNoSponsor() || []);
    const { limit: safeLimit, offset: safeOffset } = sanitizePagination(limit, offset);

    const targetDistrict = district ? normalizeDistrictId(district) : '';
    const targetZone = zone ? normalizeZoneName(zone) : '';
    const effectiveSortBy = (sortBy || sort_by || 'district').toLowerCase().trim();
    const effectiveSortOrder = (sortOrder || sort_order || 'asc').toLowerCase().trim();
    const isDesc = effectiveSortOrder === 'desc';

    let filtered = rawData.filter(r => {
        // Defense: South Asia Zone45678 allowlist only (exclude suspended district 3291 / Unknown zone)
        const zoneLabel = String(r['RI Zone'] || '');
        if (!zoneLabel || zoneLabel === 'Unknown' || !isSouthAsiaDistrict(r.District)) return false;
        if (!SOUTH_ASIA_ZONES.includes(parseInt(zoneLabel.replace(/\D/g, ''), 10))) return false;
        if (targetDistrict && String(r.District) !== targetDistrict) return false;
        if (targetZone && !matchesZone(r['RI Zone'], targetZone)) return false;
        return true;
    });

    filtered.sort((a, b) => {
        let valA, valB;
        if (effectiveSortBy === 'members') {
            valA = Number(a['Current Member Count'] || 0);
            valB = Number(b['Current Member Count'] || 0);
            return isDesc ? valB - valA : valA - valB;
        }
        if (effectiveSortBy === 'name') {
            valA = String(a['Club Name'] || '').toLowerCase();
            valB = String(b['Club Name'] || '').toLowerCase();
            return isDesc ? valB.localeCompare(valA) : valA.localeCompare(valB);
        }
        if (effectiveSortBy === 'zone') {
            valA = parseInt(String(a['RI Zone'] || '').replace(/\D/g, ''), 10) || 0;
            valB = parseInt(String(b['RI Zone'] || '').replace(/\D/g, ''), 10) || 0;
            return isDesc ? valB - valA : valA - valB;
        }
        // Default: district
        valA = parseInt(String(a.District || '').replace(/\D/g, ''), 10) || 0;
        valB = parseInt(String(b.District || '').replace(/\D/g, ''), 10) || 0;
        if (valA !== valB) return isDesc ? valB - valA : valA - valB;
        return String(a['Club Name'] || '').localeCompare(String(b['Club Name'] || ''));
    });

    const total = filtered.length;
    const paginated = filtered.slice(safeOffset, safeOffset + safeLimit).map(r => ({
        id: String(r['Club ID'] || ''),
        name: r['Club Name'] || '',
        district: String(r.District || ''),
        zone: normalizeZoneName(r['RI Zone']),
        members: Number(r['Current Member Count'] || 0),
        status: r['Club Status'] || 'Active',
        totalRotaractSponsored: Number(r['Total Rotaract Sponsored'] ?? 0),
        totalInteractSponsored: Number(r['Total Interact Sponsored'] ?? 0)
    }));

    return {
        data: paginated,
        clubs: paginated,
        opportunityType: isNoInteract ? 'no_interact' : 'no_rotaract',
        pagination: {
            total,
            limit: safeLimit,
            offset: safeOffset,
            hasMore: safeOffset + safeLimit < total
        },
        total,
        limit: safeLimit,
        offset: safeOffset
    };
}

/**
 * Retrieves The Rotary Foundation (TRF) giving details and top contributors.
 * Defaults to sorting by total contributions USD descending.
 * @param {Object} options
 * @returns {{ contributions: Array<Object>, data: Array<Object>, total: number, limit: number, offset: number, pagination: Object }}
 */
export async function getTRFList({
    district = '',
    zone = '',
    base = '',
    country = '',
    sortBy = 'totalContributionsUSD',
    sortOrder = 'desc',
    limit = 25,
    offset = 0
} = {}) {
    const trfData = await getTRFContributions() || [];
    const clubMap = getClubMap();
    const { limit: safeLimit, offset: safeOffset } = sanitizePagination(limit, offset);

    const targetDistrict = district ? normalizeDistrictId(district) : '';
    const targetZone = zone ? normalizeZoneName(zone) : '';
    const targetCountry = country ? country.toLowerCase().trim() : '';
    const targetBase = base ? base.toLowerCase().trim() : '';

    let filtered = trfData.filter(c => {
        const cId = String(c['Club No.'] || c['Club No'] || '');
        const clubInfo = clubMap.get(cId) || null;
        const cDistrict = String(c.District || '');
        const cCountry = (clubInfo?.['Country/Geographic Area'] || clubInfo?.country || getSouthAsiaDistrictCountry(cDistrict)).toLowerCase();
        const cBase = (clubInfo?.['Rotaract Club Base'] || clubInfo?.['Club Base'] || clubInfo?.base || 'Community').toLowerCase();

        if (targetDistrict && cDistrict !== targetDistrict) return false;
        if (targetZone && !matchesZone(c['RI Zone'], targetZone)) return false;
        if (targetCountry && !cCountry.includes(targetCountry)) return false;
        if (targetBase && !cBase.includes(targetBase)) return false;
        return true;
    });

    const isDesc = (sortOrder || 'desc').toLowerCase() === 'desc';
    if (sortBy === 'totalContributionsUSD' || sortBy === 'total') {
        filtered.sort((a, b) => {
            const vA = Number(a['Total Contributions USD'] || 0);
            const vB = Number(b['Total Contributions USD'] || 0);
            return isDesc ? vB - vA : vA - vB;
        });
    } else if (sortBy === 'annualFundUSD' || sortBy === 'annual') {
        filtered.sort((a, b) => {
            const vA = Number(a['Annual Fund Contribution USD'] || 0);
            const vB = Number(b['Annual Fund Contribution USD'] || 0);
            return isDesc ? vB - vA : vA - vB;
        });
    } else if (sortBy === 'polioPlusUSD' || sortBy === 'polio') {
        filtered.sort((a, b) => {
            const vA = Number(a['PolioPlus Fund Contribution USD'] || 0);
            const vB = Number(b['PolioPlus Fund Contribution USD'] || 0);
            return isDesc ? vB - vA : vA - vB;
        });
    } else if (sortBy === 'name') {
        filtered.sort((a, b) => {
            const nA = (a['Club Name'] || '').toLowerCase();
            const nB = (b['Club Name'] || '').toLowerCase();
            return isDesc ? nB.localeCompare(nA) : nA.localeCompare(nB);
        });
    }

    const total = filtered.length;
    const paginated = filtered.slice(safeOffset, safeOffset + safeLimit).map(c => {
        const cId = String(c['Club No.'] || c['Club No'] || '');
        const clubInfo = clubMap.get(cId) || null;
        const cDistrict = String(c.District || '');
        return {
            id: cId,
            name: c['Club Name'] || '',
            district: cDistrict,
            zone: normalizeZoneName(c['RI Zone']),
            country: clubInfo?.['Country/Geographic Area'] || clubInfo?.country || getSouthAsiaDistrictCountry(cDistrict),
            base: clubInfo?.['Rotaract Club Base'] || clubInfo?.['Club Base'] || clubInfo?.base || 'Community',
            sponsorClubs: c['Sponsor Clubs'] || c.sponsorClubs || '',
            annualFundUSD: Number(c['Annual Fund Contribution USD'] || 0),
            polioPlusUSD: Number(c['PolioPlus Fund Contribution USD'] || 0),
            otherFundsUSD: Number(c['Other Funds Contribution USD'] || 0),
            totalContributionsUSD: Number(c['Total Contributions USD'] || 0)
        };
    });

    return {
        data: paginated,
        contributions: paginated,
        pagination: {
            total,
            limit: safeLimit,
            offset: safeOffset,
            hasMore: safeOffset + safeLimit < total
        },
        total,
        limit: safeLimit,
        offset: safeOffset
    };
}

/**
 * Retrieves newly chartered Rotaract clubs for the current period.
 * @param {Object} options
 * @returns {{ data: Array<Object>, total: number, limit: number, offset: number, pagination: Object }}
 */
export async function getNewClubsList({
    district = '',
    zone = '',
    base = '',
    country = '',
    sortBy = 'charterDate',
    sortOrder = 'desc',
    limit = 25,
    offset = 0
} = {}) {
    const rawNewClubs = await getNewClubs() || [];
    const { limit: safeLimit, offset: safeOffset } = sanitizePagination(limit, offset);

    const targetDistrict = district ? normalizeDistrictId(district) : '';
    const targetZone = zone ? normalizeZoneName(zone) : '';
    const targetBase = base ? base.toLowerCase().trim() : '';
    const targetCountry = country ? country.toLowerCase().trim() : '';

    let filtered = rawNewClubs.filter(c => {
        const dist = String(c.District || c.DISTRICT || '');
        if (targetDistrict && dist !== targetDistrict) return false;
        if (targetZone && !matchesZone(c['RI Zone'] || c.ZONE || c['Current Zone'], targetZone)) return false;
        if (targetBase) {
            const cBase = (c['Club Subtype'] || c.base || '').toLowerCase();
            if (!cBase.includes(targetBase)) return false;
        }
        if (targetCountry) {
            const cCountry = (c['Country/Geographic Area'] || c.country || getSouthAsiaDistrictCountry(dist)).toLowerCase();
            if (!cCountry.includes(targetCountry)) return false;
        }
        return true;
    });

    const isDesc = (sortOrder || 'desc').toLowerCase() === 'desc';
    if (sortBy === 'members') {
        filtered.sort((a, b) => {
            const mA = Number(a['Member Count'] || 0);
            const mB = Number(b['Member Count'] || 0);
            return isDesc ? mB - mA : mA - mB;
        });
    } else if (sortBy === 'name') {
        filtered.sort((a, b) => {
            const nA = (a['Club Name'] || '').toLowerCase();
            const nB = (b['Club Name'] || '').toLowerCase();
            return isDesc ? nB.localeCompare(nA) : nA.localeCompare(nB);
        });
    } else {
        filtered.sort((a, b) => {
            const dateA = new Date(a['Club Charter Date'] || 0).getTime();
            const dateB = new Date(b['Club Charter Date'] || 0).getTime();
            return isDesc ? dateB - dateA : dateA - dateB;
        });
    }

    const total = filtered.length;
    const paginated = filtered.slice(safeOffset, safeOffset + safeLimit).map(c => {
        const dist = String(c.District || c.DISTRICT || '');
        return {
            id: String(c['Club ID'] || ''),
            name: c['Club Name'] || '',
            district: dist,
            zone: normalizeZoneName(c['RI Zone'] || c.ZONE || c['Current Zone']),
            country: c['Country/Geographic Area'] || c.country || getSouthAsiaDistrictCountry(dist),
            base: c['Club Subtype'] || c.base || 'Community',
            charterDate: c['Club Charter Date'] || '',
            members: Number(c['Member Count'] || 0),
            sponsorClubs: c['Sponsor Clubs'] || c.sponsorClubs || ''
        };
    });

    return {
        data: paginated,
        clubs: paginated,
        pagination: {
            total,
            limit: safeLimit,
            offset: safeOffset,
            hasMore: safeOffset + safeLimit < total
        },
        total,
        limit: safeLimit,
        offset: safeOffset
    };
}

/**
 * Retrieves ranked leaderboards for clubs and districts across South Asia.
 * Directly supports top-N club rankings by members, TRF, arrears, and district standings.
 * @param {Object} options
 * @param {string} [options.category='all']
 * @param {string|number} [options.district]
 * @param {string|number} [options.zone]
 * @param {string} [options.base]
 * @param {number} [options.limit=10]
 * @returns {Object}
 */
export async function getLeaderboards({
    category = 'all',
    district = '',
    zone = '',
    base = '',
    country = '',
    scope = 'south_asia',
    limit = 10,
    offset = 0
} = {}) {
    const safeLimit = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));
    const safeOffset = Math.max(0, parseInt(offset, 10) || 0);
    const targetDistrict = district ? normalizeDistrictId(district) : '';
    const targetZone = zone ? String(zone).trim() : '';
    const targetBase = base ? base.toLowerCase().trim() : '';
    const targetCountry = country ? country.toLowerCase().trim() : '';
    const isWorldwide = String(scope || '').toLowerCase().trim() === 'worldwide';

    const allClubs = isWorldwide ? (await getWorldwideClubs() || []) : (await getAllClubs() || []);
    const arrearsData = await getArrears() || [];
    const trfData = await getTRFContributions() || [];
    const newClubsData = await getNewClubs() || [];
    const zoneSummaryData = await getZoneSummary() || [];

    // Filter clubs
    const filteredClubs = allClubs.filter(c => {
        if (targetDistrict && String(c.District || c.district) !== targetDistrict) return false;
        if (targetZone && !matchesZone(c['RI Zone'] || c.Zone || c.zone, targetZone)) return false;
        if (targetBase) {
            const cBase = (c['Rotaract Club Base'] || c['Club Base'] || c.base || '').toLowerCase();
            if (!cBase.includes(targetBase)) return false;
        }
        if (targetCountry && !matchesCountry(c['Country/Geographic Area'] || c.country, targetCountry)) return false;
        return true;
    });

    // 1. Largest clubs overall
    const largestClubs = [...filteredClubs]
        .sort((a, b) => Number(b['Total Reported Members'] ?? b.members ?? 0) - Number(a['Total Reported Members'] ?? a.members ?? 0))
        .slice(safeOffset, safeOffset + safeLimit)
        .map((c, idx) => ({
            rank: safeOffset + idx + 1,
            worldwideRank: c.worldwideRank || (isWorldwide ? safeOffset + idx + 1 : undefined),
            id: String(c['Club ID'] || c.id || c.clubId || ''),
            name: c['Club Name'] || c.name || c.clubName || '',
            district: String(c.District || c.district || ''),
            zone: normalizeZoneName(c['RI Zone'] || c.Zone || c.zone || (isWorldwide ? 'Worldwide' : '')),
            country: c['Country/Geographic Area'] || c.country || 'Unknown',
            base: c['Rotaract Club Base'] || c['Club Base'] || c.base || 'Unknown',
            members: Number(c['Total Reported Members'] ?? c.members ?? 0),
            previousMembers: Number(c.previousMembers ?? 0),
            memberGrowthAbs: Number(c.memberGrowthAbs ?? 0),
            memberGrowthPct: Number(c.memberGrowthPct ?? 0),
            sponsorClubs: c['Sponsor Clubs'] || c.sponsorClubs || ''
        }));

    // 1b. Fastest growing clubs by membership % (South Asia July baseline; skip worldwide / new clubs without July members)
    const clubsByMemberGrowthSource = isWorldwide
        ? []
        : filteredClubs.filter(c => Number(c.previousMembers ?? 0) > 0);
    const clubsByMemberGrowth = [...clubsByMemberGrowthSource]
        .sort((a, b) => {
            const pctDiff = Number(b.memberGrowthPct ?? 0) - Number(a.memberGrowthPct ?? 0);
            if (pctDiff !== 0) return pctDiff;
            return Number(b.memberGrowthAbs ?? 0) - Number(a.memberGrowthAbs ?? 0);
        })
        .slice(safeOffset, safeOffset + safeLimit)
        .map((c, idx) => ({
            rank: safeOffset + idx + 1,
            id: String(c['Club ID'] || c.id || c.clubId || ''),
            name: c['Club Name'] || c.name || c.clubName || '',
            district: String(c.District || c.district || ''),
            zone: normalizeZoneName(c['RI Zone'] || c.Zone || c.zone || ''),
            country: c['Country/Geographic Area'] || c.country || 'Unknown',
            base: c['Rotaract Club Base'] || c['Club Base'] || c.base || 'Unknown',
            members: Number(c['Total Reported Members'] ?? c.members ?? 0),
            previousMembers: Number(c.previousMembers ?? 0),
            memberGrowthAbs: Number(c.memberGrowthAbs ?? 0),
            memberGrowthPct: Number(c.memberGrowthPct ?? 0),
            sponsorClubs: c['Sponsor Clubs'] || c.sponsorClubs || ''
        }));

    // 2. Largest Community clubs
    const largestCommunityClubs = [...filteredClubs]
        .filter(c => (c['Rotaract Club Base'] || c['Club Base'] || c.base || '').toLowerCase().includes('community'))
        .sort((a, b) => Number(b['Total Reported Members'] ?? b.members ?? 0) - Number(a['Total Reported Members'] ?? a.members ?? 0))
        .slice(safeOffset, safeOffset + safeLimit)
        .map((c, idx) => ({
            rank: safeOffset + idx + 1,
            worldwideRank: c.worldwideRank || undefined,
            baseRank: c.baseRank || (safeOffset + idx + 1),
            id: String(c['Club ID'] || c.id || c.clubId || ''),
            name: c['Club Name'] || c.name || c.clubName || '',
            district: String(c.District || c.district || ''),
            zone: normalizeZoneName(c['RI Zone'] || c.Zone || c.zone || (isWorldwide ? 'Worldwide' : '')),
            country: c['Country/Geographic Area'] || c.country || 'Unknown',
            base: 'Community',
            members: Number(c['Total Reported Members'] ?? c.members ?? 0),
            sponsorClubs: c['Sponsor Clubs'] || c.sponsorClubs || ''
        }));

    // 3. Largest University clubs
    const largestUniversityClubs = [...filteredClubs]
        .filter(c => (c['Rotaract Club Base'] || c['Club Base'] || c.base || '').toLowerCase().includes('university'))
        .sort((a, b) => Number(b['Total Reported Members'] ?? b.members ?? 0) - Number(a['Total Reported Members'] ?? a.members ?? 0))
        .slice(safeOffset, safeOffset + safeLimit)
        .map((c, idx) => ({
            rank: safeOffset + idx + 1,
            worldwideRank: c.worldwideRank || undefined,
            baseRank: c.baseRank || (safeOffset + idx + 1),
            id: String(c['Club ID'] || c.id || c.clubId || ''),
            name: c['Club Name'] || c.name || c.clubName || '',
            district: String(c.District || c.district || ''),
            zone: normalizeZoneName(c['RI Zone'] || c.Zone || c.zone || (isWorldwide ? 'Worldwide' : '')),
            country: c['Country/Geographic Area'] || c.country || 'Unknown',
            base: 'University',
            members: Number(c['Total Reported Members'] ?? c.members ?? 0),
            sponsorClubs: c['Sponsor Clubs'] || c.sponsorClubs || ''
        }));

    // 4. Top TRF Contributing Clubs
    const filteredTRF = trfData.filter(c => {
        if (targetDistrict && String(c.District) !== targetDistrict) return false;
        if (targetZone && !matchesZone(c['RI Zone'] || c.Zone || c.zone, targetZone)) return false;
        if (targetCountry && !matchesCountry(c['Country/Geographic Area'] || c.country, targetCountry)) return false;
        return Number(c['Total Contributions USD'] || 0) > 0;
    });
    const topTRFClubs = [...filteredTRF]
        .sort((a, b) => Number(b['Total Contributions USD'] || 0) - Number(a['Total Contributions USD'] || 0))
        .slice(safeOffset, safeOffset + safeLimit)
        .map((c, idx) => ({
            rank: safeOffset + idx + 1,
            id: String(c['Club No.'] || c['Club No'] || c.id || ''),
            name: c['Club Name'] || c.name || '',
            district: String(c.District || ''),
            zone: normalizeZoneName(c['RI Zone']),
            totalContributionsUSD: Number(c['Total Contributions USD'] || 0),
            annualFundUSD: Number(c['Annual Fund Contribution USD'] || 0),
            polioPlusUSD: Number(c['PolioPlus Fund Contribution USD'] || 0),
            sponsorClubs: c['Sponsor Clubs'] || c.sponsorClubs || ''
        }));

    // 5. Clubs with Highest Arrears
    const filteredArrears = arrearsData.filter(c => {
        if (targetDistrict && String(c.District) !== targetDistrict) return false;
        if (targetZone && !matchesZone(c['RI Zone'] || c['Current Zone'] || c.Zone || c.zone, targetZone)) return false;
        if (targetCountry && !matchesCountry(c['Country/Geographic Area'] || c.country || c.Country, targetCountry)) return false;
        if (targetBase) {
            const cBase = (c['Club Base'] || '').toLowerCase();
            if (!cBase.includes(targetBase)) return false;
        }
        return true;
    }).map(c => ({
        ...c,
        _inr: Number(c['Outstanding INR'] ?? c.outstanding ?? c.outstandingINR ?? c[' USD Outstanding '] ?? 0)
    })).filter(c => c._inr > 0);

    const highestArrearsClubs = [...filteredArrears]
        .sort((a, b) => b._inr - a._inr)
        .slice(safeOffset, safeOffset + safeLimit)
        .map((c, idx) => ({
            rank: safeOffset + idx + 1,
            id: String(c['NF Cust Number'] || c['Club ID'] || c.id || ''),
            name: c['Club Name'] || c.name || '',
            district: String(c.District || ''),
            zone: normalizeZoneName(c['RI Zone'] || c['Current Zone'] || c.Zone),
            base: c['Club Base'] || 'Unknown',
            outstandingINR: c._inr,
            outstandingUSD: Number(c[' USD Outstanding '] ?? c.outstandingUSD ?? 0),
            billableMembers: Number(c['Billable Member Count'] || 0),
            isAtRisk: Boolean(c.isAtRisk || Number(c[' USD Outstanding '] || 0) >= 75)
        }));

    // 5b. Clubs at termination risk (dues >= $75 USD)
    const atRiskClubs = [...filteredArrears]
        .filter(c => c.isAtRisk || Number(c[' USD Outstanding '] || 0) >= 75)
        .sort((a, b) => b._inr - a._inr)
        .slice(safeOffset, safeOffset + safeLimit)
        .map((c, idx) => ({
            rank: safeOffset + idx + 1,
            id: String(c['NF Cust Number'] || c['Club ID'] || c.id || ''),
            name: c['Club Name'] || c.name || '',
            district: String(c.District || ''),
            zone: normalizeZoneName(c['RI Zone'] || c['Current Zone'] || c.Zone),
            base: c['Club Base'] || 'Unknown',
            outstandingINR: c._inr,
            outstandingUSD: Number(c[' USD Outstanding '] ?? c.outstandingUSD ?? 0),
            billableMembers: Number(c['Billable Member Count'] || 0)
        }));

    // 6. District Rankings (South Asia zone_summary source; apply district/country/zone filters)
    let filteredDistricts = zoneSummaryData;
    if (targetZone) {
        filteredDistricts = filteredDistricts.filter(d => matchesZone(d['RI Zone'], targetZone));
    }
    if (targetDistrict) {
        filteredDistricts = filteredDistricts.filter(d => String(d['RI District']) === targetDistrict);
    }
    if (targetCountry) {
        filteredDistricts = filteredDistricts.filter(d =>
            getSouthAsiaDistrictCountry(d['RI District']).toLowerCase() === targetCountry
        );
    }

    const topDistrictsByClubs = [...filteredDistricts]
        .sort((a, b) => Number(b['Total Clubs'] || 0) - Number(a['Total Clubs'] || 0))
        .slice(safeOffset, safeOffset + safeLimit)
        .map((d, idx) => ({
            rank: safeOffset + idx + 1,
            district: d['RI District'].toString(),
            zone: normalizeZoneName(d['RI Zone']),
            region: 'South Asia',
            isSouthAsia: true,
            country: getSouthAsiaDistrictCountry(d['RI District']),
            totalClubs: Number(d['Total Clubs'] || 0),
            members: Number(d['Total Reported Members'] ?? d['Members'] ?? 0)
        }));

    const topDistrictsByMembers = [...filteredDistricts]
        .sort((a, b) => Number(b['Total Reported Members'] ?? b['Members'] ?? 0) - Number(a['Total Reported Members'] ?? a['Members'] ?? 0))
        .slice(safeOffset, safeOffset + safeLimit)
        .map((d, idx) => ({
            rank: safeOffset + idx + 1,
            district: d['RI District'].toString(),
            zone: normalizeZoneName(d['RI Zone']),
            region: 'South Asia',
            isSouthAsia: true,
            country: getSouthAsiaDistrictCountry(d['RI District']),
            members: Number(d['Total Reported Members'] ?? d['Members'] ?? 0),
            totalClubs: Number(d['Total Clubs'] || 0)
        }));

    const topDistrictsByTRF = [...filteredDistricts]
        .filter(d => Number(d['Total Contributions USD'] || 0) > 0)
        .sort((a, b) => Number(b['Total Contributions USD'] || 0) - Number(a['Total Contributions USD'] || 0))
        .slice(safeOffset, safeOffset + safeLimit)
        .map((d, idx) => ({
            rank: safeOffset + idx + 1,
            district: d['RI District'].toString(),
            zone: normalizeZoneName(d['RI Zone']),
            region: 'South Asia',
            isSouthAsia: true,
            country: getSouthAsiaDistrictCountry(d['RI District']),
            totalContributionsUSD: Number(d['Total Contributions USD'] || 0)
        }));

    const topDistrictsByArrears = [...filteredDistricts]
        .filter(d => Number(d.TotalINR ?? d['Total Outstanding (INR)'] ?? 0) > 0)
        .sort((a, b) => Number(b.TotalINR ?? b['Total Outstanding (INR)'] ?? 0) - Number(a.TotalINR ?? a['Total Outstanding (INR)'] ?? 0))
        .slice(safeOffset, safeOffset + safeLimit)
        .map((d, idx) => ({
            rank: safeOffset + idx + 1,
            district: d['RI District'].toString(),
            zone: normalizeZoneName(d['RI Zone']),
            region: 'South Asia',
            isSouthAsia: true,
            country: getSouthAsiaDistrictCountry(d['RI District']),
            outstandingINR: Number(d.TotalINR ?? d['Total Outstanding (INR)'] ?? 0),
            arrearsClubs: Number(d.TotalClubsArrears ?? d.arrearsClubs ?? 0)
        }));

    const topDistrictsByNoOfficers = [...filteredDistricts]
        .filter(d => Number(d['No Officer Total'] || 0) > 0)
        .sort((a, b) => Number(b['No Officer Total'] || 0) - Number(a['No Officer Total'] || 0))
        .slice(safeOffset, safeOffset + safeLimit)
        .map((d, idx) => ({
            rank: safeOffset + idx + 1,
            district: d['RI District'].toString(),
            zone: normalizeZoneName(d['RI Zone']),
            region: 'South Asia',
            isSouthAsia: true,
            country: getSouthAsiaDistrictCountry(d['RI District']),
            noOfficersClubs: Number(d['No Officer Total'] || 0),
            totalClubs: Number(d['Total Clubs'] || 0)
        }));

    const topDistrictsByGrowth = [...filteredDistricts]
        .sort((a, b) => Number(b['Interact Growth Abs'] ?? 0) - Number(a['Interact Growth Abs'] ?? 0))
        .slice(safeOffset, safeOffset + safeLimit)
        .map((d, idx) => ({
            rank: safeOffset + idx + 1,
            district: d['RI District'].toString(),
            zone: normalizeZoneName(d['RI Zone']),
            region: 'South Asia',
            isSouthAsia: true,
            country: getSouthAsiaDistrictCountry(d['RI District']),
            interactGrowthAbs: Number(d['Interact Growth Abs'] ?? 0),
            interactGrowthPct: Number(d['Interact Growth (%)'] ?? 0),
            totalInteractClubs: Number(d['TotalInteractClubs'] ?? 0)
        }));

    // 6g. District Membership Growth Rankings (Rotaract)
    const worldwideRaw = await getWorldwideSummary() || {};
    const globalDistricts = worldwideRaw.districtData || [];

    // Precompute global rank map across all 599 districts
    const sortedGlobalDistricts = [...globalDistricts].sort((a, b) => Number(b['Members Growth (%)'] || 0) - Number(a['Members Growth (%)'] || 0));
    const globalRankMap = new Map();
    sortedGlobalDistricts.forEach((d, idx) => {
        globalRankMap.set(String(d.District), idx + 1);
    });

    const topDistrictsByMemberGrowth = globalDistricts.filter(d => {
        const zoneNum = Number(d.Zone);
        if (!isWorldwide && !SOUTH_ASIA_ZONES.includes(zoneNum)) return false;
        if (targetZone && !matchesZone(d.Zone, targetZone)) return false;
        if (targetDistrict && String(d.District) !== targetDistrict) return false;
        if (targetCountry) {
            const c = SOUTH_ASIA_ZONES.includes(zoneNum) ? getSouthAsiaDistrictCountry(d.District).toLowerCase() : '';
            if (!c.includes(targetCountry)) return false;
        }
        return true;
    }).sort((a, b) => Number(b['Members Growth (%)'] || 0) - Number(a['Members Growth (%)'] || 0))
    .slice(safeOffset, safeOffset + safeLimit)
    .map((d, idx) => {
        const zoneNum = Number(d.Zone);
        const isSA = SOUTH_ASIA_ZONES.includes(zoneNum);
        return {
            rank: safeOffset + idx + 1,
            worldwideRank: globalRankMap.get(String(d.District)) || (safeOffset + idx + 1),
            southAsiaRank: isSA ? (isWorldwide ? undefined : safeOffset + idx + 1) : null,
            district: String(d.District),
            zone: `Zone ${d.Zone}`,
            region: getZoneRegionName(zoneNum),
            isSouthAsia: isSA,
            country: isSA ? getSouthAsiaDistrictCountry(d.District) : undefined,
            members: Number(d['Total Reported Members'] || 0),
            activeClubs: Number(d['Total Active Rotaract Clubs'] || 0),
            membersGrowthAbs: Number(d['Members Growth Abs'] || 0),
            membersGrowthPct: Number(d['Members Growth (%)'] || 0),
            clubsGrowthPct: Number(d['Clubs Growth (%)'] || 0)
        };
    });

    // 7. Newly chartered clubs
    const filteredNewClubs = newClubsData.filter(c => {
        if (targetDistrict && String(c.District || c.DISTRICT) !== targetDistrict) return false;
        if (targetZone && !matchesZone(c['RI Zone'] || c.ZONE || c['Current Zone'], targetZone)) return false;
        if (targetBase) {
            const cBase = (c['Club Subtype'] || c.base || '').toLowerCase();
            if (!cBase.includes(targetBase)) return false;
        }
        return true;
    });
    const newClubs = [...filteredNewClubs]
        .sort((a, b) => new Date(b['Club Charter Date'] || 0).getTime() - new Date(a['Club Charter Date'] || 0).getTime())
        .slice(safeOffset, safeOffset + safeLimit)
        .map((c, idx) => ({
            rank: safeOffset + idx + 1,
            id: String(c['Club ID'] || ''),
            name: c['Club Name'] || '',
            district: String(c.District || c.DISTRICT || ''),
            zone: normalizeZoneName(c['RI Zone'] || c.ZONE || c['Current Zone']),
            base: c['Club Subtype'] || c.base || 'Community',
            charterDate: c['Club Charter Date'] || '',
            members: Number(c['Member Count'] || 0),
            sponsorClubs: c['Sponsor Clubs'] || ''
        }));

    const cleanCategory = (category || 'all').toLowerCase().trim();

    if (['largest_clubs', 'members', 'largest', 'top_clubs', 'clubs', 'size', 'membership', 'largestclubs', 'top'].includes(cleanCategory)) {
        return { category: 'largest_clubs', count: largestClubs.length, offset: safeOffset, limit: safeLimit, data: largestClubs };
    }
    if (['clubs_by_member_growth', 'club_member_growth', 'club_growth', 'fastest_growing_clubs', 'clubs_growth'].includes(cleanCategory)) {
        return { category: 'clubs_by_member_growth', count: clubsByMemberGrowth.length, offset: safeOffset, limit: safeLimit, data: clubsByMemberGrowth };
    }
    if (['community_clubs', 'community'].includes(cleanCategory)) {
        return { category: 'community_clubs', count: largestCommunityClubs.length, offset: safeOffset, limit: safeLimit, data: largestCommunityClubs };
    }
    if (['university_clubs', 'university'].includes(cleanCategory)) {
        return { category: 'university_clubs', count: largestUniversityClubs.length, offset: safeOffset, limit: safeLimit, data: largestUniversityClubs };
    }
    if (['trf_giving', 'trf', 'donations', 'contributions', 'foundation', 'top_trf'].includes(cleanCategory)) {
        return { category: 'trf_giving', count: topTRFClubs.length, offset: safeOffset, limit: safeLimit, data: topTRFClubs };
    }
    if (['highest_arrears', 'arrears', 'dues', 'outstanding', 'most_arrears'].includes(cleanCategory)) {
        return { category: 'highest_arrears', count: highestArrearsClubs.length, offset: safeOffset, limit: safeLimit, data: highestArrearsClubs };
    }
    if (['at_risk_clubs', 'at_risk', 'risk', 'termination_risk'].includes(cleanCategory)) {
        return { category: 'at_risk_clubs', count: atRiskClubs.length, offset: safeOffset, limit: safeLimit, data: atRiskClubs };
    }
    if (['districts_by_clubs', 'districts_clubs', 'districts'].includes(cleanCategory)) {
        return { category: 'districts_by_clubs', count: topDistrictsByClubs.length, offset: safeOffset, limit: safeLimit, data: topDistrictsByClubs };
    }
    if (['districts_by_members', 'districts_members'].includes(cleanCategory)) {
        return { category: 'districts_by_members', count: topDistrictsByMembers.length, offset: safeOffset, limit: safeLimit, data: topDistrictsByMembers };
    }
    if (['districts_by_trf', 'districts_trf'].includes(cleanCategory)) {
        return { category: 'districts_by_trf', count: topDistrictsByTRF.length, offset: safeOffset, limit: safeLimit, data: topDistrictsByTRF };
    }
    if (['districts_by_arrears', 'districts_arrears'].includes(cleanCategory)) {
        return { category: 'districts_by_arrears', count: topDistrictsByArrears.length, offset: safeOffset, limit: safeLimit, data: topDistrictsByArrears };
    }
    if (['districts_by_no_officers', 'districts_officers'].includes(cleanCategory)) {
        return { category: 'districts_by_no_officers', count: topDistrictsByNoOfficers.length, offset: safeOffset, limit: safeLimit, data: topDistrictsByNoOfficers };
    }
    if (['districts_by_member_growth', 'member_growth', 'fastest_growing', 'growth_districts', 'membergrowth'].includes(cleanCategory)) {
        return { category: 'districts_by_member_growth', count: topDistrictsByMemberGrowth.length, offset: safeOffset, limit: safeLimit, data: topDistrictsByMemberGrowth };
    }
    if (['districts_by_growth', 'districts_growth', 'growth', 'interact_growth', 'districts_by_interact_growth'].includes(cleanCategory)) {
        return { category: 'districts_by_growth', count: topDistrictsByGrowth.length, offset: safeOffset, limit: safeLimit, data: topDistrictsByGrowth };
    }
    if (['new_clubs', 'new', 'chartered'].includes(cleanCategory)) {
        return { category: 'new_clubs', count: newClubs.length, offset: safeOffset, limit: safeLimit, data: newClubs };
    }

    return {
        scope: {
            district: targetDistrict || 'All South Asia',
            zone: targetZone || 'All Zones',
            base: targetBase || 'All Bases',
            country: targetCountry || 'All Countries',
            geographicScope: isWorldwide ? 'Worldwide' : 'South Asia (Zones 4, 5, 6, 7)'
        },
        largestClubs,
        clubsByMemberGrowth,
        largestCommunityClubs,
        largestUniversityClubs,
        topTRFClubs,
        highestArrearsClubs,
        atRiskClubs,
        topDistrictsByClubs,
        topDistrictsByMembers,
        topDistrictsByTRF,
        topDistrictsByArrears,
        topDistrictsByNoOfficers,
        topDistrictsByGrowth,
        topDistrictsByMemberGrowth,
        newClubs
    };
}

/** Canonical worldwide stats type values (MCP schema + REST). */
export const WORLDWIDE_STATS_TYPES = ['all', 'summary', 'country', 'district', 'interact', 'new_clubs', 'clubs'];

/** Agent-friendly aliases mapped to canonical types. */
export const WORLDWIDE_TYPE_ALIASES = {
    top_districts: 'district',
    districts: 'district',
    district_rankings: 'district',
};

/**
 * Normalize and validate a worldwide stats type.
 * @param {string} [type]
 * @returns {{ ok: true, type: string } | { ok: false, type: string, error: string, validTypes: string[] }}
 */
export function resolveWorldwideType(type) {
    const raw = String(type ?? 'all').trim().toLowerCase();
    const aliased = WORLDWIDE_TYPE_ALIASES[raw] || raw || 'all';
    if (!WORLDWIDE_STATS_TYPES.includes(aliased)) {
        return {
            ok: false,
            type: aliased,
            validTypes: [...WORLDWIDE_STATS_TYPES],
            error: `Invalid type "${type}". Valid types: ${WORLDWIDE_STATS_TYPES.join(', ')}.`,
        };
    }
    return { ok: true, type: aliased };
}

/**
 * Retrieves global Rotaract & Interact worldwide statistics and rankings.
 * Supports filtering by type (summary, country, district, interact, new_clubs) to deliver focused payloads.
 * Sorts all entities prior to pagination to ensure rankings are globally accurate.
 * @param {Object} [options]
 * @param {string} [options.type='all'] - 'all' | 'summary' | 'country' | 'district' | 'interact' | 'new_clubs' | 'clubs'
 * @param {string} [options.country] - Filter country name
 * @param {string|number} [options.zone] - Filter zone (e.g. 6 or 'Zone 6')
 * @param {string} [options.sortBy] - Sort field ('member_growth_pct', 'member_growth_abs', 'members', 'clubs', 'club_growth_pct')
 * @param {string} [options.sortOrder='desc'] - 'desc' | 'asc'
 * @param {number} [options.minMembers] - Filter minimum reported members
 * @param {number} [options.limit] - Limit number of items
 * @returns {Object|null}
 */
export async function getWorldwideStats({
    type = 'all',
    country = '',
    district = '',
    zone = '',
    region = '',
    base = '',
    sortBy = '',
    sortOrder = 'desc',
    minMembers,
    limit,
    offset = 0
} = {}) {
    const resolvedType = resolveWorldwideType(type);
    if (!resolvedType.ok) {
        return {
            error: resolvedType.error,
            validTypes: resolvedType.validTypes,
        };
    }
    type = resolvedType.type;

    const raw = await getWorldwideSummary();
    if (!raw) return null;

    const limitRequested = limit === undefined || limit === null || limit === ''
        ? null
        : parseInt(limit, 10);
    const limitCapped = Number.isFinite(limitRequested) && limitRequested > 500;
    const safeLimit = limitRequested
        ? Math.max(1, Math.min(500, limitRequested || 25))
        : null;
    const safeOffset = Math.max(0, parseInt(offset, 10) || 0);
    const targetCountry = country ? country.toLowerCase().trim() : '';
    const targetDistrict = district ? normalizeDistrictId(district) : '';
    const targetZone = zone ? String(zone).trim() : '';
    const targetRegion = region ? String(region).trim() : '';
    const targetBase = base ? base.toLowerCase().trim() : '';
    const isAsc = String(sortOrder).toLowerCase() === 'asc';
    const paginationMeta = {
        limitRequested: Number.isFinite(limitRequested) ? limitRequested : undefined,
        limitCapped: Boolean(limitCapped)
    };
    const countriesMatch = (value, target) => {
        if (!target) return true;
        const v = String(value || '').toLowerCase().trim();
        const t = target.toLowerCase().trim();
        return v === t || v.startsWith(`${t} `) || v.endsWith(` ${t}`) || v.includes(` ${t} `);
    };

    if (type === 'clubs') {
        const allWorldwideClubs = await getWorldwideClubs() || [];

        let filtered = allWorldwideClubs.filter(c => {
            if (targetBase) {
                const cBase = (c.base || '').toLowerCase();
                if (targetBase === 'community' && !cBase.includes('community')) return false;
                if (targetBase === 'university' && !cBase.includes('university')) return false;
            }
            if (targetCountry && !countriesMatch(c.country, targetCountry)) return false;
            if (targetDistrict && String(c.district) !== targetDistrict) return false;
            if (targetZone || targetRegion) {
                if (!matchesZone(c.zone, targetZone || targetRegion)) return false;
            }
            if (minMembers !== undefined && minMembers !== null && !isNaN(Number(minMembers))) {
                if (Number(c.members || 0) < Number(minMembers)) return false;
            }
            return true;
        });

        const effectiveSort = (sortBy || 'members').toLowerCase();
        filtered.sort((a, b) => {
            let valA = 0;
            let valB = 0;
            switch (effectiveSort) {
                case 'name':
                case 'club_name':
                    return isAsc
                        ? (a.clubName || '').localeCompare(b.clubName || '')
                        : (b.clubName || '').localeCompare(a.clubName || '');
                case 'district':
                    return isAsc
                        ? String(a.district).localeCompare(String(b.district), undefined, { numeric: true })
                        : String(b.district).localeCompare(String(a.district), undefined, { numeric: true });
                case 'members':
                default:
                    valA = Number(a.members || 0);
                    valB = Number(b.members || 0);
                    break;
            }
            return isAsc ? valA - valB : valB - valA;
        });

        const totalMatched = filtered.length;
        const paged = (safeLimit || safeOffset > 0)
            ? filtered.slice(safeOffset, safeLimit ? safeOffset + safeLimit : undefined)
            : filtered;

        const formatted = paged.map((c, idx) => ({
            rank: safeOffset + idx + 1,
            worldwideRank: c.worldwideRank || (safeOffset + idx + 1),
            baseRank: c.baseRank || null,
            clubId: c.clubId,
            clubName: c.clubName,
            district: c.district,
            country: c.country,
            base: c.base,
            status: c.status,
            members: c.members,
            reportedTerm: c.reportedTerm,
            sponsorClubs: c.sponsorClubs
        }));

        return {
            total: totalMatched,
            returned: formatted.length,
            count: formatted.length,
            offset: safeOffset,
            limit: safeLimit || totalMatched,
            ...paginationMeta,
            filter: {
                base: targetBase || 'all',
                country: targetCountry || 'all',
                district: targetDistrict || 'all',
                zone: targetZone || 'all',
                region: targetRegion || 'all'
            },
            sortBy: effectiveSort,
            sortOrder: isAsc ? 'asc' : 'desc',
            clubs: formatted
        };
    }

    if (type === 'summary') {
        return {
            totalClubs: raw.totalClubs,
            totalClubsDelta: raw.totalClubsDelta,
            totalMembers: raw.totalMembers,
            totalMembersDelta: raw.totalMembersDelta,
            totalNewClubs: raw.totalNewClubs,
            avgMembersPerClub: raw.avgMembersPerClub,
            avgMembersDelta: raw.avgMembersDelta,
            totalInteractClubs: raw.totalInteractClubs,
            totalActiveInteractClubs: raw.totalActiveInteractClubs,
            totalSuspendedInteractClubs: raw.totalSuspendedInteractClubs,
            totalInteractDelta: raw.totalInteractDelta,
            dataAsOf: getDataAsOfDate(),
            lastUpdated: getDataAsOfDate()
        };
    }

    if (type === 'country') {
        const getCountryName = (c) => (c?.Country || c?.country || c?.['Country/Geographic Area'] || c?.[' '] || '').toString().trim();
        let countries = [...(raw.countryData || [])];
        if (targetCountry) {
            countries = countries.filter(c => countriesMatch(getCountryName(c), targetCountry));
        }

        const effectiveSort = (sortBy || 'members').toLowerCase();
        countries.sort((a, b) => {
            let valA = 0;
            let valB = 0;
            switch (effectiveSort) {
                case 'member_growth_pct':
                case 'growth_pct':
                case 'member_growth':
                    valA = Number(a['Members Growth (%)'] || 0);
                    valB = Number(b['Members Growth (%)'] || 0);
                    break;
                case 'member_growth_abs':
                    valA = Number(a['Members Growth Abs'] || 0);
                    valB = Number(b['Members Growth Abs'] || 0);
                    break;
                case 'clubs':
                case 'active_clubs':
                    valA = Number(a['Total Active Rotaract Clubs'] || 0);
                    valB = Number(b['Total Active Rotaract Clubs'] || 0);
                    break;
                case 'club_growth_pct':
                    valA = Number(a['Clubs Growth (%)'] || 0);
                    valB = Number(b['Clubs Growth (%)'] || 0);
                    break;
                case 'club_growth_abs':
                    valA = Number(a['Clubs Growth Abs'] || 0);
                    valB = Number(b['Clubs Growth Abs'] || 0);
                    break;
                case 'country':
                case 'name':
                    return isAsc
                        ? getCountryName(a).localeCompare(getCountryName(b))
                        : getCountryName(b).localeCompare(getCountryName(a));
                case 'members':
                default:
                    valA = Number(a['Total Reported Members'] || 0);
                    valB = Number(b['Total Reported Members'] || 0);
                    break;
            }
            return isAsc ? valA - valB : valB - valA;
        });

        const totalMatched = countries.length;
        const paged = (safeLimit || safeOffset > 0)
            ? countries.slice(safeOffset, safeLimit ? safeOffset + safeLimit : undefined)
            : countries;

        const formatted = paged.map((c, idx) => ({
            rank: safeOffset + idx + 1,
            country: getCountryName(c) || 'Unknown',
            activeClubs: Number(c['Total Active Rotaract Clubs'] || 0),
            suspendedClubs: Number(c['Total Suspended Rotaract Clubs'] || 0),
            totalMembers: Number(c['Total Reported Members'] || 0),
            clubsGrowthAbs: Number(c['Clubs Growth Abs'] || 0),
            membersGrowthAbs: Number(c['Members Growth Abs'] || 0),
            clubsGrowthPct: Number(c['Clubs Growth (%)'] || 0),
            membersGrowthPct: Number(c['Members Growth (%)'] || 0)
        }));

        return {
            total: totalMatched,
            returned: formatted.length,
            count: formatted.length,
            offset: safeOffset,
            limit: safeLimit || totalMatched,
            sortBy: effectiveSort,
            sortOrder: isAsc ? 'asc' : 'desc',
            countries: formatted
        };
    }

    if (type === 'district') {
        const rawDistricts = raw.districtData || [];
        const effectiveSort = (sortBy || 'member_growth_pct').toLowerCase();

        // 1. Sort all 599 global districts to calculate immutable worldwide ranks
        const allDistrictsSorted = [...rawDistricts].sort((a, b) => {
            let valA = 0;
            let valB = 0;
            switch (effectiveSort) {
                case 'member_growth_pct':
                case 'growth_pct':
                case 'member_growth':
                case 'growth':
                    valA = Number(a['Members Growth (%)'] || 0);
                    valB = Number(b['Members Growth (%)'] || 0);
                    break;
                case 'member_growth_abs':
                    valA = Number(a['Members Growth Abs'] || 0);
                    valB = Number(b['Members Growth Abs'] || 0);
                    break;
                case 'members':
                    valA = Number(a['Total Reported Members'] || 0);
                    valB = Number(b['Total Reported Members'] || 0);
                    break;
                case 'clubs':
                case 'active_clubs':
                    valA = Number(a['Total Active Rotaract Clubs'] || 0);
                    valB = Number(b['Total Active Rotaract Clubs'] || 0);
                    break;
                case 'club_growth_pct':
                    valA = Number(a['Clubs Growth (%)'] || 0);
                    valB = Number(b['Clubs Growth (%)'] || 0);
                    break;
                case 'club_growth_abs':
                    valA = Number(a['Clubs Growth Abs'] || 0);
                    valB = Number(b['Clubs Growth Abs'] || 0);
                    break;
                case 'district':
                    return isAsc
                        ? String(a.District).localeCompare(String(b.District), undefined, { numeric: true })
                        : String(b.District).localeCompare(String(a.District), undefined, { numeric: true });
                default:
                    valA = Number(a['Members Growth (%)'] || 0);
                    valB = Number(b['Members Growth (%)'] || 0);
                    break;
            }
            return isAsc ? valA - valB : valB - valA;
        });

        const worldwideRankMap = new Map();
        allDistrictsSorted.forEach((d, idx) => {
            worldwideRankMap.set(String(d.District), idx + 1);
        });

        const southAsiaRankMap = new Map();
        const southAsiaOnly = allDistrictsSorted.filter(d => SOUTH_ASIA_ZONES.includes(Number(d.Zone)));
        southAsiaOnly.forEach((d, idx) => {
            southAsiaRankMap.set(String(d.District), idx + 1);
        });

        // 2. Filter districts based on zone, region, country, and minMembers
        let districts = [...allDistrictsSorted];

        const allowedZones = parseZoneFilter(targetZone, targetRegion);
        if (allowedZones && allowedZones.length > 0) {
            districts = districts.filter(d => allowedZones.includes(Number(d.Zone)));
        }

        if (targetCountry) {
            districts = districts.filter(d => {
                const z = Number(d.Zone);
                if (SOUTH_ASIA_ZONES.includes(z)) {
                    return countriesMatch(getSouthAsiaDistrictCountry(d.District), targetCountry);
                }
                return false;
            });
        }

        if (targetDistrict) {
            districts = districts.filter(d => String(d.District) === targetDistrict);
        }

        if (minMembers !== undefined && minMembers !== null && !isNaN(Number(minMembers))) {
            const min = Number(minMembers);
            districts = districts.filter(d => Number(d['Total Reported Members'] || 0) >= min);
        }

        if (targetDistrict && districts.length === 0) {
            return {
                total: 0,
                returned: 0,
                count: 0,
                offset: safeOffset,
                limit: safeLimit || 0,
                ...paginationMeta,
                error: `District ${targetDistrict} not found in worldwide rankings`,
                scope: {
                    region: targetRegion || 'Worldwide',
                    country: targetCountry || 'All Countries',
                    zone: targetZone || 'All Zones',
                    district: targetDistrict
                },
                sortBy: effectiveSort,
                sortOrder: isAsc ? 'asc' : 'desc',
                districts: []
            };
        }

        const totalMatched = districts.length;
        const paged = (safeLimit || safeOffset > 0)
            ? districts.slice(safeOffset, safeLimit ? safeOffset + safeLimit : undefined)
            : districts;

        const formatted = paged.map((d, idx) => {
            const z = Number(d.Zone);
            const isSA = SOUTH_ASIA_ZONES.includes(z);
            return {
                rank: safeOffset + idx + 1,
                worldwideRank: worldwideRankMap.get(String(d.District)) || (safeOffset + idx + 1),
                southAsiaRank: isSA ? (southAsiaRankMap.get(String(d.District)) || null) : null,
                district: String(d.District),
                zone: z,
                region: getZoneRegionName(z),
                isSouthAsia: isSA,
                country: isSA ? getSouthAsiaDistrictCountry(d.District) : undefined,
                activeClubs: Number(d['Total Active Rotaract Clubs'] || 0),
                suspendedClubs: Number(d['Total Suspended Rotaract Clubs'] || 0),
                totalMembers: Number(d['Total Reported Members'] || 0),
                clubsGrowthAbs: Number(d['Clubs Growth Abs'] || 0),
                membersGrowthAbs: Number(d['Members Growth Abs'] || 0),
                clubsGrowthPct: Number(d['Clubs Growth (%)'] || 0),
                membersGrowthPct: Number(d['Members Growth (%)'] || 0)
            };
        });

        return {
            total: totalMatched,
            returned: formatted.length,
            count: formatted.length,
            offset: safeOffset,
            limit: safeLimit || totalMatched,
            ...paginationMeta,
            scope: {
                region: targetRegion || (allowedZones && allowedZones.length > 0 ? `Zones ${allowedZones.join(', ')}` : 'Worldwide'),
                country: targetCountry || 'All Countries',
                zone: targetZone || 'All Zones',
                district: targetDistrict || 'All Districts'
            },
            sortBy: effectiveSort,
            sortOrder: isAsc ? 'asc' : 'desc',
            districts: formatted
        };
    }

    if (type === 'interact') {
        let interactDistricts = [...(raw.interactDistrictData || [])];
        const allowedZones = parseZoneFilter(targetZone, targetRegion);
        const zoneNumOf = (value) => parseInt(String(value || '').replace(/\D/g, ''), 10);
        if (allowedZones && allowedZones.length > 0) {
            interactDistricts = interactDistricts.filter(d => allowedZones.includes(zoneNumOf(d.Zone ?? d.zone)));
        }
        if (targetDistrict) {
            interactDistricts = interactDistricts.filter(d => String(d.District) === targetDistrict);
        }
        interactDistricts.sort((a, b) => Number(b['Total Interact Clubs'] || 0) - Number(a['Total Interact Clubs'] || 0));

        let interactZones = [...(raw.interactZoneData || [])];
        if (allowedZones && allowedZones.length > 0) {
            interactZones = interactZones.filter(z => allowedZones.includes(zoneNumOf(z.Zone ?? z.zone)));
        }

        const total = interactDistricts.length;
        const paged = (safeLimit || safeOffset > 0)
            ? interactDistricts.slice(safeOffset, safeLimit ? safeOffset + safeLimit : undefined)
            : interactDistricts;

        return {
            total,
            returned: paged.length,
            offset: safeOffset,
            ...paginationMeta,
            scope: {
                region: targetRegion || 'Worldwide',
                zone: targetZone || 'All Zones',
                district: targetDistrict || 'All Districts',
                note: 'limit/offset apply to districts only; zones returned in full for the selected scope'
            },
            limit: safeLimit || total,
            totalInteractClubs: raw.totalInteractClubs,
            totalActiveInteractClubs: raw.totalActiveInteractClubs,
            totalSuspendedInteractClubs: raw.totalSuspendedInteractClubs,
            districts: paged,
            zones: interactZones
        };
    }

    if (type === 'new_clubs') {
        let countries = [...(raw.newClubsCountryData || [])];
        let districts = [...(raw.newClubsDistrictData || [])];
        const allowedZones = parseZoneFilter(targetZone, targetRegion);

        if (targetCountry) {
            countries = countries.filter(c => matchesCountry(c.Country || c.country, targetCountry));
            districts = districts.filter(d => matchesCountry(d.Country || d.country, targetCountry));
        }
        if (allowedZones && allowedZones.length > 0) {
            districts = districts.filter(d => allowedZones.includes(Number(d.Zone || d.zone)));
        }
        if (targetDistrict) {
            districts = districts.filter(d => String(d.District || d.district) === targetDistrict);
            if (districts.length === 0) {
                return {
                    total: 0,
                    returned: 0,
                    offset: safeOffset,
                    limit: safeLimit || 0,
                    ...paginationMeta,
                    scope: {
                        region: targetRegion || 'Worldwide',
                        zone: targetZone || 'All Zones',
                        district: targetDistrict,
                        country: targetCountry || 'All Countries'
                    },
                    totalNewClubs: 0,
                    countries: [],
                    districts: [],
                    error: `District ${targetDistrict} not found in worldwide new clubs data`
                };
            }
        }

        countries.sort((a, b) => Number(b['New Clubs'] || b.newClubs || 0) - Number(a['New Clubs'] || a.newClubs || 0));
        districts.sort((a, b) => Number(b['New Clubs'] || b.newClubs || 0) - Number(a['New Clubs'] || a.newClubs || 0));

        const total = districts.length;
        const pagedCountries = (safeLimit || safeOffset > 0)
            ? countries.slice(safeOffset, safeLimit ? safeOffset + safeLimit : undefined)
            : countries;
        const pagedDistricts = (safeLimit || safeOffset > 0)
            ? districts.slice(safeOffset, safeLimit ? safeOffset + safeLimit : undefined)
            : districts;

        return {
            total,
            returned: pagedDistricts.length,
            offset: safeOffset,
            limit: safeLimit || total,
            ...paginationMeta,
            scope: {
                region: targetRegion || 'Worldwide',
                zone: targetZone || 'All Zones',
                district: targetDistrict || 'All Districts',
                country: targetCountry || 'All Countries'
            },
            totalNewClubs: raw.totalNewClubs,
            countries: pagedCountries,
            districts: pagedDistricts
        };
    }

    return raw;
}

/**
 * Retrieves comprehensive Interact analytics across South Asia:
 * South Asia Interact analytics (Zone45678 scope) with district/zone breakdowns and Rotaract sponsors.
 * zone/district breakdowns, and growth trends.
 * @param {Object} options
 * @param {string|number} [options.district]
 * @param {string|number} [options.zone]
 * @returns {Promise<Object>}
 */
export async function getInteractAnalytics({ district = '', zone = '', country = '', base = '' } = {}) {
    const summary = await getDashboardSummary();
    const zoneSummaryData = await getZoneSummary() || [];
    const allClubs = await getAllClubs() || [];

    const targetDistrict = district ? normalizeDistrictId(district) : '';
    const targetZone = zone ? normalizeZoneName(zone) : '';
    const targetCountry = country ? country.toLowerCase().trim() : '';
    const targetBase = base ? base.toLowerCase().trim() : '';

    // Rotaract clubs that sponsor Interact clubs
    const rotaractWithInteractClubs = allClubs
        .filter(c => (c.sponsoredInteractCount || 0) > 0 || (c.sponsoredInteractClubs?.length || 0) > 0)
        .filter(c => {
            if (targetDistrict && String(c.District || c.district) !== targetDistrict) return false;
            if (targetZone && !matchesZone(c['RI Zone'] || c.Zone || c.zone, targetZone)) return false;
            if (targetBase) {
                const cBase = (c['Rotaract Club Base'] || c['Club Base'] || c.base || '').toLowerCase();
                if (!cBase.includes(targetBase)) return false;
            }
            if (targetCountry && !matchesCountry(
                c['Country/Geographic Area'] || c.country || getSouthAsiaDistrictCountry(c.District || c.district),
                targetCountry
            )) return false;
            return true;
        })
        .map(c => ({
            id: String(c['Club ID'] || c.id || ''),
            name: c['Club Name'] || c.name || '',
            district: String(c.District || c.district || ''),
            zone: normalizeZoneName(c['RI Zone'] || c.Zone || c.zone),
            country: c['Country/Geographic Area'] || c.country || getSouthAsiaDistrictCountry(c.District || c.district),
            base: c['Rotaract Club Base'] || c['Club Base'] || c.base || 'Community',
            sponsoredInteractCount: Number(c.sponsoredInteractCount || 0),
            sponsoredInteractClubs: c.sponsoredInteractClubs || []
        }))
        .sort((a, b) => b.sponsoredInteractCount - a.sponsoredInteractCount);

    const totalSponsoredByRotaract = rotaractWithInteractClubs.reduce((acc, c) => acc + c.sponsoredInteractCount, 0);

    // District-level Interact breakdown
    let districtBreakdown = zoneSummaryData.map(d => ({
        district: d['RI District'].toString(),
        zone: normalizeZoneName(d['RI Zone']),
        country: getSouthAsiaDistrictCountry(d['RI District'].toString()),
        totalInteractClubs: Number(d.TotalInteractClubs || 0),
        suspendedInteractClubs: Number(d.SuspendedInteractClubs || 0),
        rotaractWithInteract: Number(d['Rotaract with Interact'] || 0),
        rotaryWithInteract: Number(d['Rotary with Interact Club'] || 0),
        rotaryWithoutInteract: Number(d['Rotary without Interact Club'] || 0),
        interactGrowthAbs: Number(d['Interact Growth Abs'] ?? 0),
        interactGrowthPct: Number(d['Interact Growth (%)'] ?? 0)
    }));

    if (targetZone) {
        districtBreakdown = districtBreakdown.filter(d => d.zone === targetZone);
    }
    if (targetDistrict) {
        districtBreakdown = districtBreakdown.filter(d => d.district === targetDistrict);
    }
    if (targetCountry) {
        districtBreakdown = districtBreakdown.filter(d => d.country.toLowerCase().includes(targetCountry));
    }

    const isFiltered = Boolean(targetDistrict || targetZone || targetCountry);
    const totalInteractClubs = isFiltered
        ? districtBreakdown.reduce((acc, d) => acc + d.totalInteractClubs, 0)
        : Number(summary?.current?.overall?.totalInteractClubs || 0);

    const suspendedInteractClubs = isFiltered
        ? districtBreakdown.reduce((acc, d) => acc + d.suspendedInteractClubs, 0)
        : Number(summary?.current?.overall?.suspendedInteractClubs || 0);

    const historicalBaseline = Number(summary?.previous?.overall?.totalInteractClubs || 0);

    return {
        district: targetDistrict ? (districtBreakdown[0] || null) : null,
        scope: {
            district: targetDistrict || 'All',
            zone: targetZone || 'All',
            country: targetCountry || 'All',
            base: targetBase || 'All',
            geography: 'South Asia (Zone45678)'
        },
        overview: {
            totalInteractClubs,
            suspendedInteractClubs,
            activeInteractClubs: Math.max(0, totalInteractClubs - suspendedInteractClubs),
            rotaractClubsSponsoringInteractCount: rotaractWithInteractClubs.length,
            totalInteractClubsSponsoredByRotaract: totalSponsoredByRotaract,
            historicalBaselineClubs: isFiltered ? null : historicalBaseline,
            overallGrowthAbs: isFiltered ? null : Number(totalInteractClubs - historicalBaseline)
        },
        rotaractSponsors: rotaractWithInteractClubs,
        districts: districtBreakdown,
        totalInteractClubs,
        suspendedInteractClubs,
        rotaractWithInteract: rotaractWithInteractClubs.length,
        sponsoredClubs: rotaractWithInteractClubs,
        districtData: districtBreakdown
    };
}

/**
 * Retrieves clubs that have BOTH outstanding financial arrears AND missing officer reports.
 * These clubs are at the highest aggregate compliance risk.
 * Uses the pre-joined unified_issues.json dataset.
 * @param {Object} options
 * @returns {{ data: Array<Object>, total: number, limit: number, offset: number, pagination: Object }}
 */
export async function getDualRiskList({
    district = '',
    zone = '',
    base = '',
    country = '',
    sortBy = 'outstanding',
    sortOrder = 'desc',
    minOutstanding,
    maxOutstanding,
    limit = 25,
    offset = 0
} = {}) {
    const unifiedData = await getUnifiedIssues() || [];
    const { limit: safeLimit, offset: safeOffset } = sanitizePagination(limit, offset);

    const targetDistrict = district ? normalizeDistrictId(district) : '';
    const targetZone = zone ? normalizeZoneName(zone) : '';
    const targetBase = base ? base.toLowerCase().trim() : '';
    const targetCountry = country ? country.toLowerCase().trim() : '';

    // Build district-to-country map if country filter requested
    let districtCountryMap = null;
    if (targetCountry) {
        const allClubs = await getAllClubs() || [];
        districtCountryMap = new Map();
        allClubs.forEach(c => {
            const dist = String(c.District || '');
            if (dist && !districtCountryMap.has(dist)) {
                districtCountryMap.set(dist, (c['Country/Geographic Area'] || '').toLowerCase());
            }
        });
    }

    // unified_issues contains clubs with at least one issue; filter to only those with BOTH
    let filtered = unifiedData.filter(c => {
        if (!c.isArrears || !c.isNoOfficers) return false;
        if (targetDistrict && String(c.district) !== targetDistrict) return false;
        if (targetZone && !matchesZone(c.zone, targetZone)) return false;
        if (targetBase) {
            const cBase = (c.base || '').toLowerCase();
            if (!cBase.includes(targetBase)) return false;
        }
        if (targetCountry && districtCountryMap) {
            const cCountry = districtCountryMap.get(String(c.district || '')) || '';
            if (!cCountry.includes(targetCountry)) return false;
        }
        if (isValidNumber(minOutstanding) && Number(minOutstanding) >= 0) {
            if (Number(c.outstanding || c.outstandingINR || 0) < Number(minOutstanding)) return false;
        }
        if (isValidNumber(maxOutstanding) && Number(maxOutstanding) >= 0) {
            if (Number(c.outstanding || c.outstandingINR || 0) > Number(maxOutstanding)) return false;
        }
        return true;
    });

    const isDesc = (sortOrder || 'desc').toLowerCase() === 'desc';
    if (sortBy === 'outstanding' || sortBy === 'dues') {
        filtered.sort((a, b) => {
            const vA = Number(a.outstanding || a.outstandingINR || 0);
            const vB = Number(b.outstanding || b.outstandingINR || 0);
            return isDesc ? vB - vA : vA - vB;
        });
    } else if (sortBy === 'name') {
        filtered.sort((a, b) => {
            const nA = (a.name || '').toLowerCase();
            const nB = (b.name || '').toLowerCase();
            return isDesc ? nB.localeCompare(nA) : nA.localeCompare(nB);
        });
    } else if (sortBy === 'district') {
        filtered.sort((a, b) => {
            const dA = Number(a.district || 0);
            const dB = Number(b.district || 0);
            return isDesc ? dB - dA : dA - dB;
        });
    }

    const total = filtered.length;
    const paginated = filtered.slice(safeOffset, safeOffset + safeLimit).map(c => ({
        id: String(c.id || ''),
        name: c.name || '',
        district: String(c.district || ''),
        zone: normalizeZoneName(c.zone),
        base: c.base || 'Unknown',
        sponsorClubs: c.sponsorClubs || c['Sponsor Clubs'] || '',
        outstandingINR: Number(c.outstanding || c.outstandingINR || 0),
        outstandingUSD: Number(c.outstandingUSD || 0),
        isAtRisk: Boolean(c.isAtRisk),
        isArrears: true,
        isNoOfficers: true
    }));

    return {
        data: paginated,
        clubs: paginated,
        riskType: 'dual_risk',
        description: 'Clubs with both outstanding financial arrears AND missing officer reports',
        pagination: {
            total,
            limit: safeLimit,
            offset: safeOffset,
            hasMore: safeOffset + safeLimit < total
        },
        total,
        limit: safeLimit,
        offset: safeOffset
    };
}

/**
 * Retrieves the full unified compliance issues roster (arrears and/or missing officers).
 * Supports filtering by district, zone, base, country, issueType, min/max outstanding, sorting, and pagination.
 * @param {Object} options
 * @returns {Promise<{ data: Array<Object>, clubs: Array<Object>, total: number, limit: number, offset: number, pagination: Object }>}
 */
export async function getUnifiedIssuesList({
    district = '',
    zone = '',
    base = '',
    country = '',
    issueType = 'all',
    issue_type,
    minOutstanding,
    min_outstanding,
    maxOutstanding,
    max_outstanding,
    sortBy = 'outstanding',
    sort_by,
    sortOrder = 'desc',
    sort_order,
    limit = 25,
    offset = 0
} = {}) {
    const rawData = await getUnifiedIssues() || [];
    const { limit: safeLimit, offset: safeOffset } = sanitizePagination(limit, offset);

    const targetDistrict = district ? normalizeDistrictId(district) : '';
    const targetZone = zone ? normalizeZoneName(zone) : '';
    const targetBase = base ? base.toLowerCase().trim() : '';
    const targetCountry = country ? country.toLowerCase().trim() : '';
    const targetIssue = (issueType || issue_type || 'all').toLowerCase().trim();
    const effectiveMin = minOutstanding ?? min_outstanding;
    const effectiveMax = maxOutstanding ?? max_outstanding;
    const effectiveSortBy = (sortBy || sort_by || 'outstanding').toLowerCase().trim();
    const effectiveSortOrder = (sortOrder || sort_order || 'desc').toLowerCase().trim();
    const isDesc = effectiveSortOrder === 'desc';

    let filtered = rawData.filter(c => {
        if (targetDistrict && String(c.district) !== targetDistrict) return false;
        if (targetZone && !matchesZone(c.zone, targetZone)) return false;
        if (targetBase && !(c.base || '').toLowerCase().includes(targetBase)) return false;
        if (targetCountry && !matchesCountry(c.country || getSouthAsiaDistrictCountry(c.district), targetCountry)) return false;
        if (targetIssue === 'both' || targetIssue === 'dual_risk') {
            if (!(c.isArrears && c.isNoOfficers)) return false;
        } else if (targetIssue === 'arrears') {
            if (!c.isArrears) return false;
        } else if (targetIssue === 'no_officers' || targetIssue === 'missing_officers') {
            if (!c.isNoOfficers) return false;
        } else if (targetIssue === 'at_risk' || targetIssue === 'at_risk_only') {
            if (!c.isAtRisk) return false;
        }
        if (isValidNumber(effectiveMin) && Number(effectiveMin) >= 0) {
            const dues = Number(c.outstandingINR ?? c.outstanding ?? 0);
            if (dues < Number(effectiveMin)) return false;
        }
        if (isValidNumber(effectiveMax) && Number(effectiveMax) >= 0) {
            const dues = Number(c.outstandingINR ?? c.outstanding ?? 0);
            if (dues > Number(effectiveMax)) return false;
        }
        return true;
    });

    if (effectiveSortBy === 'name') {
        filtered.sort((a, b) => {
            const nA = (a.name || '').toLowerCase();
            const nB = (b.name || '').toLowerCase();
            return isDesc ? nB.localeCompare(nA) : nA.localeCompare(nB);
        });
    } else if (effectiveSortBy === 'district') {
        filtered.sort((a, b) => {
            const dA = parseInt(a.district, 10) || 0;
            const dB = parseInt(b.district, 10) || 0;
            return isDesc ? dB - dA : dA - dB;
        });
    } else {
        // Default: outstanding
        filtered.sort((a, b) => {
            const oA = Number(a.outstandingINR ?? a.outstanding ?? 0);
            const oB = Number(b.outstandingINR ?? b.outstanding ?? 0);
            return isDesc ? oB - oA : oA - oB;
        });
    }

    const total = filtered.length;
    const paginated = filtered.slice(safeOffset, safeOffset + safeLimit).map(c => ({
        id: String(c.id || ''),
        name: c.name || '',
        zone: normalizeZoneName(c.zone),
        district: String(c.district || ''),
        country: c.country || getSouthAsiaDistrictCountry(c.district),
        base: c.base || 'Community',
        sponsorClubs: c.sponsorClubs || c['Sponsor Clubs'] || '',
        isArrears: Boolean(c.isArrears),
        outstandingINR: Number(c.outstandingINR ?? c.outstanding ?? 0),
        outstandingUSD: Number(c.outstandingUSD ?? 0),
        isAtRisk: Boolean(c.isAtRisk),
        isNoOfficers: Boolean(c.isNoOfficers)
    }));

    return {
        data: paginated,
        clubs: paginated,
        pagination: {
            total,
            limit: safeLimit,
            offset: safeOffset,
            hasMore: safeOffset + safeLimit < total
        },
        total,
        limit: safeLimit,
        offset: safeOffset
    };
}
