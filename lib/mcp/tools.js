import {
    getSummary,
    getZones,
    getZoneDetails,
    getDistricts,
    getDistrictDetails,
    searchClubs,
    getClubProfile,
    getArrearsList,
    getMissingOfficersList,
    getRotaryOpportunityList,
    getTRFList,
    getNewClubsList,
    getLeaderboards,
    getDualRiskList,
    getInteractAnalytics,
    getWorldwideStats,
    resolveWorldwideType,
    getBaselineComplianceOutcomes
} from '../services/analyticsService.js';
import { logMcpToolCall } from '../telemetry/axiom.js';

async function attachBaselineOutcomes(result, args = {}, cohortHint = '') {
    // Always start baseline lists at offset 0 so paginating the live risk list
    // does not hide July terminated/resolved clubs from the sibling payload.
    const pageLimit = args.limit || 25;
    const filters = {
        zone: args.zone || '',
        district: args.district || '',
        country: args.country || '',
        base: args.base || '',
        limit: pageLimit,
        offset: 0
    };
    const terminated = await getBaselineComplianceOutcomes({
        ...filters,
        outcome: 'terminated',
        cohort: cohortHint,
        dedupeTerminated: true
    });
    const resolved = await getBaselineComplianceOutcomes({
        ...filters,
        outcome: 'resolved',
        cohort: cohortHint
    });
    return {
        ...result,
        baselineOutcomes: {
            baselineDate: terminated.baselineDate,
            dataAsOf: terminated.dataAsOf,
            note: terminated.note,
            totals: {
                terminatedClubs: terminated.total,
                resolvedClubRows: resolved.total,
                arrearsTerminated: terminated.totals?.arrearsTerminated || 0,
                arrearsResolved: resolved.totals?.arrearsResolved || 0,
                noOfficersTerminated: terminated.totals?.noOfficersTerminated || 0,
                noOfficersResolved: resolved.totals?.noOfficersResolved || 0,
                otherTerminated: terminated.totals?.otherTerminated || 0,
                uniqueTerminatedClubs: terminated.totals?.uniqueTerminatedClubs || terminated.total || 0
            },
            terminatedClubs: terminated.clubs,
            resolvedClubs: resolved.clubs,
            pagination: terminated.pagination
        }
    };
}

const READ_ONLY_ANNOTATIONS = {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false
};

const createAnnotations = (title) => ({
    title,
    ...READ_ONLY_ANNOTATIONS
});

export const TOOLS_DEFINITIONS = [
    {
        name: 'get_summary',
        title: 'South Asia Overview',
        description: 'Get the top-level Rotaract overview for South Asia (RI Zones 4, 5, 6, 7) or one zone. Returns total clubs, reported members, unpaid dues (INR and USD), clubs missing officer reports, The Rotary Foundation (TRF) giving, new clubs this period, and university vs community breakdown. Also returns previousOverall (as of July 1) and baselineCompliance with terminated/resolved counts (including otherTerminated and uniqueTerminatedClubs) plus sample terminated clubs. IMPORTANT: "terminated" means the club is no longer active (compared with the July 1 list; use cohort other when there was no July 1 arrears/officer issue). Termination is never counted as resolution. For full terminated/resolved/still_open lists use list_baseline_outcomes. Prefer this as the first call before drilling into districts or clubs. When speaking to users, say "July 1" (not "July baseline") and "terminated / no longer active" (not "left the roster").',
        annotations: createAnnotations('South Asia Overview'),
        inputSchema: {
            type: 'object',
            properties: {
                zone: {
                    type: 'string',
                    description: 'Optional zone filter (e.g. "Zone 5" or "5"). If omitted, returns all South Asia overview metrics.'
                }
            }
        },
        outputSchema: {
            type: 'object',
            properties: {
                dataAsOf: { type: 'string', description: 'Data cut-off date' },
                overall: {
                    type: 'object',
                    properties: {
                        totalClubs: { type: 'integer' },
                        totalMembers: { type: 'integer' },
                        outstanding: { type: 'number' },
                        arrearsClubs: { type: 'integer' },
                        atRisk: { type: 'integer' },
                        noOfficers: { type: 'integer' },
                        totalRotary: { type: 'integer' },
                        rotaryWithSponsor: { type: 'integer' },
                        rotaryWithoutSponsor: { type: 'integer' },
                        totalInteractClubs: { type: 'integer' }
                    }
                },
                previousOverall: { type: 'object', description: 'July 1 snapshot including arrearsTerminated/Resolved and noOfficersTerminated/Resolved' },
                baselineCompliance: { type: 'object', description: 'Since-July 1 outcome totals (includes otherTerminated, uniqueTerminatedClubs) and sample terminated clubs' },
                zonesSummary: { type: 'array', description: 'Per-zone rollup (South Asia summary responses)' },
                zones: { type: 'array', description: 'Legacy alias; prefer zonesSummary' }
            }
        }
    },
    {
        name: 'get_leaderboards',
        title: 'Club and District Rankings',
        description: 'Get ranked top-N lists for clubs and districts in South Asia. Answers: Who are the largest clubs? Which clubs grew fastest since July 1? Which clubs have the highest unpaid dues? Which districts grew the fastest? Set scope="south_asia" (default) for South Asian districts, or scope="worldwide" to compare against global districts. IMPORTANT: clubs_by_member_growth ranks clubs by membership % vs July 1 (South Asia only). districts_by_member_growth ranks districts by Rotaract membership change vs July 1. districts_by_growth ranks districts by Interact club growth: these are different metrics. Use category="all" only when you need every board at once; otherwise pick one category. When speaking to users, say "since July 1" (not "July baseline").',
        annotations: createAnnotations('Club and District Rankings'),
        inputSchema: {
            type: 'object',
            properties: {
                category: {
                    type: 'string',
                    enum: [
                        'all',
                        'largest_clubs',
                        'clubs_by_member_growth',
                        'community_clubs',
                        'university_clubs',
                        'trf_giving',
                        'highest_arrears',
                        'at_risk_clubs',
                        'districts_by_clubs',
                        'districts_by_members',
                        'districts_by_member_growth',
                        'districts_by_trf',
                        'districts_by_arrears',
                        'districts_by_no_officers',
                        'districts_by_growth',
                        'new_clubs'
                    ],
                    description: 'Leaderboard category. Clubs: "largest_clubs" (by membership), "clubs_by_member_growth" (membership % vs July 1), "community_clubs", "university_clubs", "trf_giving" (TRF donors), "highest_arrears" (unpaid dues), "at_risk_clubs" (dues >= $75 USD). Districts: "districts_by_clubs", "districts_by_members", "districts_by_trf", "districts_by_arrears", "districts_by_no_officers", "districts_by_member_growth" (Rotaract member growth vs July 1), "districts_by_growth" (Interact club growth). Other: "new_clubs". Default "all" returns every category at once.'
                },
                scope: {
                    type: 'string',
                    enum: ['south_asia', 'worldwide'],
                    description: 'Geographic scope: "south_asia" (default, Zones 4-7) or "worldwide". Worldwide expands club-size boards and districts_by_member_growth to global data. clubs_by_member_growth is South Asia / July 1 only (empty under worldwide). Other district boards remain South Asia based.'
                },
                district: {
                    type: 'string',
                    description: 'Optional 4-digit district filter (e.g. "3000") to get top clubs within that district'
                },
                zone: {
                    type: 'string',
                    description: 'Optional zone filter (e.g. "5", "Zone 6", "4,5,6,7", or "South Asia") to get top rankings within that zone or region'
                },
                country: {
                    type: 'string',
                    description: 'Optional country filter (e.g. "India", "Nepal", "Sri Lanka", "United States")'
                },
                base: {
                    type: 'string',
                    enum: ['Community', 'University'],
                    description: 'Optional club base filter'
                },
                limit: {
                    type: 'integer',
                    description: 'Number of top items to return (1-100, default 10)'
                },
                offset: {
                    type: 'integer',
                    description: 'Number of items to skip for pagination (default 0)'
                }
            }
        },
        outputSchema: {
            type: 'object',
            description: 'Single-category responses use category + data[]. category="all" nests each board under its key (largestClubs, clubsByMemberGrowth, topTRFClubs, etc.) instead of a flat data array.',
            properties: {
                category: { type: 'string' },
                count: { type: 'integer' },
                scope: { type: 'string' },
                data: {
                    type: 'array',
                    description: 'Present for single-category requests',
                    items: {
                        type: 'object',
                        properties: {
                            rank: { type: 'integer' },
                            worldwideRank: { type: 'integer', description: 'Global rank among worldwide districts' },
                            southAsiaRank: { type: 'integer', description: 'Rank among South Asian districts (Zones 4, 5, 6, 7)' },
                            id: { type: 'string' },
                            name: { type: 'string' },
                            district: { type: 'string' },
                            zone: { type: 'string' },
                            region: { type: 'string' },
                            isSouthAsia: { type: 'boolean' },
                            country: { type: 'string' },
                            base: { type: 'string', description: 'Club base: Community or University' },
                            baseRank: { type: 'integer', description: 'Rank within club base type' },
                            members: { type: 'integer' },
                            previousMembers: { type: 'integer', description: 'Members as of July 1 (club growth boards)' },
                            memberGrowthAbs: { type: 'integer' },
                            memberGrowthPct: { type: 'number' }
                        }
                    }
                },
                largestClubs: { type: 'array', description: 'Present when category=all' },
                clubsByMemberGrowth: { type: 'array', description: 'Present when category=all; membership % vs July 1 (only clubs with July 1 members)' },
                largestCommunityClubs: { type: 'array' },
                largestUniversityClubs: { type: 'array' },
                topTRFClubs: { type: 'array' },
                highestArrearsClubs: { type: 'array' },
                atRiskClubs: { type: 'array' },
                topDistrictsByClubs: { type: 'array' },
                topDistrictsByMembers: { type: 'array' },
                topDistrictsByMemberGrowth: { type: 'array' },
                topDistrictsByTRF: { type: 'array' },
                topDistrictsByArrears: { type: 'array' },
                topDistrictsByNoOfficers: { type: 'array' },
                topDistrictsByGrowth: { type: 'array', description: 'Interact club growth (alias topDistrictsByInteractGrowth in older docs)' },
                topDistrictsByInteractGrowth: { type: 'array' },
                newClubs: { type: 'array' }
            }
        }
    },
    {
        name: 'get_districts',
        title: 'District Directory & Contacts',
        description: 'List Rotary districts in South Asia with key metrics, leadership contacts (DG, DRR, DRC), financial health, TRF contributions, growth, and since-July 1 compliance counts (arrearsResolved, arrearsTerminated, noOfficersResolved, noOfficersTerminated). Filter by zone (4, 5, 6, or 7) or country (India, Nepal, Sri Lanka). Sort by members, totalClubs, arrearsClubs, outstanding, trf, newClubs, interactGrowth, or noOfficers. For terminated clubs since July 1 (including both-issue and other-reason groups) use list_baseline_outcomes. For one district deep-dive, see get_district_insights.',
        annotations: createAnnotations('District Directory & Contacts'),
        inputSchema: {
            type: 'object',
            properties: {
                zone: {
                    type: 'string',
                    description: 'Optional zone filter (e.g. "Zone 5" or "5")'
                },
                country: {
                    type: 'string',
                    enum: ['India', 'Nepal', 'Sri Lanka'],
                    description: 'Optional country filter (e.g. "India", "Nepal", "Sri Lanka")'
                },
                sortBy: {
                    type: 'string',
                    enum: ['totalClubs', 'members', 'arrearsClubs', 'outstanding', 'trf', 'newClubs', 'interactGrowth', 'noOfficers', 'district'],
                    description: 'Field to sort districts by (default "district")'
                },
                sortOrder: {
                    type: 'string',
                    enum: ['asc', 'desc'],
                    description: 'Sort order: "desc" for highest first, "asc" for lowest first'
                }
            }
        },
        outputSchema: {
            type: 'object',
            required: ['count', 'total', 'districts'],
            properties: {
                total: { type: 'integer', description: 'Total number of districts returned' },
                count: { type: 'integer', description: 'Count of districts returned' },
                districts: {
                    type: 'array',
                    items: {
                        type: 'object',
                        required: ['district', 'zone', 'country', 'totalClubs', 'members', 'leadership'],
                        properties: {
                            district: { type: 'string', description: 'RI District number' },
                            zone: { type: 'string', description: 'RI Zone designation' },
                            country: { type: 'string', description: 'Primary country' },
                            totalClubs: { type: 'integer', description: 'Total Rotaract clubs in district' },
                            members: { type: 'integer', description: 'Total reported members' },
                            avgMembership: { type: 'number', description: 'Average members per club' },
                            arrearsClubs: { type: 'integer', description: 'Clubs with outstanding dues' },
                            outstandingINR: { type: 'number', description: 'Total outstanding dues in INR' },
                            noOfficersClubs: { type: 'integer', description: 'Clubs missing officer reports' },
                            trfContributionsUSD: { type: 'number', description: 'TRF contributions in USD' },
                            newClubs: { type: 'integer', description: 'New chartered clubs this period' },
                            interactClubs: { type: 'integer', description: 'Total Interact clubs in district' },
                            rotaryClubs: { type: 'integer', description: 'Total Rotary clubs' },
                            rotaryWithoutRotaract: { type: 'integer', description: 'Rotary clubs without a sponsored Rotaract club' },
                            rotaryWithoutInteract: { type: 'integer', description: 'Rotary clubs without a sponsored Interact club' },
                            suspendedInteractClubs: { type: 'integer', description: 'Suspended Interact clubs in district' },
                            interactGrowthAbs: { type: 'integer', description: 'Absolute Interact club growth this period' },
                            interactGrowthPct: { type: 'number', description: 'Percentage Interact club growth this period' },
                            drr: { type: 'string', description: 'District Rotaract Representative name (empty string if not assigned)' },
                            dg: { type: 'string', description: 'District Governor name (empty string if not assigned)' },
                            drc: { type: 'string', description: 'District Rotaract Chair name (empty string if not assigned)' },
                            leadership: {
                                type: 'object',
                                required: ['dg', 'drr', 'drc'],
                                properties: {
                                    dg: { type: 'string', description: 'District Governor' },
                                    drr: { type: 'string', description: 'District Rotaract Representative' },
                                    drc: { type: 'string', description: 'District Rotaract Chair' }
                                }
                            }
                        }
                    }
                }
            }
        }
    },
    {
        name: 'search_clubs',
        title: 'Search & Filter Rotaract Clubs',
        description: 'Search, filter, and paginate South Asia Rotaract clubs. Answers: What clubs exist in District 3000? Which clubs in Nepal are in arrears? Which clubs grew fastest since July 1? Core filters: district, zone (supports "4,5,6,7"), country (India/Nepal/Sri Lanka), base (Community/University), isArrears, isAtRisk (dues >= $75 USD), isNoOfficers, isNewClub, sponsorsInteract, minMembers, maxMembers, minOutstanding, maxOutstanding. Each club includes previousMembers, memberGrowthAbs, memberGrowthPct vs July 1. Sorting by member_growth_pct/abs prefers clubs that had members on July 1 (new clubs without July 1 members rank after). Canonical list key is "clubs" (alias "data" also present). Limit 1-100 (default 25); when a higher limit is requested, limitCapped=true and paginate with offset. Use get_club_profile for one club. Use get_leaderboards category clubs_by_member_growth for pre-ranked growth lists.',
        annotations: createAnnotations('Search & Filter Rotaract Clubs'),
        inputSchema: {
            type: 'object',
            properties: {
                query: {
                    type: 'string',
                    description: 'Search keyword matching club name, club ID, sponsor club, or country'
                },
                district: {
                    type: 'string',
                    description: 'Rotary district number (e.g. "3000")'
                },
                zone: {
                    type: 'string',
                    description: 'Rotary zone (e.g. "Zone 5" or "5")'
                },
                country: {
                    type: 'string',
                    enum: ['India', 'Nepal', 'Sri Lanka'],
                    description: 'Filter clubs by country (India, Nepal, or Sri Lanka)'
                },
                base: {
                    type: 'string',
                    enum: ['Community', 'University'],
                    description: 'Club base type'
                },
                sponsorsInteract: {
                    type: 'boolean',
                    description: 'Filter clubs that directly sponsor Interact clubs'
                },
                sortBy: {
                    type: 'string',
                    enum: ['members', 'member_growth_pct', 'member_growth_abs', 'outstanding', 'trf', 'interact', 'name', 'id', 'charterDate', 'district'],
                    description: 'Sort field: "members" (size), "member_growth_pct" / "member_growth_abs" (vs July 1; prefers clubs with July 1 members), "outstanding" (unpaid dues), "trf" (donations), "interact" (sponsored Interact clubs), "name", or "charterDate"'
                },
                sortOrder: {
                    type: 'string',
                    enum: ['asc', 'desc'],
                    description: 'Sort order: "desc" (highest/largest first, default for members and dues) or "asc"'
                },
                minMembers: {
                    type: 'integer',
                    description: 'Minimum reported members filter'
                },
                maxMembers: {
                    type: 'integer',
                    description: 'Maximum reported members filter'
                },
                minOutstanding: {
                    type: 'number',
                    description: 'Minimum outstanding dues in INR filter'
                },
                maxOutstanding: {
                    type: 'number',
                    description: 'Maximum outstanding dues in INR filter'
                },
                isArrears: {
                    type: 'boolean',
                    description: 'Filter clubs with outstanding dues in financial arrears'
                },
                isAtRisk: {
                    type: 'boolean',
                    description: 'Filter clubs with outstanding balance >= $75 USD at risk of termination'
                },
                isNoOfficers: {
                    type: 'boolean',
                    description: 'Filter clubs that have not reported active club officers'
                },
                isDualRisk: {
                    type: 'boolean',
                    description: 'Filter clubs with both financial arrears and missing officer reports'
                },
                isNewClub: {
                    type: 'boolean',
                    description: 'Filter newly chartered clubs'
                },
                limit: {
                    type: 'integer',
                    description: 'Number of results to return (1-100, default 25)'
                },
                offset: {
                    type: 'integer',
                    description: 'Number of results to skip (default 0)'
                }
            }
        },
        outputSchema: {
            type: 'object',
            properties: {
                total: { type: 'integer' },
                offset: { type: 'integer' },
                limit: { type: 'integer' },
                clubs: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            id: { type: 'string' },
                            name: { type: 'string' },
                            district: { type: 'string' },
                            zone: { type: 'string' },
                            country: { type: 'string' },
                            members: { type: 'integer' },
                            previousMembers: { type: 'integer', description: 'Members as of July 1' },
                            memberGrowthAbs: { type: 'integer' },
                            memberGrowthPct: { type: 'number' },
                            base: { type: 'string' },
                            status: { type: 'string' },
                            sponsorClubs: { type: 'string' },
                            outstandingINR: { type: 'number' },
                            isArrears: { type: 'boolean' },
                            isNoOfficers: { type: 'boolean' }
                        }
                    }
                }
            }
        }
    },
    {
        name: 'get_new_clubs',
        title: 'Newly Chartered Clubs Directory',
        description: 'List newly chartered Rotaract clubs in South Asia during the current period. Shows charter date, member count at chartering, and sponsor Rotary club for each. Filter by district, zone, country (India/Nepal/Sri Lanka), or base (Community/University). Sort by charterDate (default, newest first), members, or name. Live count is in the response total field. Use this when asked about growth, expansion, or new clubs chartered this year.',
        annotations: createAnnotations('Newly Chartered Clubs Directory'),
        inputSchema: {
            type: 'object',
            properties: {
                district: {
                    type: 'string',
                    description: 'Optional district number filter (e.g. "3000")'
                },
                zone: {
                    type: 'string',
                    description: 'Optional zone filter (e.g. "5" or "Zone 5")'
                },
                country: {
                    type: 'string',
                    enum: ['India', 'Nepal', 'Sri Lanka'],
                    description: 'Optional country filter (India, Nepal, or Sri Lanka)'
                },
                base: {
                    type: 'string',
                    enum: ['Community', 'University'],
                    description: 'Optional club base filter'
                },
                sortBy: {
                    type: 'string',
                    enum: ['charterDate', 'members', 'name'],
                    description: 'Sort field (default "charterDate")'
                },
                sortOrder: {
                    type: 'string',
                    enum: ['asc', 'desc'],
                    description: 'Sort order (default "desc")'
                },
                limit: {
                    type: 'integer',
                    description: 'Number of results to return (1-100, default 25)'
                },
                offset: {
                    type: 'integer',
                    description: 'Number of results to skip (default 0)'
                }
            }
        },
        outputSchema: {
            type: 'object',
            properties: {
                total: { type: 'integer' },
                clubs: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            id: { type: 'string' },
                            name: { type: 'string' },
                            district: { type: 'string' },
                            zone: { type: 'string' },
                            country: { type: 'string' },
                            base: { type: 'string' },
                            charterDate: { type: 'string' },
                            members: { type: 'integer' },
                            sponsorClubs: { type: 'string' }
                        }
                    }
                }
            }
        }
    },
    {
        name: 'get_club_profile',
        title: 'Club Profile',
        description: 'Get the profile for one Rotaract club by Rotary Club ID or club name. Active clubs return membership, July 1 previousMembers / memberGrowthAbs / memberGrowthPct, unpaid dues, officer reporting, TRF giving, Interact sponsorships, and district leadership. Clubs terminated since July 1 return status Terminated with outcome details (never counted as resolution). Use search_clubs for active-club discovery, or list_baseline_outcomes for terminated lists.',
        annotations: createAnnotations('Club Profile'),
        inputSchema: {
            type: 'object',
            properties: {
                clubId: {
                    type: 'string',
                    description: 'Exact Rotary Club ID (e.g. "8824847") or a single known club name for one-club lookup (e.g. "Dr. Mgr Janaki College for Women"). For keyword or multi-club search, use search_clubs.'
                },
                clubName: {
                    type: 'string',
                    description: 'Single club name alternative to clubId. Returns one club profile, not a search list.'
                }
            }
        },
        outputSchema: {
            type: 'object',
            properties: {
                id: { type: 'string' },
                name: { type: 'string' },
                district: { type: 'string' },
                zone: { type: 'string' },
                country: { type: 'string' },
                members: { type: 'integer' },
                previousMembers: { type: 'integer', description: 'Members as of July 1' },
                memberGrowthAbs: { type: 'integer' },
                memberGrowthPct: { type: 'number' },
                base: { type: 'string' },
                status: { type: 'string' },
                sponsorClubs: { type: 'string' },
                charterDate: { type: 'string' },
                isArrears: { type: 'boolean' },
                isAtRisk: { type: 'boolean' },
                isNoOfficers: { type: 'boolean' },
                outstanding: { type: 'number', description: 'Outstanding dues INR (alias of outstandingINR)' },
                outstandingINR: { type: 'number' },
                outstandingUSD: { type: 'number' },
                trfTotal: { type: 'number' },
                trfAnnual: { type: 'number' },
                trfPolio: { type: 'number' },
                sponsoredInteractCount: { type: 'integer' },
                sponsoredInteractClubs: { type: 'array' },
                districtLeadership: {
                    type: 'object',
                    properties: {
                        dg: { type: 'string' },
                        drr: { type: 'string' },
                        drc: { type: 'string' }
                    }
                }
            }
        }
    },
    {
        name: 'get_district_insights',
        title: 'District Performance Insights',
        description: 'Get full analytics for one Rotary district. Returns total clubs, members, arrears count and outstanding INR/USD, missing officers, TRF contributions, new clubs, and average club size. Includes leadership contacts (DG, DRR, DRC), top club lists, previousStats (as of July 1), and baselineCompliance (terminated vs resolved counts plus terminated club samples). "Terminated" means the club is no longer active; it is never counted as resolution. For full since-July 1 club lists use list_baseline_outcomes or find_compliance_risks with riskType terminated/resolved/still_open.',
        annotations: createAnnotations('District Performance Insights'),
        inputSchema: {
            type: 'object',
            properties: {
                district: {
                    type: 'string',
                    description: 'The 4-digit Rotary district number (e.g. "3000", "3141", "3292")'
                }
            },
            required: ['district']
        },
        outputSchema: {
            type: 'object',
            properties: {
                district: { type: 'string' },
                zone: { type: 'string' },
                stats: { type: 'object' },
                previousStats: { type: 'object', description: 'July 1 district stats including arrearsTerminated/Resolved' },
                baselineCompliance: { type: 'object', description: 'Since-July 1 outcome totals and terminated club samples' },
                leadership: { type: 'object' },
                counts: { type: 'object' },
                topClubs: { type: 'object' },
                averages: { type: 'object' },
                summary: { type: 'object' },
                officers: { type: 'object' },
                clubsCount: { type: 'integer' },
                issuesCount: { type: 'integer' }
            }
        }
    },
    {
        name: 'get_zone_summary',
        title: 'Zone Performance Summary',
        description: 'Get analytics for one RI Zone. Valid zones: 4, 5, 6, or 7 only (South Asia). Returns zone metrics (clubs, members, arrears, TRF), growth vs July 1, previousStats, baselineCompliance (terminated/resolved including otherTerminated and uniqueTerminatedClubs), district leaderboards inside the zone, and top 10 largest clubs. For terminated clubs since July 1 use list_baseline_outcomes. For multi-district listings use get_districts. For one district deep-dive use get_district_insights.',
        annotations: createAnnotations('Zone Performance Summary'),
        inputSchema: {
            type: 'object',
            properties: {
                zone: {
                    type: 'string',
                    description: 'RI Zone identifier (e.g. "4", "5", "6", "7", or "Zone 5")'
                }
            },
            required: ['zone']
        },
        outputSchema: {
            type: 'object',
            properties: {
                zone: { type: 'string' },
                districtsCount: { type: 'integer' },
                kpis: { type: 'object' },
                stats: { type: 'object' },
                growth: { type: 'object' },
                previousStats: { type: 'object' },
                baselineCompliance: { type: 'object' },
                districts: { type: 'array' },
                rankings: { type: 'object' },
                topClubs: { type: 'object' }
            }
        }
    },
    {
        name: 'find_compliance_risks',
        title: 'Club Issues and Outcomes',
        description: 'Find clubs by riskType. Current active-club types: "arrears" (unpaid dues), "at_risk_only" (dues >= $75 USD), "missing_officers", "dual_risk" (unpaid dues and missing officer reports). Since-July 1 types: "terminated" (no longer active for any reason, including other = neither unpaid dues nor missing officers recorded on July 1), "resolved" (still active and cleared the July 1 unpaid-dues/officer issue), "still_open" (issue still outstanding). Termination is never counted as resolution. Prefer list_baseline_outcomes for terminated/resolved/still_open. Prefer find_dual_risk_clubs for current unpaid dues and missing officer reports together. Filter by district, zone, country, base. When speaking to users, say "terminated / no longer active", "since July 1", "Issue on July 1", and use issueOnJuly1 values such as "Unpaid dues and missing officer reports" (never say "Both issues" or "cohort").',
        annotations: createAnnotations('Club Issues and Outcomes'),
        inputSchema: {
            type: 'object',
            properties: {
                riskType: {
                    type: 'string',
                    enum: ['arrears', 'missing_officers', 'at_risk_only', 'dual_risk', 'terminated', 'resolved', 'still_open'],
                    description: 'Current: arrears, at_risk_only, missing_officers, dual_risk. Since July 1: terminated (no longer active), resolved, still_open.'
                },
                district: {
                    type: 'string',
                    description: 'Optional district number filter'
                },
                zone: {
                    type: 'string',
                    description: 'Optional zone filter'
                },
                country: {
                    type: 'string',
                    enum: ['India', 'Nepal', 'Sri Lanka'],
                    description: 'Optional country filter (India, Nepal, or Sri Lanka)'
                },
                base: {
                    type: 'string',
                    enum: ['Community', 'University'],
                    description: 'Optional club base filter'
                },
                sortBy: {
                    type: 'string',
                    enum: ['outstanding', 'members', 'name', 'district', 'lastReported'],
                    description: 'Sort field (default "outstanding" for arrears, "name" for officers)'
                },
                sortOrder: {
                    type: 'string',
                    enum: ['asc', 'desc'],
                    description: 'Sort order (default "desc")'
                },
                minOutstanding: {
                    type: 'number',
                    description: 'Minimum outstanding dues in INR'
                },
                maxOutstanding: {
                    type: 'number',
                    description: 'Maximum outstanding dues in INR'
                },
                lastReportedBefore: {
                    type: 'string',
                    description: 'For missing_officers: filter clubs that last reported before this term (e.g. "2024 - 2025")'
                },
                cohort: {
                    type: 'string',
                    enum: ['arrears', 'missing_officers', 'both', 'other'],
                    description: 'For riskType terminated/resolved/still_open only: restrict to arrears, missing_officers, both (dues and officers), or other (no July 1 arrears/officer issue)'
                },
                limit: {
                    type: 'integer',
                    description: 'Number of clubs to return (1-100, default 25)'
                },
                offset: {
                    type: 'integer',
                    description: 'Offset for pagination'
                }
            }
        },
        outputSchema: {
            type: 'object',
            properties: {
                riskType: { type: 'string' },
                total: { type: 'integer' },
                clubs: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            id: { type: 'string', description: 'Rotary Club ID (same as clubId)' },
                            clubId: { type: 'string', description: 'Rotary Club ID; always show in user-facing tables' },
                            name: { type: 'string' },
                            district: { type: 'string' },
                            zone: { type: 'string' },
                            outstandingINR: { type: 'number' },
                            outstandingUSD: { type: 'number' },
                            missingOfficers: { type: 'boolean' },
                            isAtRisk: { type: 'boolean' },
                            outcome: { type: 'string' },
                            cohort: { type: 'string', description: 'Machine code; prefer issueOnJuly1 for users' },
                            cohortLabel: { type: 'string', description: 'Same text as issueOnJuly1' },
                            issueOnJuly1: {
                                type: 'string',
                                description: 'User-facing Issue on July 1 label (never say "Both issues")'
                            }
                        }
                    }
                },
                baselineOutcomes: { type: 'object', description: 'Sibling since-July 1 terminated/resolved lists when riskType is a current-risk type' },
                totals: { type: 'object' },
                note: { type: 'string' }
            }
        }
    },
    {
        name: 'find_dual_risk_clubs',
        title: 'Clubs with Unpaid Dues and Missing Officer Reports',
        description: 'Find currently active Rotaract clubs that have BOTH unpaid dues AND missing officer reports. This is an overlap of two issues, not by itself the US$75 termination-risk list. Also returns baselineOutcomes (terminated/resolved lists since July 1). For terminated clubs only use list_baseline_outcomes or find_compliance_risks riskType=terminated. Filter by district, zone, country, base, minOutstanding. Current count is in total.',
        annotations: createAnnotations('Clubs with Unpaid Dues and Missing Officer Reports'),
        inputSchema: {
            type: 'object',
            properties: {
                district: {
                    type: 'string',
                    description: 'Optional district number filter'
                },
                zone: {
                    type: 'string',
                    description: 'Optional zone filter'
                },
                country: {
                    type: 'string',
                    enum: ['India', 'Nepal', 'Sri Lanka'],
                    description: 'Optional country filter'
                },
                base: {
                    type: 'string',
                    enum: ['Community', 'University'],
                    description: 'Optional club base filter'
                },
                sortBy: {
                    type: 'string',
                    enum: ['outstanding', 'name', 'district'],
                    description: 'Sort field (default "outstanding")'
                },
                sortOrder: {
                    type: 'string',
                    enum: ['asc', 'desc'],
                    description: 'Sort order (default "desc")'
                },
                minOutstanding: {
                    type: 'number',
                    description: 'Minimum outstanding dues in INR'
                },
                maxOutstanding: {
                    type: 'number',
                    description: 'Maximum outstanding dues in INR'
                },
                limit: {
                    type: 'integer',
                    description: 'Number of clubs to return (1-100, default 25). Values above 100 are capped; use offset to paginate.'
                },
                offset: {
                    type: 'integer',
                    description: 'Offset for pagination'
                }
            }
        },
        outputSchema: {
            type: 'object',
            properties: {
                total: { type: 'integer' },
                clubs: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            id: { type: 'string' },
                            name: { type: 'string' },
                            district: { type: 'string' },
                            zone: { type: 'string' },
                            outstandingINR: { type: 'number' },
                            outstandingUSD: { type: 'number' },
                            isNoOfficers: { type: 'boolean' },
                            isAtRisk: { type: 'boolean' },
                            sponsorClubs: { type: 'string' }
                        }
                    }
                },
                baselineOutcomes: { type: 'object', description: 'Since-July 1 terminated/resolved sibling payload' }
            }
        }
    },
    {
        name: 'list_baseline_outcomes',
        title: 'Club Outcomes Since July 1',
        description: 'List clubs by outcome since July 1. Use for "clubs terminated since July 1" (no longer active for any reason), "which active clubs cleared their July 1 unpaid dues or missing officer report", or "issue still outstanding since July 1". outcome: "terminated" (no longer active, any reason; never counted as resolution), "resolved" (still active and cleared the arrears/officer issue), "still_open" (still on the matching issue list). Optional cohort filter codes: "arrears", "missing_officers", "both", or "other". Each club includes clubId (Rotary Club ID; always show it) and issueOnJuly1 for user-facing tables: "Unpaid dues", "Missing officer reports", "Unpaid dues and missing officer reports", or "Neither unpaid dues nor missing officer report on July 1". NEVER say "Both issues", "cohort", or "Termination cohort" to users; say "Issue on July 1" and use issueOnJuly1. Prefer this over at_risk_only when asking about terminations since July 1. Mirrors REST /api/v1/compliance/baseline-outcomes.',
        annotations: createAnnotations('Club Outcomes Since July 1'),
        inputSchema: {
            type: 'object',
            properties: {
                outcome: {
                    type: 'string',
                    enum: ['terminated', 'resolved', 'still_open'],
                    description: 'Outcome since July 1. Default "terminated" (no longer active, any reason).'
                },
                cohort: {
                    type: 'string',
                    enum: ['arrears', 'missing_officers', 'both', 'other'],
                    description: 'Optional source filter: arrears, missing_officers, both (dues and officers), or other (no July 1 arrears/officer issue)'
                },
                district: {
                    type: 'string',
                    description: 'Optional district number (supports comma-separated multi-district)'
                },
                zone: {
                    type: 'string',
                    description: 'Optional zone filter (e.g. "5", "Zone 5", "4,5", "South Asia")'
                },
                country: {
                    type: 'string',
                    enum: ['India', 'Nepal', 'Sri Lanka'],
                    description: 'Optional country filter'
                },
                base: {
                    type: 'string',
                    enum: ['Community', 'University'],
                    description: 'Optional club base filter'
                },
                dedupe: {
                    type: 'boolean',
                    description: 'When outcome=terminated, dedupe by club id and set issueOnJuly1 to Unpaid dues / Missing officer reports / Unpaid dues and missing officer reports / Neither unpaid dues nor missing officer report on July 1 (default true)'
                },
                limit: {
                    type: 'integer',
                    description: 'Page size (1-500, default 25)'
                },
                offset: {
                    type: 'integer',
                    description: 'Pagination offset (default 0)'
                }
            }
        },
        outputSchema: {
            type: 'object',
            properties: {
                baselineDate: { type: 'string' },
                dataAsOf: { type: 'string' },
                note: { type: 'string' },
                totals: { type: 'object' },
                total: { type: 'integer' },
                clubs: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            id: { type: 'string', description: 'Rotary Club ID (same as clubId)' },
                            clubId: { type: 'string', description: 'Rotary Club ID. Always show this column to users in terminated/outcome tables.' },
                            name: { type: 'string' },
                            district: { type: 'string' },
                            zone: { type: 'string' },
                            base: { type: 'string' },
                            clubType: { type: 'string', description: 'Community or University (same as base; prefer this label with users)' },
                            cohort: { type: 'string', description: 'Machine code: arrears | missing_officers | both | other. Prefer issueOnJuly1 for users.' },
                            cohortLabel: { type: 'string', description: 'Same text as issueOnJuly1' },
                            issueOnJuly1: {
                                type: 'string',
                                description: 'User-facing Issue on July 1: Unpaid dues | Missing officer reports | Unpaid dues and missing officer reports | Neither unpaid dues nor missing officer report on July 1'
                            },
                            outcome: { type: 'string' },
                            previousMembers: { type: 'integer', description: 'Members as of July 1 when known' },
                            membersOnJuly1: { type: 'integer', description: 'Same as previousMembers; prefer this label with users' },
                            outstandingINR: { type: 'number' },
                            outstandingUSD: { type: 'number' }
                        }
                    }
                },
                pagination: { type: 'object' }
            }
        }
    },
    {
        name: 'get_interact_analytics',
        title: 'Interact Club Analytics & Demographics',
        description: 'Get Interact club statistics for South Asia (Zone45678 scope), including clubs sponsored by Rotaract. Returns overview totals, zone-level and district-level breakdowns with growth trends, and Rotaract sponsor lists. Live counts are in the overview and total fields. Use this to understand youth service extension reach and Interact sponsorship patterns. Filter by district, zone, country (India/Nepal/Sri Lanka), or base (Community/University of the sponsoring Rotaract club). For Rotary clubs that have NOT sponsored any Interact club yet, use find_rotary_opportunities with opportunityType="no_interact". For worldwide Interact figures, use get_worldwide_rankings with type="interact".',
        annotations: createAnnotations('Interact Club Analytics & Demographics'),
        inputSchema: {
            type: 'object',
            properties: {
                district: {
                    type: 'string',
                    description: 'Optional district number filter'
                },
                zone: {
                    type: 'string',
                    description: 'Optional zone filter'
                },
                country: {
                    type: 'string',
                    enum: ['India', 'Nepal', 'Sri Lanka'],
                    description: 'Optional country filter (India, Nepal, or Sri Lanka)'
                },
                base: {
                    type: 'string',
                    enum: ['Community', 'University'],
                    description: 'Optional sponsoring Rotaract club base filter'
                }
            }
        },
        outputSchema: {
            type: 'object',
            properties: {
                totalInteractClubs: { type: 'integer' },
                suspendedInteractClubs: { type: 'integer' },
                rotaractWithInteract: { type: 'integer' },
                sponsoredClubs: { type: 'array' },
                districtData: { type: 'array' },
                overview: { type: 'object' },
                rotaractSponsors: { type: 'array', description: 'Canonical Rotaract sponsor list' },
                sponsoredClubs: { type: 'array', description: 'Deprecated alias of rotaractSponsors' },
                districts: { type: 'array', description: 'Canonical district breakdown' },
                districtData: { type: 'array', description: 'Deprecated alias of districts' }
            }
        }
    },
    {
        name: 'find_rotary_opportunities',
        title: 'Rotary Club Sponsorship Opportunities',
        description: 'Identify Rotary clubs in South Asia (Zone45678 districts only) that have NOT yet sponsored a Rotaract or Interact club - strategic youth extension targets. opportunityType: "no_rotaract" or "no_interact". Filter by district or zone. Sort by district (default, asc), name, zone, or members. Live count is in the response total field. Use this to build outreach plans for DRRs and DRCs. Use get_district_insights to see how many Rotary clubs exist in a district for context.',
        annotations: createAnnotations('Rotary Club Sponsorship Opportunities'),
        inputSchema: {
            type: 'object',
            properties: {
                opportunityType: {
                    type: 'string',
                    enum: ['no_rotaract', 'no_interact'],
                    description: 'Type of extension opportunity: "no_rotaract" or "no_interact" (default "no_rotaract")'
                },
                district: {
                    type: 'string',
                    description: 'Optional district number filter (e.g. "3000")'
                },
                zone: {
                    type: 'string',
                    description: 'Optional zone filter (e.g. "5" or "Zone 5")'
                },
                sortBy: {
                    type: 'string',
                    enum: ['district', 'name', 'zone', 'members'],
                    description: 'Sort field (default "district")'
                },
                sortOrder: {
                    type: 'string',
                    enum: ['asc', 'desc'],
                    description: 'Sort order: "asc" (default) or "desc"'
                },
                limit: {
                    type: 'integer',
                    description: 'Number of records to return (1-100, default 25)'
                },
                offset: {
                    type: 'integer',
                    description: 'Number of records to skip (default 0)'
                }
            }
        },
        outputSchema: {
            type: 'object',
            properties: {
                opportunityType: { type: 'string' },
                total: { type: 'integer' },
                clubs: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            id: { type: 'string' },
                            name: { type: 'string' },
                            district: { type: 'string' },
                            zone: { type: 'string' }
                        }
                    }
                }
            }
        }
    },
    {
        name: 'get_foundation_giving',
        title: 'The Rotary Foundation Giving',
        description: 'Get The Rotary Foundation (TRF) contribution data from Rotaract clubs in South Asia. Breaks down giving into Annual Fund, PolioPlus, and Other designations per club. Filter by district, zone, country (India/Nepal/Sri Lanka), or base (Community/University). Sort by total (default, highest first), annual, polio, or name. Live donor count is in the response total field. NOTE: This is Rotaract-to-TRF giving only, not Rotary club giving. Use get_leaderboards with category="trf_giving" for a quick pre-ranked list.',
        annotations: createAnnotations('The Rotary Foundation Giving'),
        inputSchema: {
            type: 'object',
            properties: {
                district: {
                    type: 'string',
                    description: 'Optional district number filter'
                },
                zone: {
                    type: 'string',
                    description: 'Optional zone filter'
                },
                country: {
                    type: 'string',
                    enum: ['India', 'Nepal', 'Sri Lanka'],
                    description: 'Optional country filter (India, Nepal, or Sri Lanka)'
                },
                base: {
                    type: 'string',
                    enum: ['Community', 'University'],
                    description: 'Optional club base filter'
                },
                sortBy: {
                    type: 'string',
                    enum: ['total', 'annual', 'polio', 'name'],
                    description: 'Sort field (default "total")'
                },
                sortOrder: {
                    type: 'string',
                    enum: ['asc', 'desc'],
                    description: 'Sort order (default "desc")'
                },
                limit: {
                    type: 'integer',
                    description: 'Maximum records to return (1-100, default 25). Values above 100 are capped; use offset to paginate.'
                },
                offset: {
                    type: 'integer',
                    description: 'Offset for pagination'
                }
            }
        },
        outputSchema: {
            type: 'object',
            properties: {
                total: { type: 'integer', description: 'Total matching donor clubs' },
                totalClubs: { type: 'integer', description: 'Alias of total' },
                clubs: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            id: { type: 'string' },
                            name: { type: 'string' },
                            district: { type: 'string' },
                            zone: { type: 'string' },
                            country: { type: 'string' },
                            base: { type: 'string' },
                            totalContributionsUSD: { type: 'number' },
                            annualFundUSD: { type: 'number' },
                            polioPlusUSD: { type: 'number' }
                        }
                    }
                }
            }
        }
    },
    {
        name: 'get_worldwide_rankings',
        title: 'Worldwide Growth & Benchmarks',
        description: 'Get global Rotaract statistics across worldwide districts, countries, and clubs. Default type is "summary" (overall totals only). Use type="clubs" for worldwide club leaderboards, "district" for district rankings (default sort: member_growth_pct), "country" for country rankings, "interact" for worldwide Interact stats (districts paginated; zones returned in full), or "new_clubs" for new charter trends. Filter by district/zone/region/country as supported. For one district global rank use type="district" with district set (ranks are computed on the full set before filtering). List limits: default 25, max 500 (paginate with offset when capped). Each club result includes worldwideRank and baseRank. Each district result includes worldwideRank and southAsiaRank (null outside South Asia).',
        annotations: createAnnotations('Worldwide Growth & Benchmarks'),
        inputSchema: {
            type: 'object',
            properties: {
                type: {
                    type: 'string',
                    enum: ['all', 'summary', 'country', 'district', 'interact', 'new_clubs', 'clubs'],
                    description: 'Focus area: "clubs" (worldwide club leaderboards), "summary" (overall totals), "country" (country rankings), "district" (district rankings), "interact" (Interact stats), "new_clubs" (new charter trends), or "all" (full dataset)'
                },
                base: {
                    type: 'string',
                    enum: ['all', 'community', 'university'],
                    description: 'Filter clubs by base type: "all" (default), "community", or "university"'
                },
                country: {
                    type: 'string',
                    description: 'Filter country name (e.g. "India", "United States", "Sri Lanka", "Uganda")'
                },
                district: {
                    type: 'string',
                    description: 'Filter by district number (e.g. "3000", "3233")'
                },
                zone: {
                    type: 'string',
                    description: 'Filter by Rotary Zone (e.g. "6", "4", "4,5,6,7", or "South Asia")'
                },
                region: {
                    type: 'string',
                    description: 'Geographic region filter: "south_asia" (Zones 4, 5, 6, 7), "southeast_asia" (Zones 9, 10), "pacific" (Zone 8), "europe", "north_america", "latin_america", or "worldwide" (default)'
                },
                sortBy: {
                    type: 'string',
                    enum: ['members', 'name', 'district', 'member_growth_pct', 'member_growth_abs', 'clubs', 'club_growth_pct', 'club_growth_abs'],
                    description: 'Sort rankings by field: "members" (default for clubs, total size), "member_growth_pct" (highest growth %, default for districts), "member_growth_abs" (net new members), "clubs" (active clubs), "name", or "district"'
                },
                sortOrder: {
                    type: 'string',
                    enum: ['desc', 'asc'],
                    description: 'Sort order: "desc" (default, highest first) or "asc"'
                },
                minMembers: {
                    type: 'integer',
                    description: 'Minimum reported members to include in district or club rankings'
                },
                limit: {
                    type: 'integer',
                    description: 'Limit number of results returned (1-500, default 25). Values above 500 are capped; use offset to paginate. For type=interact, limit applies to districts only (zones always returned in full).'
                },
                offset: {
                    type: 'integer',
                    description: 'Number of results to skip for pagination (default 0)'
                }
            }
        },
        outputSchema: {
            type: 'object',
            properties: {
                type: { type: 'string' },
                sortBy: { type: 'string' },
                sortOrder: { type: 'string' },
                total: { type: 'integer' },
                count: { type: 'integer' },
                clubs: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            rank: { type: 'integer' },
                            worldwideRank: { type: 'integer', description: 'Global rank across worldwide clubs' },
                            baseRank: { type: 'integer', description: 'Rank within club base type' },
                            clubId: { type: 'string' },
                            clubName: { type: 'string' },
                            district: { type: 'string' },
                            country: { type: 'string' },
                            base: { type: 'string' },
                            status: { type: 'string' },
                            members: { type: 'integer' },
                            reportedTerm: { type: 'string' },
                            sponsorClubs: { type: 'string' }
                        }
                    }
                },
                districts: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            rank: { type: 'integer' },
                            worldwideRank: { type: 'integer', description: 'Global rank across worldwide districts' },
                            southAsiaRank: { type: 'integer', description: 'Rank among South Asian districts (or null if outside)' },
                            district: { type: 'string' },
                            zone: { type: 'integer' },
                            region: { type: 'string' },
                            isSouthAsia: { type: 'boolean' },
                            country: { type: 'string' },
                            activeClubs: { type: 'integer' },
                            suspendedClubs: { type: 'integer' },
                            totalMembers: { type: 'integer' },
                            clubsGrowthAbs: { type: 'number' },
                            membersGrowthAbs: { type: 'number' },
                            clubsGrowthPct: { type: 'number' },
                            membersGrowthPct: { type: 'number' }
                        }
                    }
                },
                countries: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            rank: { type: 'integer' },
                            country: { type: 'string' },
                            activeClubs: { type: 'integer' },
                            suspendedClubs: { type: 'integer' },
                            totalMembers: { type: 'integer' },
                            clubsGrowthAbs: { type: 'number' },
                            membersGrowthAbs: { type: 'number' },
                            clubsGrowthPct: { type: 'number' },
                            membersGrowthPct: { type: 'number' }
                        }
                    }
                }
            }
        }
    }
];

export const MCP_RESOURCES = [
    {
        uri: 'rotaract://summary',
        name: 'South Asia Overview',
        description: 'South Asia overview metrics across Zones 4, 5, 6, and 7, including terminated/resolved counts since July 1',
        mimeType: 'application/json'
    },
    {
        uri: 'rotaract://baseline-outcomes',
        name: 'Terminated Clubs Since July 1',
        description: 'First page of clubs terminated since July 1 (any reason). Each club has issueOnJuly1: Unpaid dues / Missing officer reports / Unpaid dues and missing officer reports / Neither unpaid dues nor missing officer report on July 1. Paginate via list_baseline_outcomes. Termination is not resolution.',
        mimeType: 'application/json'
    },
    {
        uri: 'rotaract://leaderboards',
        name: 'South Asia Top Rankings & Leaderboards',
        description: 'Leaderboards for largest clubs, fastest growers since July 1, top TRF donors, highest arrears, and top districts',
        mimeType: 'application/json'
    },
    {
        uri: 'rotaract://new-clubs',
        name: 'Newly Chartered Clubs',
        description: 'Newly chartered clubs in South Asia with charter dates and sponsor clubs',
        mimeType: 'application/json'
    },
    {
        uri: 'rotaract://interact',
        name: 'Interact Analytics & Rotaract Sponsorships',
        description: 'Overview of Interact clubs and clubs sponsored by Rotaract clubs in South Asia',
        mimeType: 'application/json'
    },
    {
        uri: 'rotaract://worldwide',
        name: 'Worldwide Statistics & Country Standings',
        description: 'Global statistics, country growth leaderboards, and district rankings across the world',
        mimeType: 'application/json'
    },
    {
        uri: 'rotaract://zones',
        name: 'All 4 RI Zones',
        description: 'Zone metrics and district lists for Zones 4, 5, 6, and 7',
        mimeType: 'application/json'
    },
    {
        uri: 'rotaract://districts',
        name: 'Districts Summary',
        description: 'Districts across South Asia with key metrics and leadership contacts',
        mimeType: 'application/json'
    },
    {
        uri: 'rotaract://dual-risk',
        name: 'Clubs with Unpaid Dues and Missing Officer Reports',
        description: 'First page (limit 100) of currently active Rotaract clubs with both unpaid dues and missing officer reports. When hasMore is true, paginate via find_dual_risk_clubs with offset. For clubs terminated since July 1 use rotaract://baseline-outcomes or list_baseline_outcomes.',
        mimeType: 'application/json'
    }
];

export const MCP_PROMPTS = [
    {
        name: 'club_rankings_dossier',
        description: 'Generate an executive rankings briefing comparing top clubs, largest clubs, growth leaders, and giving leaders for a district or zone',
        arguments: [
            {
                name: 'district',
                description: 'Rotary district number (e.g. "3000")',
                required: false
            },
            {
                name: 'zone',
                description: 'RI Zone identifier (e.g. "Zone 5")',
                required: false
            }
        ]
    },
    {
        name: 'audit_district_compliance',
        description: 'Compliance audit for a Rotary district covering current risks plus terminated/resolved outcomes since July 1',
        arguments: [
            {
                name: 'district',
                description: 'Rotary district number (e.g. "3000")',
                required: true
            }
        ]
    },
    {
        name: 'sponsorship_opportunity_report',
        description: 'Strategic report identifying Rotary clubs without Rotaract or Interact sponsorship in a district',
        arguments: [
            {
                name: 'district',
                description: 'Rotary district number (e.g. "3000")',
                required: true
            }
        ]
    },
    {
        name: 'zone_performance_comparison',
        description: 'Compare membership, clubs, and TRF giving trends across South Asian zones',
        arguments: [
            {
                name: 'zone',
                description: 'RI Zone identifier (e.g. "5")',
                required: false
            }
        ]
    }
];

const TOOL_HANDLERS = {
    get_summary: async (args) => {
        try {
            const summary = await getSummary(args.zone);
            if (!summary) {
                if (args.zone) {
                    const rawZone = String(args.zone).replace(/[^0-9]/g, '');
                    const isOutsideSouthAsia = rawZone && !['4', '5', '6', '7'].includes(rawZone);
                    if (isOutsideSouthAsia) {
                        return formatError(`Zone '${args.zone}' is outside the South Asia MDIO region (supported South Asia zones: Zone 4, Zone 5, Zone 6, Zone 7). For international and worldwide zone growth benchmarks, use get_worldwide_rankings(zone: "${args.zone}").`);
                    }
                    return formatError(`Zone "${args.zone}" not found. Valid South Asia zones: 4, 5, 6, 7.`);
                }
                return formatError('Summary analytics data currently unavailable.');
            }
            const overall = summary.overall || summary.stats || {};
            return formatResponse({
                totalClubs: overall.totalClubs,
                totalMembers: overall.totalMembers,
                ...summary,
                zones: summary.zonesSummary || []
            });
        } catch (err) {
            return formatError(`Summary analytics unavailable: ${err?.message || 'unexpected error'}.`);
        }
    },

    get_leaderboards: async (args) => {
        const category = args.category || args.type || args.leaderboard || 'all';
        const result = await getLeaderboards({
            category,
            district: args.district,
            zone: args.zone,
            base: args.base,
            country: args.country,
            scope: args.scope,
            limit: args.limit,
            offset: args.offset
        });
        return formatResponse(result);
    },

    get_districts: async (args) => {
        const result = await getDistricts({
            zone: args.zone,
            sortBy: args.sortBy,
            sortOrder: args.sortOrder,
            country: args.country
        });
        const enhancedDistricts = result.map(d => ({
            ...d,
            clubs: d.totalClubs ?? d.clubs,
            drr: d.leadership?.drr || '',
            dg: d.leadership?.dg || '',
            drc: d.leadership?.drc || '',
            leadership: d.leadership ? {
                dg: d.leadership.dg || '',
                drr: d.leadership.drr || '',
                drc: d.leadership.drc || ''
            } : { dg: '', drr: '', drc: '' }
        }));
        const count = enhancedDistricts.length;
        return formatResponse({
            count,
            total: count,
            districts: enhancedDistricts
        });
    },

    search_clubs: async (args) => {
        const result = await searchClubs({
            query: args.query || args.q,
            district: args.district,
            zone: args.zone,
            country: args.country,
            base: args.base,
            sponsorsInteract: args.sponsorsInteract ?? args.sponsors_interact,
            sortBy: args.sortBy,
            sortOrder: args.sortOrder,
            minMembers: args.minMembers,
            maxMembers: args.maxMembers,
            minOutstanding: args.minOutstanding,
            maxOutstanding: args.maxOutstanding,
            isArrears: args.isArrears ?? args.is_arrears,
            isAtRisk: args.isAtRisk ?? args.is_at_risk,
            isNoOfficers: args.isNoOfficers ?? args.is_no_officers,
            isDualRisk: args.isDualRisk ?? args.is_dual_risk,
            isNewClub: args.isNewClub ?? args.is_new_club,
            limit: args.limit,
            offset: args.offset
        });
        return formatResponse(result);
    },

    get_new_clubs: async (args) => {
        const result = await getNewClubsList({
            district: args.district,
            zone: args.zone,
            country: args.country,
            base: args.base,
            sortBy: args.sortBy,
            sortOrder: args.sortOrder,
            limit: args.limit,
            offset: args.offset
        });
        return formatResponse(result);
    },

    get_club_profile: async (args) => {
        const clubId = args.clubId || args.club_id || args.clubName || args.club_name || args.name || args.id || args.query || args.q || args.club;
        if (!clubId) {
            return formatError('Missing required parameter: "clubId" (or club name).');
        }
        const profile = await getClubProfile(clubId);
        if (!profile) {
            return formatError(`Club '${clubId}' not found among active South Asia clubs or clubs terminated since July 1. Use search_clubs(query: "${clubId}") for active clubs, or list_baseline_outcomes(outcome: "terminated") for clubs that are no longer active.`);
        }
        return formatResponse(profile);
    },

    get_district_insights: async (args) => {
        const district = args.district || args.districtId || args.id;
        if (!district) {
            return formatError('Missing required parameter: "district" (e.g. "3000").');
        }
        const details = await getDistrictDetails(district);
        if (!details) {
            return formatError(`District '${district}' not found in South Asia (Zones 4, 5, 6, 7). For global district growth rankings, use get_worldwide_rankings(type: "district"). Use get_districts to list all 44 South Asian districts.`);
        }
        return formatResponse(details);
    },

    get_zone_summary: async (args) => {
        const zone = args.zone || args.zoneId;
        if (!zone) {
            return formatError('Missing required parameter: "zone" (e.g. "5" or "Zone 5").');
        }
        const details = await getZoneDetails(zone);
        if (!details) {
            const rawZone = String(zone).replace(/[^0-9]/g, '');
            const isOutsideSouthAsia = rawZone && !['4', '5', '6', '7'].includes(rawZone);
            if (isOutsideSouthAsia) {
                return formatError(`Zone '${zone}' is outside the South Asia MDIO region (supported South Asia zones: Zone 4, Zone 5, Zone 6, Zone 7). For international and worldwide zone growth benchmarks, use get_worldwide_rankings(zone: "${zone}").`);
            }
            return formatError(`Zone '${zone}' not found. Supported South Asia zones: Zone 4, Zone 5, Zone 6, Zone 7.`);
        }
        return formatResponse(details);
    },

    find_compliance_risks: async (args) => {
        // Canonical arg is riskType; accept type / risk_type aliases (REST-style callers).
        const riskType = String(args.riskType || args.risk_type || args.type || 'arrears').toLowerCase().trim();
        const baselineOutcomes = new Set(['terminated', 'resolved', 'still_open']);
        if (baselineOutcomes.has(riskType)) {
            const result = await getBaselineComplianceOutcomes({
                outcome: riskType,
                cohort: args.cohort || '',
                district: args.district,
                zone: args.zone,
                base: args.base,
                country: args.country,
                limit: args.limit,
                offset: args.offset,
                dedupeTerminated: riskType === 'terminated' && args.dedupe !== false
            });
            return formatResponse({
                riskType,
                ...result,
                clubs: result.clubs,
                total: result.total
            });
        }
        if (riskType === 'dual_risk' || riskType === 'both') {
            const result = await getDualRiskList({
                district: args.district,
                zone: args.zone,
                base: args.base,
                country: args.country,
                minOutstanding: args.minOutstanding,
                maxOutstanding: args.maxOutstanding,
                sortBy: args.sortBy || args.sort_by,
                sortOrder: args.sortOrder || args.sort_order,
                limit: args.limit,
                offset: args.offset
            });
            return formatResponse(await attachBaselineOutcomes(result, args));
        }
        if (riskType === 'missing_officers') {
            const result = await getMissingOfficersList({
                district: args.district,
                zone: args.zone,
                base: args.base,
                country: args.country,
                lastReportedBefore: args.lastReportedBefore || args.last_reported_before,
                sortBy: args.sortBy || args.sort_by || 'name',
                sortOrder: args.sortOrder || args.sort_order || 'asc',
                limit: args.limit,
                offset: args.offset
            });
            return formatResponse(await attachBaselineOutcomes(result, args, 'missing_officers'));
        }
        const result = await getArrearsList({
            district: args.district,
            zone: args.zone,
            base: args.base,
            country: args.country,
            atRiskOnly: riskType === 'at_risk_only' || args.atRiskOnly || args.at_risk_only,
            minOutstanding: args.minOutstanding,
            maxOutstanding: args.maxOutstanding,
            sortBy: args.sortBy || args.sort_by,
            sortOrder: args.sortOrder || args.sort_order,
            limit: args.limit,
            offset: args.offset
        });
        return formatResponse(await attachBaselineOutcomes(result, args, 'arrears'));
    },

    list_baseline_outcomes: async (args) => {
        const outcome = String(args.outcome || 'terminated').toLowerCase().trim();
        const valid = new Set(['terminated', 'resolved', 'still_open']);
        if (!valid.has(outcome)) {
            return formatError(`Invalid outcome "${args.outcome}". Valid values: terminated, resolved, still_open.`);
        }
        const dedupe = args.dedupe === undefined || args.dedupe === null
            ? outcome === 'terminated'
            : Boolean(args.dedupe);
        const result = await getBaselineComplianceOutcomes({
            outcome,
            cohort: args.cohort || '',
            district: args.district,
            zone: args.zone,
            base: args.base,
            country: args.country,
            limit: args.limit,
            offset: args.offset,
            dedupeTerminated: dedupe && outcome === 'terminated',
            maxLimit: 500
        });
        return formatResponse(result);
    },

    find_dual_risk_clubs: async (args) => {
        const result = await getDualRiskList({
            district: args.district,
            zone: args.zone,
            base: args.base,
            country: args.country,
            minOutstanding: args.minOutstanding,
            sortBy: args.sortBy || args.sort_by,
            sortOrder: args.sortOrder || args.sort_order,
            limit: args.limit,
            offset: args.offset
        });
        return formatResponse(await attachBaselineOutcomes(result, args));
    },

    get_interact_analytics: async (args) => {
        const result = await getInteractAnalytics({
            district: args.district,
            zone: args.zone,
            country: args.country,
            base: args.base
        });
        return formatResponse(result);
    },

    find_rotary_opportunities: async (args) => {
        // Canonical arg is opportunityType; accept type / opportunity_type aliases
        // so agents mirroring REST ?type= do not silently get no_rotaract defaults.
        const requestedOpp = args.opportunityType || args.opportunity_type || args.type || 'no_rotaract';
        const oppType = String(requestedOpp).toLowerCase().trim();
        if (oppType !== 'no_rotaract' && oppType !== 'no_interact') {
            return formatError(
                `Invalid opportunityType "${requestedOpp}". Valid values: no_rotaract, no_interact.`
            );
        }
        const result = await getRotaryOpportunityList({
            opportunityType: oppType,
            district: args.district,
            zone: args.zone,
            sortBy: args.sortBy,
            sortOrder: args.sortOrder,
            limit: args.limit,
            offset: args.offset
        });
        return formatResponse(result);
    },

    get_foundation_giving: async (args) => {
        const result = await getTRFList({
            district: args.district,
            zone: args.zone,
            country: args.country,
            base: args.base,
            sortBy: args.sortBy,
            sortOrder: args.sortOrder,
            limit: args.limit,
            offset: args.offset
        });
        return formatResponse({
            ...result,
            totalClubs: result.total ?? result.contributions?.length ?? 0,
            clubs: result.contributions || result.data || []
        });
    },

    get_worldwide_rankings: async (args) => {
        const requestedType = args.type || 'summary';
        const resolvedType = resolveWorldwideType(requestedType);
        if (!resolvedType.ok) {
            return formatError(resolvedType.error);
        }
        const type = resolvedType.type;
        const defaultLimit = (type === 'summary' || type === 'all') ? undefined : 25;
        const limit = args.limit !== undefined ? args.limit : defaultLimit;
        const result = await getWorldwideStats({
            type,
            country: args.country,
            district: args.district,
            zone: args.zone,
            region: args.region,
            base: args.base,
            sortBy: args.sortBy,
            sortOrder: args.sortOrder,
            minMembers: args.minMembers,
            limit,
            offset: args.offset
        });
        if (!result) {
            return formatError('Worldwide analytics data currently unavailable.');
        }
        if (result.error) {
            if (Array.isArray(result.validTypes)) {
                return formatError(result.error);
            }
            // Keep structured empty payload (total/districts/scope) so agents can paginate/filter honestly
            return { ...formatResponse(result), isError: true };
        }
        return formatResponse(result);
    }
};

export async function executeTool(name, args = {}, options = {}) {
    const start = Date.now();
    const handler = TOOL_HANDLERS[name];
    if (!handler) {
        const errorResult = formatError(`Unknown tool: ${name}`);
        logMcpToolCall({
            tool: name,
            args,
            durationMs: Date.now() - start,
            success: false,
            error: `Unknown tool: ${name}`,
            source: options.source || 'mcp',
            userAgent: options.userAgent || 'unknown',
            ip: options.ip || 'unknown',
            sessionId: options.sessionId || null,
            requestId: options.requestId || null,
            protocolVersion: options.protocolVersion || null,
            protocolEra: options.protocolEra || null,
            resultType: options.resultType || null,
        });
        return errorResult;
    }

    try {
        const result = await handler(args);
        const durationMs = Date.now() - start;
        const isError = Boolean(result?.isError);
        let resultCount = null;
        let totalMatches = null;

        if (isError) {
            resultCount = 0;
            totalMatches = 0;
        } else {
            const parsed = result?.structuredContent ?? (() => {
                try {
                    return result?.content?.[0]?.text ? JSON.parse(result.content[0].text) : null;
                } catch {
                    return null;
                }
            })();

            if (parsed && typeof parsed === 'object') {
                if (typeof parsed.total === 'number') totalMatches = parsed.total;
                else if (typeof parsed.pagination?.total === 'number') totalMatches = parsed.pagination.total;

                // resultCount = returned slice length only (never domain KPIs like totalClubs)
                if (Array.isArray(parsed.data)) resultCount = parsed.data.length;
                else if (Array.isArray(parsed.clubs)) resultCount = parsed.clubs.length;
                else if (Array.isArray(parsed.contributions)) resultCount = parsed.contributions.length;
                else if (Array.isArray(parsed.districts)) resultCount = parsed.districts.length;
                else if (Array.isArray(parsed.zones)) resultCount = parsed.zones.length;
                else if (Array.isArray(parsed)) resultCount = parsed.length;
                else if (typeof parsed.count === 'number') resultCount = parsed.count;
                else if (parsed.district || parsed.zone || parsed.id || parsed.clubId) resultCount = 1;
                // Aggregate objects (summaries, profiles without entity id) leave resultCount null
            }
        }

        logMcpToolCall({
            tool: name,
            args,
            durationMs,
            success: !isError,
            error: isError ? result?.content?.[0]?.text : null,
            source: options.source || 'mcp',
            resultCount,
            totalMatches,
            userAgent: options.userAgent || 'unknown',
            ip: options.ip || 'unknown',
            sessionId: options.sessionId || null,
            requestId: options.requestId || null,
            protocolVersion: options.protocolVersion || null,
            protocolEra: options.protocolEra || null,
            resultType: options.resultType || (options.protocolEra === 'modern' ? 'complete' : null),
        });
        return result;
    } catch (error) {
        const durationMs = Date.now() - start;
        logMcpToolCall({
            tool: name,
            args,
            durationMs,
            success: false,
            error: error.message,
            source: options.source || 'mcp',
            userAgent: options.userAgent || 'unknown',
            ip: options.ip || 'unknown',
            sessionId: options.sessionId || null,
            requestId: options.requestId || null,
            protocolVersion: options.protocolVersion || null,
            protocolEra: options.protocolEra || null,
            resultType: options.resultType || (options.protocolEra === 'modern' ? 'complete' : null),
        });
        throw error;
    }
}

export async function readResource(uri) {
    switch (uri) {
        case 'rotaract://summary': {
            const summary = await getSummary();
            return {
                contents: [{
                    uri,
                    mimeType: 'application/json',
                    text: JSON.stringify(summary, null, 2)
                }]
            };
        }
        case 'rotaract://leaderboards': {
            const leaderboards = await getLeaderboards({ category: 'all', limit: 10 });
            return {
                contents: [{
                    uri,
                    mimeType: 'application/json',
                    text: JSON.stringify(leaderboards, null, 2)
                }]
            };
        }
        case 'rotaract://new-clubs': {
            const newClubs = await getNewClubsList({ limit: 200 });
            return {
                contents: [{
                    uri,
                    mimeType: 'application/json',
                    text: JSON.stringify(newClubs, null, 2)
                }]
            };
        }
        case 'rotaract://interact': {
            const interact = await getInteractAnalytics();
            return {
                contents: [{
                    uri,
                    mimeType: 'application/json',
                    text: JSON.stringify(interact, null, 2)
                }]
            };
        }
        case 'rotaract://worldwide': {
            const worldwide = await getWorldwideStats({ type: 'summary' });
            return {
                contents: [{
                    uri,
                    mimeType: 'application/json',
                    text: JSON.stringify(worldwide, null, 2)
                }]
            };
        }
        case 'rotaract://zones': {
            const zones = await getZones();
            return {
                contents: [{
                    uri,
                    mimeType: 'application/json',
                    text: JSON.stringify(zones, null, 2)
                }]
            };
        }
        case 'rotaract://districts': {
            const districts = await getDistricts();
            return {
                contents: [{
                    uri,
                    mimeType: 'application/json',
                    text: JSON.stringify(districts, null, 2)
                }]
            };
        }
        case 'rotaract://baseline-outcomes': {
            const baseline = await getBaselineComplianceOutcomes({
                outcome: 'terminated',
                dedupeTerminated: true,
                limit: 100,
                offset: 0,
                maxLimit: 500
            });
            return {
                contents: [{
                    uri,
                    mimeType: 'application/json',
                    text: JSON.stringify(baseline, null, 2)
                }]
            };
        }
        case 'rotaract://dual-risk': {
            const dualRisk = await getDualRiskList({ limit: 100, offset: 0 });
            return {
                contents: [{
                    uri,
                    mimeType: 'application/json',
                    text: JSON.stringify({
                        ...dualRisk,
                        note: 'First page only (limit 100). Use find_dual_risk_clubs with offset to paginate when hasMore is true.'
                    }, null, 2)
                }]
            };
        }
        default:
            throw new Error(`Resource with URI '${uri}' not found.`);
    }
}

export async function getPrompt(name, args = {}) {
    switch (name) {
        case 'club_rankings_dossier': {
            const district = args.district || '';
            const zone = args.zone || '';
            const targetScope = district ? `District ${district}` : (zone ? `Zone ${zone}` : 'South Asia (All Zones)');
            const scopeArg = district ? `district='${district}'` : (zone ? `zone='${zone}'` : '');
            const sep = scopeArg ? `, ${scopeArg}` : '';

            return {
                description: `Executive leaderboard briefing for ${targetScope}`,
                messages: [
                    {
                        role: 'user',
                        content: {
                            type: 'text',
                            text: `[System Context: Rotaract South Asia Analytics Domain]\nYou are an executive analytics specialist for Rotary International Zones 4, 5, 6, and 7 (covering Rotary districts and Rotaract clubs across India, Nepal, and Sri Lanka). Execute the requested multi-step analytical tool chain to compile a verified executive rankings dossier.`
                        }
                    },
                    {
                        role: 'user',
                        content: {
                            type: 'text',
                            text: `Generate an executive leaderboard and rankings briefing for ${targetScope}.

Execute this ordered tool chain:
1. get_leaderboards(category='largest_clubs'${sep}, limit=5)
2. get_leaderboards(category='clubs_by_member_growth'${sep}, limit=5)
3. get_leaderboards(category='trf_giving'${sep}, limit=5)
4. get_leaderboards(category='highest_arrears'${sep}, limit=5)
5. get_leaderboards(category='new_clubs'${sep}, limit=5)

Output format:
- Executive summary of key metrics for ${targetScope}
- 5 formatted markdown tables (Largest Clubs, Fastest Membership Growth since July 1, Top Foundation Contributors, Largest Unpaid Dues Balances, Newly Chartered Clubs)
- Practical recommendations for regional and district leadership. Use "July 1", "terminated / no longer active", and "unpaid dues" in user-facing wording.`
                        }
                    }
                ]
            };
        }
        case 'audit_district_compliance': {
            if (!args.district) {
                throw new Error('Missing required prompt argument: "district"');
            }
            const district = args.district;
            return {
                description: `Conduct a thorough compliance audit for District ${district}`,
                messages: [
                    {
                        role: 'user',
                        content: {
                            type: 'text',
                            text: `[System Context: Rotaract South Asia Compliance Audit]\nYou are a senior compliance officer for Rotary International South Asia MDIO. Conduct a rigorous, multi-tiered compliance audit for the specified district by chaining dedicated compliance tools in sequence. Ground all findings in precise club-level financial and officer reporting records.`
                        }
                    },
                    {
                        role: 'user',
                        content: {
                            type: 'text',
                            text: `Perform a detailed compliance audit for Rotary District ${district}.

Execute this ordered tool chain:
1. get_district_insights(district='${district}') - verify total clubs, membership, baselineCompliance, and overall health
2. find_dual_risk_clubs(district='${district}') - isolate LIVE highest-priority clubs with BOTH arrears and missing officers
3. find_compliance_risks(riskType='at_risk_only', district='${district}') - LIVE clubs with dues >= $75 USD
4. find_compliance_risks(riskType='missing_officers', district='${district}') - LIVE missing officer reporting
5. list_baseline_outcomes(outcome='terminated', district='${district}') - clubs terminated since July 1 for any reason (termination is NOT resolution)
6. list_baseline_outcomes(outcome='resolved', district='${district}') - clubs that cleared the issue while remaining active

Output format:
- District dues and officer-reporting scorecard (current unpaid dues, at-risk count, missing officer reports, terminated vs resolved since July 1)
- Clubs with unpaid dues and missing officer reports (club IDs and unpaid amounts)
- Clubs currently at risk of termination (US$75 or more in unpaid dues)
- Outcomes since July 1 table (terminated vs resolved; do not treat termination as improvement)
- What district leaders can do in the next 30 and 60 days for DRR, DG, and DRC. Use "July 1" and "terminated / no longer active" in user-facing wording.`
                        }
                    }
                ]
            };
        }
        case 'sponsorship_opportunity_report': {
            if (!args.district) {
                throw new Error('Missing required prompt argument: "district"');
            }
            const district = args.district;
            return {
                description: `Strategic report on sponsorship opportunities for District ${district}`,
                messages: [
                    {
                        role: 'user',
                        content: {
                            type: 'text',
                            text: `[System Context: Youth Service Extension Analytics]\nYou are a youth service extension director for Rotary International Zones 4, 5, 6, and 7. Analyze untapped club sponsorship potential across Rotary clubs to expand Rotaract and Interact footprints.`
                        }
                    },
                    {
                        role: 'user',
                        content: {
                            type: 'text',
                            text: `Analyze Rotary club sponsorship opportunities in District ${district}.

Execute this ordered tool chain:
1. get_district_insights(district='${district}') - review total Rotary clubs and current Rotaract footprint
2. find_rotary_opportunities(opportunityType='no_rotaract', district='${district}', limit=25) - identify Rotary clubs without any sponsored Rotaract club
3. find_rotary_opportunities(opportunityType='no_interact', district='${district}', limit=25) - identify Rotary clubs without an Interact club

Output format:
- Sponsorship overview (Rotary clubs without Rotaract vs without Interact)
- Rotary clubs to contact first (Rotary club name, club ID, zone)
- Outreach plan and action steps for the District Youth Service Committee and DRR`
                        }
                    }
                ]
            };
        }
        case 'zone_performance_comparison': {
            const zone = args.zone || 'All';
            return {
                description: `Compare performance metrics for South Asian zones (focus: ${zone})`,
                messages: [
                    {
                        role: 'user',
                        content: {
                            type: 'text',
                            text: `[System Context: Inter-Zone Performance Benchmarking]\nYou are a regional operations analyst for Rotary International South Asia. Produce comparative performance analyses across RI Zones 4, 5, 6, and 7 with deep drilldowns into growth, compliance, and foundation giving.`
                        }
                    },
                    {
                        role: 'user',
                        content: {
                            type: 'text',
                            text: `Compare performance metrics across South Asian zones (focus: ${zone}).

Execute this ordered tool chain:
1. get_zone_summary(zone='4'), get_zone_summary(zone='5'), get_zone_summary(zone='6'), get_zone_summary(zone='7') - gather overview metrics across all 4 zones
2. get_leaderboards(category='districts_by_member_growth', limit=10) - identify top growth districts across South Asia
3. get_leaderboards(category='trf_giving', limit=10) - assess foundation giving distribution

Output format:
- The four zones compared (Active Members, Total Clubs, % with unpaid dues, Total Foundation giving USD)
- Top 10 growth districts
- Focus area (${zone}): strengths and growth opportunities`
                        }
                    }
                ]
            };
        }
        default:
            throw new Error(`Prompt with name '${name}' not found.`);
    }
}

function formatResponse(data) {
    return {
        content: [
            {
                type: 'text',
                text: JSON.stringify(data, null, 2)
            }
        ],
        structuredContent: data
    };
}

function formatError(message) {
    return {
        isError: true,
        content: [
            {
                type: 'text',
                text: JSON.stringify({ error: message }, null, 2)
            }
        ]
    };
}
