const xlsx = require('xlsx');
const fs = require('fs');
const path = require('path');

// =================================================================================================
// SINGLE SOURCE OF TRUTH:
// To change the data release date, exchange rates, or baseline dates across the entire dashboard:
// -> Edit "data/metadata.json"  OR  Run: npm run set-date "<Date>" (e.g. npm run set-date "30 Sep 2026")
// It will automatically propagate to all UI badges, footers, REST APIs, and MCP endpoints.
// =================================================================================================
let metadata = {};
const metaPath = path.join(__dirname, '..', 'data', 'metadata.json');
try {
    if (fs.existsSync(metaPath)) {
        metadata = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    }
} catch (e) {
    console.warn('Notice: Could not load data/metadata.json, falling back to defaults.');
}

const currMasterFile = 'fulldata/MasterData.xlsx';
const prevMasterFile = 'basedata/Zone45678 - 9July2026.xlsx'; // Defaulting to 9 July for deltas
const DATA_AS_OF_DATE = process.env.DATA_AS_OF_DATE || metadata.dataAsOf || '30 Sep 2026'; // Configurable master data release date
const CURRENT_EXCHANGE_RATE = Number(process.env.CURRENT_EXCHANGE_RATE || metadata.currentExchangeRateINR) || 95; // Monthly exchange rate (INR per USD) for current data
const BASELINE_EXCHANGE_RATE = Number(process.env.BASELINE_EXCHANGE_RATE || metadata.baselineExchangeRateINR) || 95; // Fixed 1 July baseline exchange rate (INR per USD)

// Sync metadata.json if updated
if (metadata.dataAsOf !== DATA_AS_OF_DATE || metadata.currentExchangeRateINR !== CURRENT_EXCHANGE_RATE) {
    metadata.dataAsOf = DATA_AS_OF_DATE;
    metadata.lastUpdated = DATA_AS_OF_DATE;
    metadata.currentExchangeRateINR = CURRENT_EXCHANGE_RATE;
    metadata.baselineExchangeRateINR = BASELINE_EXCHANGE_RATE;
    fs.writeFileSync(metaPath, JSON.stringify(metadata, null, 2) + '\n');
}

function readSheetAsJson(wb, sheetName, options = { defval: "" }) {
    if (!wb.SheetNames.includes(sheetName)) return [];
    return xlsx.utils.sheet_to_json(wb.Sheets[sheetName], options);
}

function parseCurrency(val) {
    if (typeof val === 'number') return val;
    if (!val) return 0;
    return parseFloat(val.toString().replace(/[^0-9.-]+/g, "")) || 0;
}

console.log(`Processing Current Data: ${currMasterFile}`);
const currWb = xlsx.readFile(currMasterFile);

// Pre-flight Schema & Sheet Assertions
const REQUIRED_SHEETS = [
    'Zone45678',
    'Arrears',
    'No Rotaract club officers',
    'Rotary Club Details',
    'All Rotaract Clubs',
    'All Interact Clubs',
    'Interact by District',
    'ClubsTRFContribution',
    'NewClubs',
    'District Officers_Simplified'
];
const missingSheets = REQUIRED_SHEETS.filter(s => !currWb.SheetNames.includes(s));
if (missingSheets.length > 0) {
    console.warn(`\n[ETL Warning] Missing expected sheet(s) in ${currMasterFile}: ${missingSheets.join(', ')}`);
    console.warn(`Available sheets in workbook: ${currWb.SheetNames.join(', ')}\n`);
}

const zoneSheet = readSheetAsJson(currWb, 'Zone45678').filter(row => {
    const dist = (row['RI District'] || '').toString().trim();
    const zone = (row['RI Zone'] || '').toString().trim();
    return dist && dist !== 'Grand Total' && zone;
});
let arrearsSheet = readSheetAsJson(currWb, 'Arrears');
let noOfficersSheet = readSheetAsJson(currWb, 'No Rotaract club officers');
let rotarySheet = readSheetAsJson(currWb, 'Rotary Club Details');
let allClubsSheet = readSheetAsJson(currWb, 'All Rotaract Clubs');
let allInteractSheet = readSheetAsJson(currWb, 'All Interact Clubs');
let interactByDistrictSheet = readSheetAsJson(currWb, 'Interact by District');
let trfSheet = readSheetAsJson(currWb, 'ClubsTRFContribution');
let newClubsSheet = readSheetAsJson(currWb, 'NewClubs', { defval: "", raw: false, dateNF: 'dd-MMM-yyyy' });
let districtOfficersSheet = readSheetAsJson(currWb, 'District Officers_Simplified');
let rotaractByCountrySheet = readSheetAsJson(currWb, 'Rotaract by Country');
let rotaractByDistrictSheet = readSheetAsJson(currWb, 'Rotaract by District');
let newClubsByCountrySheet = readSheetAsJson(currWb, 'NewClubsByCountry');
let newClubsByZoneSheet = readSheetAsJson(currWb, 'NewClubsByZone');
let newClubsByDistrictSheet = readSheetAsJson(currWb, 'NewClubsByDistrict');
let worldwideClubsSheet = readSheetAsJson(currWb, 'World Wide Rotaract Clubs');
let prevZoneSheet = [];
if (prevMasterFile && fs.existsSync(prevMasterFile)) {
    console.log(`Processing Previous Data: ${prevMasterFile}`);
    const prevWb = xlsx.readFile(prevMasterFile);
    prevZoneSheet = readSheetAsJson(prevWb, prevWb.SheetNames[0]).filter(row => {
        const dist = (row['RI District'] || '').toString().trim();
        return dist && dist !== 'Grand Total';
    });
}

const prevJulyData = {};
let prevWorldwideClubs = 0;
let prevWorldwideMembers = 0;
let prevWorldwideInteractClubs = 0;
try {
    const wbJuly = xlsx.readFile('basedata/1july.csv');
    const julySheet = xlsx.utils.sheet_to_json(wbJuly.Sheets[wbJuly.SheetNames[0]]);
    julySheet.forEach(row => {
        const dist = (row['District'] || '').toString().trim();
        if (dist) {
            const clubs = parseInt(row['Clubs']) || 0;
            const members = typeof row['Members'] === 'string' ? (parseInt(row['Members'].replace(/,/g, '')) || 0) : (parseInt(row['Members']) || 0);
            const rotary = parseInt(row['RotaryClubs']) || 0;
            const interact = parseInt(row['InteractClubs']) || 0;
            prevJulyData[dist] = {
                clubs: clubs,
                members: members,
                rotary: rotary,
                interactClubs: interact
            };
            prevWorldwideClubs += clubs;
            prevWorldwideMembers += members;
            prevWorldwideInteractClubs += interact;
        }
    });
} catch (e) {
    console.error('Could not load 1july.csv', e);
}

const prevJulyCountryData = {};
try {
    const csvContent = fs.readFileSync('basedata/1julyCountries.csv', 'utf8');
    const wbCountry = xlsx.read(csvContent, { type: 'string' });
    const julyCountrySheet = xlsx.utils.sheet_to_json(wbCountry.Sheets[wbCountry.SheetNames[0]]);
    julyCountrySheet.forEach(row => {
        const c = (row['Country'] || '').toString().trim();
        if (c) {
            const clubs = parseInt(row['Clubs']) || 0;
            const members = typeof row['Members'] === 'string' ? (parseInt(row['Members'].replace(/,/g, '')) || 0) : (parseInt(row['Members']) || 0);
            const interactClubs = parseInt(row['InteractClubs']) || 0;
            prevJulyCountryData[c.toLowerCase()] = { clubs, members, interactClubs };
        }
    });
} catch (e) {
    console.error('Could not load 1julyCountries.csv', e);
}

function createEmptyStats() {
    return {
        outstanding: 0,
        arrearsClubs: 0,
        atRisk: 0,
        noOfficers: 0,
        compliantClubs: 0,
        reportedOfficers: 0,
        paidClubs: 0,
        totalClubs: 0,
        totalMembers: 0,
        totalRotary: 0,
        rotaryWithSponsor: 0,
        rotaryWithoutSponsor: 0,
        arrUniv: 0,
        arrComm: 0,
        noOffUniv: 0,
        noOffComm: 0,
        arrearsResolved: 0,
        arrearsTerminated: 0,
        noOfficersResolved: 0,
        noOfficersTerminated: 0,
        trfClubs: 0,
        trfContributionsUSD: 0,
        trfAnnualUSD: 0,
        trfPolioUSD: 0,
        trfOtherUSD: 0,
        trfEndowmentUSD: 0,
        newTotalClubs: 0,
        newCommunityClubs: 0,
        newUniversityClubs: 0,
        totalUniv: 0,
        totalComm: 0,
        membersUniv: 0,
        membersComm: 0,
        totalInteractClubs: 0,
        suspendedInteractClubs: 0,
        rotaractWithInteract: 0,
        rotaryWithInteract: 0,
        rotaryWithoutInteract: 0,
        rotaryWithSuspendedInteract: 0,
        prevInteractClubs: 0
    };
}

const summary = {
    overall: createEmptyStats(),
    zones: {}
};

const prevSummary = {
    overall: createEmptyStats(),
    zones: {}
};

// Also we need to build a map of District -> Zone to inject Zone into arrears/no_officers sheets if missing
const districtToZone = {};

const districtMembers = {};
allClubsSheet.forEach(row => {
    const dist = (row['District'] || '').toString().trim();
    if (!dist) return;
    const members = parseInt(row['Total Reported Members']) || 0;
    const baseType = (row['Rotaract Club Base'] || '').toString().trim().toLowerCase();

    if (!districtMembers[dist]) {
        districtMembers[dist] = { members: 0, univ: 0, comm: 0, membersUniv: 0, membersComm: 0 };
    }

    districtMembers[dist].members += members;
    if (baseType.includes('university') || baseType.includes('institution')) {
        districtMembers[dist].univ += 1;
        districtMembers[dist].membersUniv += members;
    } else if (baseType.includes('community')) {
        districtMembers[dist].comm += 1;
        districtMembers[dist].membersComm += members;
    }
});

const currentArrearsData = {};
arrearsSheet.forEach(row => {
    const dist = (row['District'] || '').toString().replace(/\.0$/, '').trim();
    const amtUSD = parseCurrency(row[' USD Outstanding ']);
    const amtINR = Math.round(amtUSD * CURRENT_EXCHANGE_RATE);
    row['Outstanding INR'] = amtINR;
    row['outstanding'] = amtINR;
    row['outstandingINR'] = amtINR;
    row['outstandingUSD'] = amtUSD;
    row['isAtRisk'] = amtUSD >= 75;

    if (dist) {
        if (!currentArrearsData[dist]) {
            currentArrearsData[dist] = { count: 0, atRisk: 0, outstanding: 0, outstandingUSD: 0, arrUniv: 0, arrComm: 0 };
        }
        currentArrearsData[dist].count += 1;
        currentArrearsData[dist].outstanding += amtINR;
        currentArrearsData[dist].outstandingUSD += amtUSD;
        if (amtUSD >= 75) {
            currentArrearsData[dist].atRisk += 1;
        }
        const baseType = (row['Club Base'] || '').toString().toLowerCase();
        if (baseType.includes('university')) {
            currentArrearsData[dist].arrUniv += 1;
        } else if (baseType.includes('community')) {
            currentArrearsData[dist].arrComm += 1;
        }
    }
});

const currentOfficersData = {};
noOfficersSheet.forEach(row => {
    const dist = (row['District'] || '').toString().replace(/\.0$/, '').trim();
    if (dist) {
        if (!currentOfficersData[dist]) {
            currentOfficersData[dist] = { count: 0, noOffUniv: 0, noOffComm: 0 };
        }
        currentOfficersData[dist].count += 1;
        const baseType = (row['Club Base'] || '').toString().toLowerCase();
        if (baseType.includes('university')) {
            currentOfficersData[dist].noOffUniv += 1;
        } else if (baseType.includes('community')) {
            currentOfficersData[dist].noOffComm += 1;
        }
    }
});

zoneSheet.forEach(row => {
    const dist = (row['RI District'] || '').toString().trim();
    if (!dist || dist === 'Grand Total') return;

    // RI Zone might be formatted like "Zone 4", "4", "Zone 4 & 5", etc.
    let zone = (row['RI Zone'] || 'Unknown').toString().trim();
    if (!zone.toLowerCase().startsWith('zone')) zone = `Zone ${zone}`;
    districtToZone[dist] = zone;

    if (!summary.zones[zone]) {
        summary.zones[zone] = {
            stats: createEmptyStats(),
            districts: {}
        };
    }

    if (!summary.zones[zone].districts[dist]) {
        summary.zones[zone].districts[dist] = createEmptyStats();
    }

    let outstanding = currentArrearsData[dist] ? currentArrearsData[dist].outstanding : 0;
    let outstandingUSD = currentArrearsData[dist] ? currentArrearsData[dist].outstandingUSD : 0;
    let arrearsClubs = currentArrearsData[dist] ? currentArrearsData[dist].count : 0;
    let atRisk = currentArrearsData[dist] ? currentArrearsData[dist].atRisk : 0;
    let noOfficers = currentOfficersData[dist] ? currentOfficersData[dist].count : 0;
    const totalClubs = parseInt(row['Total Clubs']) || 0;
    const totalRotary = parseInt(row['Total Rotary Clubs']) || 0;
    const rotaryWithSponsor = parseInt(row['Rotary with Rotaract Club']) || 0;
    const rotaryWithoutSponsor = parseInt(row['Rotary without Rotaract Club']) || 0;
    let arrUniv = currentArrearsData[dist] ? currentArrearsData[dist].arrUniv : 0;
    let arrComm = currentArrearsData[dist] ? currentArrearsData[dist].arrComm : 0;
    let noOffUniv = currentOfficersData[dist] ? currentOfficersData[dist].noOffUniv : 0;
    let noOffComm = currentOfficersData[dist] ? currentOfficersData[dist].noOffComm : 0;

    const trfClubs = parseInt(row['Clubs with Contribution']) || 0;
    const trfContributionsUSD = parseCurrency(row['Total Contributions USD']);
    const trfAnnualUSD = parseCurrency(row['Annual Fund Contribution USD']);
    const trfPolioUSD = parseCurrency(row['PolioPlus Fund Contribution USD']);
    const trfOtherUSD = parseCurrency(row['Other Funds Contribution USD']);
    const trfEndowmentUSD = parseCurrency(row['Endowment Fund Contribution USD']);
    const newTotalClubs = parseInt(row['NewTotalClubs']) || 0;
    const newCommunityClubs = parseInt(row['NewCommunityClubs']) || 0;
    const newUniversityClubs = parseInt(row['NewUniversityClubs']) || 0;

    // Interact Metrics
    const totalInteractClubs = parseInt(row['TotalInteractClubs']) || 0;
    const suspendedInteractClubs = parseInt(row['SuspendedInteractClubs']) || 0;
    const rotaractWithInteract = parseInt(row['Rotaract with Interact']) || 0;
    const rotaryWithInteract = parseInt(row['Rotary with Interact Club']) || 0;
    const rotaryWithoutInteract = parseInt(row['Rotary without Interact Club']) || 0;
    const rotaryWithSuspendedInteract = parseInt(row['Rotary with Suspended Interact Clubs']) || 0;
    const prevInteractClubs = prevJulyData[dist] ? prevJulyData[dist].interactClubs : 0;

    const distInfo = districtMembers[dist] || { members: 0, univ: 0, comm: 0, membersUniv: 0, membersComm: 0 };
    const totalMembers = distInfo.members;
    const totalUniv = distInfo.univ;
    const totalComm = distInfo.comm;
    const membersUniv = distInfo.membersUniv;
    const membersComm = distInfo.membersComm;
    const avgMembership = totalClubs > 0 ? Number((totalMembers / totalClubs).toFixed(2)) : 0;

    row['Total Reported Members'] = totalMembers;
    row['Members'] = totalMembers;
    row['Avg Membership'] = avgMembership;
    row['TotalINR'] = outstanding;
    row['Total Outstanding (INR)'] = outstanding;
    row['TotalUSD'] = outstandingUSD;
    row['TotalClubsArrears'] = arrearsClubs;
    row['75PlusClubs'] = atRisk;
    row['No Officer Total'] = noOfficers;
    row['TotalInteractClubs'] = totalInteractClubs;
    row['SuspendedInteractClubs'] = suspendedInteractClubs;
    row['Rotaract with Interact'] = rotaractWithInteract;
    row['Rotary with Interact Club'] = rotaryWithInteract;
    row['Rotary without Interact Club'] = rotaryWithoutInteract;
    row['Rotary with Suspended Interact Clubs'] = rotaryWithSuspendedInteract;
    row['Interact Growth Abs'] = totalInteractClubs - prevInteractClubs;
    row['Interact Growth (%)'] = prevInteractClubs > 0 ? Number((((totalInteractClubs - prevInteractClubs) / prevInteractClubs) * 100).toFixed(1)) : 0;

    const toAdd = {
        outstanding, arrearsClubs, atRisk, noOfficers, totalClubs, totalMembers, totalRotary, rotaryWithSponsor, rotaryWithoutSponsor,
        arrUniv, arrComm, noOffUniv, noOffComm, trfClubs, trfContributionsUSD, trfAnnualUSD, trfPolioUSD, trfOtherUSD, trfEndowmentUSD,
        newTotalClubs, newCommunityClubs, newUniversityClubs, totalUniv, totalComm, membersUniv, membersComm,
        totalInteractClubs, suspendedInteractClubs, rotaractWithInteract, rotaryWithInteract, rotaryWithoutInteract, rotaryWithSuspendedInteract, prevInteractClubs
    };

    // Add to District
    for (const key in toAdd) summary.zones[zone].districts[dist][key] += toAdd[key];
    // Add to Zone
    for (const key in toAdd) summary.zones[zone].stats[key] += toAdd[key];
    // Add to Overall
    for (const key in toAdd) summary.overall[key] += toAdd[key];
});

// Baseline compliance deltas must exclude terminated clubs.
// A July issue club that left today's active Rotaract roster (for any reason) did not
// "resolve" arrears / missing officers; counting it as improvement inflates rates.
const activeClubIds = new Set();
allClubsSheet.forEach(row => {
    const dist = (row['District'] || '').toString().replace(/\.0$/, '').trim();
    if (!districtToZone[dist]) return;
    const status = (row['Rotaract Club Status'] || 'Active').toString().trim().toLowerCase();
    if (status && status !== 'active') return;
    const id = (row['Rotaract Club ID'] || row['Club ID'] || '').toString().replace(/\.0$/, '').trim();
    if (id) activeClubIds.add(id);
});

// July 1 club-level roster (full SA universe for terminations + membership growth).
const julyClubById = new Map();
try {
    const wbJulyClubs = xlsx.readFile('basedata/1julyClubs.csv');
    const julyClubsSheet = xlsx.utils.sheet_to_json(wbJulyClubs.Sheets[wbJulyClubs.SheetNames[0]], { defval: '' });
    julyClubsSheet.forEach(row => {
        const clubId = (row['Club ID'] || '').toString().replace(/\.0$/, '').trim();
        const dist = (row['District'] || '').toString().replace(/\.0$/, '').trim();
        if (!clubId || !dist || !districtToZone[dist]) return;
        const membersRaw = row['Members'];
        const members = typeof membersRaw === 'string'
            ? (parseInt(membersRaw.replace(/,/g, ''), 10) || 0)
            : (parseInt(membersRaw, 10) || 0);
        julyClubById.set(clubId, {
            id: clubId,
            name: (row['Club Name'] || '').toString().trim() || 'Unknown Club',
            district: dist,
            zone: districtToZone[dist],
            members
        });
    });
    console.log(`Loaded basedata/1julyClubs.csv (${julyClubById.size} South Asia clubs).`);
} catch (e) {
    console.error('Could not load basedata/1julyClubs.csv', e);
}

const julyIssueClubIds = new Set();

const currentArrearsClubIds = new Set();
arrearsSheet.forEach(row => {
    const id = (row['NF Cust Number'] || row['Club ID'] || '').toString().replace(/\.0$/, '').trim();
    if (id) currentArrearsClubIds.add(id);
});
const currentOfficersClubIds = new Set();
noOfficersSheet.forEach(row => {
    const id = (row['Club ID'] || row['Rotaract Club ID'] || '').toString().replace(/\.0$/, '').trim();
    if (id) currentOfficersClubIds.add(id);
});

function ensurePrevComplianceBucket(map, dist, extra = {}) {
    if (!map[dist]) {
        map[dist] = { count: 0, resolved: 0, terminated: 0, ...extra };
    }
    return map[dist];
}

const baselineComplianceClubs = [];

const prevArrearsData = {};
let prevArrearsExcludedTerminated = 0;
let prevArrearsResolved = 0;
try {
    const wbArrears = xlsx.readFile('basedata/Rotaract clubs in arrears - 9July2026.xlsx');
    const arrSheet = xlsx.utils.sheet_to_json(wbArrears.Sheets['Clubs']);
    arrSheet.forEach(row => {
        const clubId = (row['NF Cust Number'] || row['Club ID'] || '').toString().replace(/\.0$/, '').trim();
        const dist = (row['District'] || '').toString().replace(/\.0$/, '').trim();
        if (!clubId || !dist || !districtToZone[dist]) return;

        const bucket = ensurePrevComplianceBucket(prevArrearsData, dist, {
            atRisk: 0, outstanding: 0, outstandingUSD: 0, arrUniv: 0, arrComm: 0
        });

        const amtUSD = parseCurrency(row[' USD Outstanding ']);
        const amtINR = Math.round(amtUSD * BASELINE_EXCHANGE_RATE);
        const baseLabel = (row['Club Base'] || '').toString().trim() || 'Unknown';
        const clubName = (row['Club Name'] || row['Rotaract Club Name'] || '').toString().trim();
        const sponsorClubs = (row['Sponsor Clubs'] || row['Sponsor Club'] || '').toString().trim();
        julyIssueClubIds.add(clubId);

        // Terminated clubs leave the active roster; that is not arrears resolution.
        if (!activeClubIds.has(clubId)) {
            bucket.terminated += 1;
            prevArrearsExcludedTerminated += 1;
            baselineComplianceClubs.push({
                id: clubId,
                name: clubName,
                district: dist,
                zone: districtToZone[dist],
                base: baseLabel,
                cohort: 'arrears',
                outcome: 'terminated',
                outstandingINR: amtINR,
                outstandingUSD: amtUSD,
                sponsorClubs: sponsorClubs || ''
            });
            return;
        }

        bucket.count += 1;
        const outcome = !currentArrearsClubIds.has(clubId) ? 'resolved' : 'still_open';
        if (outcome === 'resolved') {
            bucket.resolved += 1;
            prevArrearsResolved += 1;
        }

        bucket.outstanding += amtINR;
        bucket.outstandingUSD += amtUSD;
        if (amtUSD >= 75) {
            bucket.atRisk += 1;
        }
        const baseType = baseLabel.toLowerCase();
        if (baseType.includes('university')) {
            bucket.arrUniv += 1;
        } else if (baseType.includes('community')) {
            bucket.arrComm += 1;
        }

        baselineComplianceClubs.push({
            id: clubId,
            name: clubName,
            district: dist,
            zone: districtToZone[dist],
            base: baseLabel,
            cohort: 'arrears',
            outcome,
            outstandingINR: amtINR,
            outstandingUSD: amtUSD,
            sponsorClubs: sponsorClubs || ''
        });
    });
    console.log(`Baseline arrears: ${prevArrearsResolved} resolved, ${prevArrearsExcludedTerminated} terminated (excluded from delta denominator).`);
} catch (e) {
    console.error('Could not load Rotaract clubs in arrears - 9July2026.xlsx', e);
}

const prevOfficersData = {};
let prevOfficersExcludedTerminated = 0;
let prevOfficersResolved = 0;
try {
    const wbOfficers = xlsx.readFile('basedata/Current_Officer_Not_Reported - 9July2026.xlsx');
    const offSheet = xlsx.utils.sheet_to_json(wbOfficers.Sheets['Rotaract club without Officer']);
    offSheet.forEach(row => {
        const clubId = (row['Club ID'] || row['Rotaract Club ID'] || '').toString().replace(/\.0$/, '').trim();
        const dist = (row['District'] || '').toString().replace(/\.0$/, '').trim();
        if (!clubId || !dist || !districtToZone[dist]) return;

        const bucket = ensurePrevComplianceBucket(prevOfficersData, dist, {
            noOffUniv: 0, noOffComm: 0
        });

        const baseLabel = (row['Club Base'] || row['Rotaract Club Base'] || '').toString().trim() || 'Unknown';
        const clubName = (row['Rotaract Club Name'] || row['Club Name'] || '').toString().trim();
        const sponsorClubs = (row['Sponsor Clubs'] || row['Sponsor Club'] || '').toString().trim();
        julyIssueClubIds.add(clubId);

        // Terminated clubs leave the active roster; that is not officer-report resolution.
        if (!activeClubIds.has(clubId)) {
            bucket.terminated += 1;
            prevOfficersExcludedTerminated += 1;
            baselineComplianceClubs.push({
                id: clubId,
                name: clubName,
                district: dist,
                zone: districtToZone[dist],
                base: baseLabel,
                cohort: 'missing_officers',
                outcome: 'terminated',
                outstandingINR: 0,
                outstandingUSD: 0,
                sponsorClubs: sponsorClubs || ''
            });
            return;
        }

        bucket.count += 1;
        const outcome = !currentOfficersClubIds.has(clubId) ? 'resolved' : 'still_open';
        if (outcome === 'resolved') {
            bucket.resolved += 1;
            prevOfficersResolved += 1;
        }

        const baseType = baseLabel.toLowerCase();
        if (baseType.includes('university')) {
            bucket.noOffUniv += 1;
        } else if (baseType.includes('community')) {
            bucket.noOffComm += 1;
        }

        baselineComplianceClubs.push({
            id: clubId,
            name: clubName,
            district: dist,
            zone: districtToZone[dist],
            base: baseLabel,
            cohort: 'missing_officers',
            outcome,
            outstandingINR: 0,
            outstandingUSD: 0,
            sponsorClubs: sponsorClubs || ''
        });
    });
    console.log(`Baseline missing officers: ${prevOfficersResolved} resolved, ${prevOfficersExcludedTerminated} terminated (excluded from delta denominator).`);
} catch (e) {
    console.error('Could not load Current_Officer_Not_Reported - 9July2026.xlsx', e);
}

// Full-roster leavers not on July arrears/missing-officer lists (Cohort Other).
let otherTerminatedCount = 0;
julyClubById.forEach((julyClub, clubId) => {
    if (activeClubIds.has(clubId)) return;
    if (julyIssueClubIds.has(clubId)) return;
    otherTerminatedCount += 1;
    baselineComplianceClubs.push({
        id: clubId,
        name: julyClub.name,
        district: julyClub.district,
        zone: julyClub.zone,
        base: 'Unknown',
        cohort: 'other',
        outcome: 'terminated',
        outstandingINR: 0,
        outstandingUSD: 0,
        previousMembers: julyClub.members,
        sponsorClubs: ''
    });
});
console.log(`Baseline other terminations (July-active, no prior issue): ${otherTerminatedCount}.`);

// Attach July members onto issue-cohort terminated rows when available.
baselineComplianceClubs.forEach(c => {
    if (c.outcome !== 'terminated') return;
    if (c.previousMembers != null) return;
    const july = julyClubById.get(String(c.id));
    if (july) c.previousMembers = july.members;
});

prevZoneSheet.forEach(row => {
    const dist = (row['RI District'] || '').toString().trim();
    if (!dist || dist === 'Grand Total') return;

    // Force the use of the CURRENT zone mapping (so historical data is attributed to the new merged zones)
    // Map historical district to its current zone structure
    let zone = districtToZone[dist];
    if (!zone) return; // If the historical district doesn't exist in the current master data, drop it

    if (!prevSummary.zones[zone]) {
        prevSummary.zones[zone] = {
            stats: createEmptyStats(),
            districts: {}
        };
    }

    if (!prevSummary.zones[zone].districts[dist]) {
        prevSummary.zones[zone].districts[dist] = createEmptyStats();
    }

    let outstanding = prevArrearsData[dist] ? prevArrearsData[dist].outstanding : 0;
    let arrearsClubs = prevArrearsData[dist] ? prevArrearsData[dist].count : 0;
    let atRisk = prevArrearsData[dist] ? prevArrearsData[dist].atRisk : 0;
    let noOfficers = prevOfficersData[dist] ? prevOfficersData[dist].count : 0;
    let arrearsResolved = prevArrearsData[dist] ? prevArrearsData[dist].resolved : 0;
    let arrearsTerminated = prevArrearsData[dist] ? prevArrearsData[dist].terminated : 0;
    let noOfficersResolved = prevOfficersData[dist] ? prevOfficersData[dist].resolved : 0;
    let noOfficersTerminated = prevOfficersData[dist] ? prevOfficersData[dist].terminated : 0;
    // We only care about deltas for the main metrics, not necessarily Rotary ones for now, but we'll add them if they exist
    let totalClubs = parseInt(row['Total Clubs']) || 0;
    let totalMembers = 0;
    let totalRotary = parseInt(row['Total Rotary Clubs']) || 0;

    // Override with accurate 1 July data if available
    if (prevJulyData[dist]) {
        totalClubs = prevJulyData[dist].clubs;
        totalMembers = prevJulyData[dist].members;
        totalRotary = prevJulyData[dist].rotary || totalRotary;
    }

    const rotaryWithSponsor = parseInt(row['Rotary with Rotaract Club']) || 0;
    const rotaryWithoutSponsor = parseInt(row['Rotary without Rotaract Club']) || 0;
    let arrUniv = prevArrearsData[dist] ? prevArrearsData[dist].arrUniv : 0;
    let arrComm = prevArrearsData[dist] ? prevArrearsData[dist].arrComm : 0;
    let noOffUniv = prevOfficersData[dist] ? prevOfficersData[dist].noOffUniv : 0;
    let noOffComm = prevOfficersData[dist] ? prevOfficersData[dist].noOffComm : 0;

    const toAdd = {
        outstanding, arrearsClubs, atRisk, noOfficers, totalClubs, totalMembers, totalRotary, rotaryWithSponsor, rotaryWithoutSponsor,
        arrUniv, arrComm, noOffUniv, noOffComm,
        arrearsResolved, arrearsTerminated, noOfficersResolved, noOfficersTerminated,
        totalInteractClubs: prevJulyData[dist] ? prevJulyData[dist].interactClubs : 0
    };

    for (const key in toAdd) prevSummary.zones[zone].districts[dist][key] = (prevSummary.zones[zone].districts[dist][key] || 0) + toAdd[key];
    for (const key in toAdd) prevSummary.zones[zone].stats[key] = (prevSummary.zones[zone].stats[key] || 0) + toAdd[key];
    for (const key in toAdd) prevSummary.overall[key] = (prevSummary.overall[key] || 0) + toAdd[key];
});

// Inject Zone into Arrears and No Officers Data so they can be easily filtered globally
arrearsSheet = arrearsSheet.reduce((acc, row) => {
    if (!row['District']) return acc;
    const dist = (row['District'] || '').toString().replace(/\.0$/, '');
    const zone = districtToZone[dist];
    if (!zone) return acc;

    row['RI Zone'] = zone;
    row['District'] = dist;
    acc.push(row);
    return acc;
}, []);

noOfficersSheet = noOfficersSheet.reduce((acc, row) => {
    if (!row['District']) return acc;
    const dist = (row['District'] || '').toString().replace(/\.0$/, '');
    const zone = districtToZone[dist];
    if (!zone) return acc;

    row['RI Zone'] = zone;
    row['District'] = dist;
    acc.push(row);
    return acc;
}, []);

// Clean up TRF sheet first so we can use it to enrich all clubs
trfSheet = trfSheet.reduce((acc, row) => {
    const dist = (row['District'] || '').toString().replace(/\.0$/, '');
    const zone = districtToZone[dist] || 'Unknown';
    if (!districtToZone[dist]) return acc;

    row['RI Zone'] = zone;
    row['District'] = dist;

    const clubId = (row['Club No'] || row['Club No.'] || '').toString().trim();
    row['Club No.'] = clubId;
    row['Club Name'] = row['Name'] || 'Unknown Club';

    const totalCont = parseCurrency(row['-- Total --'] || row['Total Contributions USD']);
    row['Total Contributions USD'] = totalCont;
    row['Annual Fund Contribution USD'] = parseCurrency(row['Annual Fund\nYTD']);
    row['PolioPlus Fund Contribution USD'] = parseCurrency(row['PolioPlus Fund\nYTD']);
    row['Other Funds Contribution USD'] = parseCurrency(row['Other Funds\nYTD']);
    row['Endowment Fund Contribution USD'] = parseCurrency(row['Endowment Fund\nYTD']);
    row['AF Per Capita'] = parseCurrency(row['AF Per Capita']);

    if (totalCont > 0) {
        acc.push(row);
    }
    return acc;
}, []);

// Clean up New Clubs sheet
function formatCharterDate(rawDate) {
    if (!rawDate) return null;
    if (typeof rawDate === 'number') {
        const d = new Date((rawDate - 25569) * 86400 * 1000);
        return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    }
    return rawDate.toString();
}

newClubsSheet = newClubsSheet.filter(row => row['DISTRICT'] || row['District']).map(row => {
    const dist = (row['DISTRICT'] || row['District'] || '').toString().replace(/\.0$/, '');
    row['RI Zone'] = districtToZone[dist] || 'Unknown';
    row['District'] = dist;
    row['Club ID'] = (row['Club ID'] || '').toString().trim();
    row['Club Charter Date'] = formatCharterDate(row['Club Charter Date']);
    return row;
});

// Build lookup maps for enriching all clubs and drilldown tables
const sponsorMap = new Map();
allClubsSheet.forEach(r => {
    const id = (r['Rotaract Club ID'] || r['Club ID'] || '').toString().trim();
    const sponsor = (r['Sponsor Clubs'] || '').toString().trim();
    if (id) {
        sponsorMap.set(id, (sponsor && sponsor !== 'None Reported') ? sponsor : '');
    }
});

// Enrich sheets with Sponsor Clubs
arrearsSheet.forEach(row => {
    const id = (row['NF Cust Number'] || row['Club ID'] || '').toString().trim();
    const sponsor = sponsorMap.get(id) || '';
    row['Sponsor Clubs'] = sponsor;
    row['sponsorClubs'] = sponsor;
});

noOfficersSheet.forEach(row => {
    const id = (row['Club ID'] || '').toString().trim();
    const sponsor = sponsorMap.get(id) || '';
    row['Sponsor Clubs'] = sponsor;
    row['sponsorClubs'] = sponsor;
});

trfSheet.forEach(row => {
    const id = (row['Club No.'] || row['Club No'] || '').toString().trim();
    const sponsor = sponsorMap.get(id) || '';
    row['Sponsor Clubs'] = sponsor;
    row['sponsorClubs'] = sponsor;
});

newClubsSheet.forEach(row => {
    const id = (row['Club ID'] || '').toString().trim();
    const sponsor = sponsorMap.get(id) || '';
    row['Sponsor Clubs'] = sponsor;
    row['sponsorClubs'] = sponsor;
});

const arrearsMap = new Map();
arrearsSheet.forEach(c => {
    const id = String(c['NF Cust Number'] || '').trim();
    if (!id) return;
    const outstandingUSD = parseCurrency(c[' USD Outstanding ']);
    const outstandingINR = Math.round(outstandingUSD * CURRENT_EXCHANGE_RATE);
    arrearsMap.set(id, {
        isArrears: true,
        outstanding: outstandingINR,
        outstandingUSD: outstandingUSD,
        outstandingINR: outstandingINR,
        isAtRisk: outstandingUSD >= 75
    });
});

const officersMap = new Map();
noOfficersSheet.forEach(c => {
    const id = String(c['Club ID'] || '').trim();
    if (!id) return;
    officersMap.set(id, {
        isNoOfficers: true,
        role: c['Rotaract Role'] || c['Rotaract Role Name'] || 'Rotaract President',
        lastReported: c['Last Reported'] || 'N/A',
        myRotaryAccount: c['Online Account With My Rotary'] || c['Online Account with My Rotary'] || 'N'
    });
});

const trfMap = new Map();
trfSheet.forEach(c => {
    const id = String(c['Club No.'] || c['Club No'] || '').trim();
    if (!id) return;
    trfMap.set(id, {
        total: c['Total Contributions USD'] || 0,
        annual: c['Annual Fund Contribution USD'] || 0,
        polio: c['PolioPlus Fund Contribution USD'] || 0,
        other: c['Other Funds Contribution USD'] || 0,
        endowment: c['Endowment Fund Contribution USD'] || 0,
        perCapita: c['AF Per Capita'] || 0
    });
});

const newClubsMap = new Map();
newClubsSheet.forEach(c => {
    const id = String(c['Club ID'] || '').trim();
    if (!id) return;
    newClubsMap.set(id, {
        isNewClub: true,
        charterDate: c['Club Charter Date'] || null,
        charterMembers: parseInt(c['Member Count']) || 0
    });
});

// Map Rotaract clubs that sponsor/co-sponsor Interact clubs
const rotaractSponsoredInteract = allInteractSheet.filter(r => (r['Sponsor Club Type'] || '').toLowerCase().includes('rotaract'));
const interactByRotaract = {};

rotaractSponsoredInteract.forEach(i => {
    const sponsorName = (i['Sponsor Clubs'] || '').toString().trim().toLowerCase();
    const dist = (i['District'] || '').toString().trim();

    const match = allClubsSheet.find(r => {
        const rName = (r['Rotaract Club Name'] || r['Club Name'] || '').toString().trim().toLowerCase();
        const rDist = (r['District'] || '').toString().trim();
        return (rName === sponsorName || sponsorName.includes(rName) || rName.includes(sponsorName)) && (dist === '' || dist === rDist);
    });

    if (match) {
        const clubId = (match['Rotaract Club ID'] || match['Club ID'] || '').toString().trim();
        if (clubId) {
            if (!interactByRotaract[clubId]) interactByRotaract[clubId] = [];
            interactByRotaract[clubId].push({
                id: i['Interact Club ID'],
                name: i['Interact Club Name'],
                status: i['Interact Club Status'],
                term: i['President /Advisor Term Reported']
            });
        }
    }
});

// Clean up and enrich all clubs sheet, strictly mapping only master districts
allClubsSheet = allClubsSheet.reduce((acc, row) => {
    const clubId = (row['Rotaract Club ID'] || row['Club ID'] || '').toString().trim();
    if (!clubId) return acc; // Skip empty rows

    const dist = (row['District'] || '').toString().replace(/\.0$/, '');
    const zone = districtToZone[dist];
    if (!zone) return acc;

    const arrInfo = arrearsMap.get(clubId) || { isArrears: false, outstanding: 0, outstandingUSD: 0, outstandingINR: 0, isAtRisk: false };
    const offInfo = officersMap.get(clubId) || { isNoOfficers: false, role: 'N/A', lastReported: row['President / Advisor Term Reported'] || 'N/A', myRotaryAccount: 'N/A' };
    const trfInfo = trfMap.get(clubId) || { total: 0, annual: 0, polio: 0, other: 0, endowment: 0, perCapita: 0 };
    const newClubInfo = newClubsMap.get(clubId) || { isNewClub: false, charterDate: null, charterMembers: 0 };
    const sponsoredInteract = interactByRotaract[clubId] || [];

    const members = parseInt(row['Total Reported Members']) || 0;
    const julyClub = julyClubById.get(clubId);
    const previousMembers = julyClub ? Number(julyClub.members || 0) : 0;
    const memberGrowthAbs = members - previousMembers;
    const memberGrowthPct = previousMembers > 0
        ? Number(((memberGrowthAbs / previousMembers) * 100).toFixed(1))
        : (members > 0 ? 100 : 0);
    const baseType = (row['Rotaract Club Base'] || 'Unknown').toString().trim();
    const name = row['Rotaract Club Name'] || row['Club Name'] || 'Unknown Club';
    const status = row['Rotaract Club Status'] || 'Active';
    const country = row['Country/Geographic Area'] || 'Unknown';
    const sponsorClubs = (row['Sponsor Clubs'] && row['Sponsor Clubs'] !== 'None Reported') ? row['Sponsor Clubs'] : '';
    const termReported = (row['President /Advisor Term Reported'] || row['President / Advisor Term Reported'] || row['Last Reported'] || 'N/A').toString().trim();

    const enrichedClub = {
        'Club ID': clubId,
        'Club Name': name,
        'Rotaract Club Name': name,
        'Rotaract Club ID': clubId,
        'Rotaract Club Status': status,
        'Rotaract Club Base': baseType,
        'Country/Geographic Area': country,
        'Sponsor Clubs': sponsorClubs,
        'President / Advisor Term Reported': termReported,
        'District': dist,
        'Zone': zone,
        'RI Zone': zone,
        'Total Reported Members': members,
        previousMembers,
        memberGrowthAbs,
        memberGrowthPct,

        // Compliance
        'Arrears': arrInfo.isArrears ? 'Yes' : 'No',
        'Officers': offInfo.isNoOfficers ? 'No' : 'Yes',
        'isArrears': arrInfo.isArrears,
        'outstanding': arrInfo.outstanding,
        'outstandingUSD': arrInfo.outstandingUSD,
        'outstandingINR': arrInfo.outstandingINR,
        'isAtRisk': arrInfo.isAtRisk,
        'isNoOfficers': offInfo.isNoOfficers,
        'officerRole': offInfo.role,
        'officerLastReported': offInfo.lastReported,
        'myRotaryAccount': offInfo.myRotaryAccount,

        // TRF Details
        'trfTotal': trfInfo.total,
        'trfAnnual': trfInfo.annual,
        'trfPolio': trfInfo.polio,
        'trfOther': trfInfo.other,
        'trfEndowment': trfInfo.endowment,
        'afPerCapita': trfInfo.perCapita,

        // New Club Details
        'isNewClub': newClubInfo.isNewClub,
        'charterDate': newClubInfo.charterDate,
        'charterMembers': newClubInfo.charterMembers,

        // Interact Sponsorship Details
        'sponsoredInteractClubs': sponsoredInteract,
        'sponsoredInteractCount': sponsoredInteract.length
    };

    acc.push(enrichedClub);
    return acc;
}, []);

// Update TRF club names from allClubsSheet
const clubIdToName = {};
allClubsSheet.forEach(row => {
    clubIdToName[row['Club ID']] = row['Club Name'];
});
trfSheet.forEach(row => {
    const clubId = row['Club No.'];
    if (clubIdToName[clubId]) {
        row['Club Name'] = clubIdToName[clubId];
    }
});

// Clean up District Officers sheet
districtOfficersSheet = districtOfficersSheet.filter(row => row['District']).map(row => {
    const dist = (row['District'] || '').toString().replace(/\.0$/, '');
    row['RI Zone'] = districtToZone[dist] || 'Unknown';
    row['District'] = dist;
    return row;
});

// Filter Rotary Clubs with no Rotaract Sponsor (South Asia Zone45678 districts only)
let rotaryNoSponsorSheet = rotarySheet.filter(row => {
    const dist = (row['District'] || '').toString().replace(/\.0$/, '');
    return parseInt(row['Total Clubs Sponsored']) === 0 && dist && districtToZone[dist];
}).map(row => {
    const dist = (row['District'] || '').toString().replace(/\.0$/, '');
    return {
        'RI Zone': districtToZone[dist],
        'District': dist,
        'Club Name': row['Club Name'],
        'Club Status': row['Club Status'],
        'Current Member Count': row['Current Member Count'],
        'Club ID': row['Club ID']
    };
});

// Filter Rotary Clubs with no Interact Sponsor (South Asia Zone45678 districts only)
let rotaryNoInteractSheet = rotarySheet.filter(row => {
    const dist = (row['District'] || '').toString().replace(/\.0$/, '');
    return (parseInt(row['Total Interact Clubs Sponsored']) || 0) === 0 && dist && districtToZone[dist];
}).map(row => {
    const dist = (row['District'] || '').toString().replace(/\.0$/, '');
    return {
        'RI Zone': districtToZone[dist],
        'District': dist,
        'Club Name': row['Club Name'] || row['Club Name with Rotary'] || 'Unknown Rotary Club',
        'Club Status': row['Club Status'] || 'Active',
        'Current Member Count': parseInt(row['Current Member Count']) || 0,
        'Club ID': String(row['Club ID'] || ''),
        'Total Rotaract Sponsored': parseInt(row['Total Clubs Sponsored']) || 0,
        'Total Interact Sponsored': parseInt(row['Total Interact Clubs Sponsored']) || 0
    };
});

// Calculate growth for districts
Object.keys(summary.zones).forEach(z => {
    const zoneData = summary.zones[z];
    Object.keys(zoneData.districts).forEach(d => {
        const curr = zoneData.districts[d];
        const prev = prevSummary.zones[z]?.districts[d];

        let membersGrowthAbs = 0;
        let membersGrowthPct = 0;
        let clubsGrowthAbs = 0;
        let clubsGrowthPct = 0;
        let interactGrowthAbs = 0;
        let interactGrowthPct = 0;

        if (prev) {
            membersGrowthAbs = curr.totalMembers - prev.totalMembers;
            membersGrowthPct = prev.totalMembers > 0 ? (membersGrowthAbs / prev.totalMembers) * 100 : 0;

            clubsGrowthAbs = curr.totalClubs - prev.totalClubs;
            clubsGrowthPct = prev.totalClubs > 0 ? (clubsGrowthAbs / prev.totalClubs) * 100 : 0;

            interactGrowthAbs = curr.totalInteractClubs - prev.totalInteractClubs;
            interactGrowthPct = prev.totalInteractClubs > 0 ? (interactGrowthAbs / prev.totalInteractClubs) * 100 : 0;
        } else {
            membersGrowthAbs = curr.totalMembers;
            membersGrowthPct = 100;
            clubsGrowthAbs = curr.totalClubs;
            clubsGrowthPct = 100;
            interactGrowthAbs = curr.totalInteractClubs;
            interactGrowthPct = 100;
        }

        curr.membersGrowthAbs = membersGrowthAbs;
        curr.membersGrowthPct = membersGrowthPct;
        curr.clubsGrowthAbs = clubsGrowthAbs;
        curr.clubsGrowthPct = clubsGrowthPct;
        curr.interactGrowthAbs = interactGrowthAbs;
        curr.interactGrowthPct = interactGrowthPct;
    });
});

// Calculate district-level compliance from allClubsSheet
const distCompMap = {};
allClubsSheet.forEach(c => {
    const dist = (c['District'] || '').toString().replace(/\.0$/, '');
    if (!dist) return;
    if (!distCompMap[dist]) {
        distCompMap[dist] = { compliantClubs: 0, reportedOfficers: 0, paidClubs: 0 };
    }
    const isPaid = (c['Arrears'] !== 'Yes');
    const isReported = (c['Officers'] === 'Yes');
    if (isPaid) distCompMap[dist].paidClubs++;
    if (isReported) distCompMap[dist].reportedOfficers++;
    if (isPaid && isReported) distCompMap[dist].compliantClubs++;
});

Object.keys(summary.zones).forEach(z => {
    const zoneData = summary.zones[z];
    Object.keys(zoneData.districts).forEach(d => {
        const curr = zoneData.districts[d];
        const comp = distCompMap[d] || { compliantClubs: 0, reportedOfficers: 0, paidClubs: 0 };
        curr.compliantClubs = comp.compliantClubs;
        curr.reportedOfficers = comp.reportedOfficers;
        curr.paidClubs = comp.paidClubs;
        zoneData.stats.compliantClubs = (zoneData.stats.compliantClubs || 0) + comp.compliantClubs;
        zoneData.stats.reportedOfficers = (zoneData.stats.reportedOfficers || 0) + comp.reportedOfficers;
        zoneData.stats.paidClubs = (zoneData.stats.paidClubs || 0) + comp.paidClubs;
        summary.overall.compliantClubs = (summary.overall.compliantClubs || 0) + comp.compliantClubs;
        summary.overall.reportedOfficers = (summary.overall.reportedOfficers || 0) + comp.reportedOfficers;
        summary.overall.paidClubs = (summary.overall.paidClubs || 0) + comp.paidClubs;
    });
});

const dashboardData = {
    current: summary,
    previous: prevSummary,
    dataAsOf: DATA_AS_OF_DATE,
    lastUpdated: DATA_AS_OF_DATE
};

// Create Unified Data Model for Deep Cross-Filtering
const unifiedMap = new Map();

arrearsSheet.forEach(c => {
    const id = c['NF Cust Number'];
    if (!id) return;
    const outstandingUSD = parseCurrency(c[' USD Outstanding ']);
    const outstandingINR = Math.round(outstandingUSD * CURRENT_EXCHANGE_RATE);
    const sponsor = sponsorMap.get(String(id).trim()) || (c['Sponsor Clubs'] !== 'None Reported' ? (c['Sponsor Clubs'] || '') : '');
    unifiedMap.set(id, {
        id: id,
        name: c['Club Name'],
        zone: c['RI Zone'],
        district: c['District'],
        base: c['Club Base'] || 'Unknown',
        sponsorClubs: sponsor,
        'Sponsor Clubs': sponsor,
        isArrears: true,
        outstanding: outstandingINR,
        outstandingUSD: outstandingUSD,
        outstandingINR: outstandingINR,
        isAtRisk: outstandingUSD >= 75,
        isNoOfficers: false
    });
});

noOfficersSheet.forEach(c => {
    const id = c['Club ID'];
    if (!id) return;
    const sponsor = sponsorMap.get(String(id).trim()) || (c['Sponsor Clubs'] !== 'None Reported' ? (c['Sponsor Clubs'] || '') : '');
    if (unifiedMap.has(id)) {
        const existing = unifiedMap.get(id);
        existing.isNoOfficers = true;
        if (!existing.sponsorClubs || existing.sponsorClubs === 'None Reported') {
            existing.sponsorClubs = sponsor;
            existing['Sponsor Clubs'] = sponsor;
        }
    } else {
        unifiedMap.set(id, {
            id: id,
            name: c['Rotaract Club Name'],
            zone: c['RI Zone'],
            district: c['District'],
            base: c['Club Base'] || 'Unknown',
            sponsorClubs: sponsor,
            'Sponsor Clubs': sponsor,
            isArrears: false,
            outstanding: 0,
            outstandingUSD: 0,
            outstandingINR: 0,
            isAtRisk: false,
            isNoOfficers: true
        });
    }
});

const unifiedIssuesSheet = Array.from(unifiedMap.values());

fs.writeFileSync('data/dashboard_summary.json', JSON.stringify(dashboardData, null, 2));
console.log('Saved data/dashboard_summary.json');

// Export CSV
function exportToCsv(data, filename) {
    if (data.length === 0) return;
    const wb = xlsx.utils.book_new();
    const ws = xlsx.utils.json_to_sheet(data);
    xlsx.utils.book_append_sheet(wb, ws, "Data");
    xlsx.writeFile(wb, filename);
    console.log(`Saved ${filename}`);
}

const sortByDistrict = (arr, key = 'District') => arr.sort((a, b) => {
    const d1 = String(a[key] || '');
    const d2 = String(b[key] || '');
    return d1.localeCompare(d2, undefined, { numeric: true });
});

sortByDistrict(zoneSheet, 'RI District');
sortByDistrict(arrearsSheet);
sortByDistrict(noOfficersSheet);
sortByDistrict(rotaryNoSponsorSheet);
sortByDistrict(rotaryNoInteractSheet);
sortByDistrict(unifiedIssuesSheet, 'RI District'); // unified issues uses RI District
sortByDistrict(allClubsSheet);
sortByDistrict(trfSheet);
sortByDistrict(newClubsSheet);
sortByDistrict(districtOfficersSheet);

exportToCsv(zoneSheet, 'data/zone_summary.csv');
exportToCsv(arrearsSheet, 'data/arrears.csv');
exportToCsv(noOfficersSheet, 'data/no_officers.csv');
exportToCsv(rotaryNoSponsorSheet, 'data/rotary_no_sponsor.csv');
exportToCsv(rotaryNoInteractSheet, 'data/rotary_no_interact.csv');
exportToCsv(allClubsSheet, 'data/all_clubs.csv');
exportToCsv(trfSheet, 'data/trf_contributions.csv');
exportToCsv(newClubsSheet, 'data/new_clubs.csv');

fs.writeFileSync('data/arrears.json', JSON.stringify(arrearsSheet, null, 2));
fs.writeFileSync('data/no_officers.json', JSON.stringify(noOfficersSheet, null, 2));
fs.writeFileSync('data/rotary_no_sponsor.json', JSON.stringify(rotaryNoSponsorSheet, null, 2));
fs.writeFileSync('data/rotary_no_interact.json', JSON.stringify(rotaryNoInteractSheet, null, 2));
fs.writeFileSync('data/unified_issues.json', JSON.stringify(unifiedIssuesSheet, null, 2));
fs.writeFileSync('data/zone_summary.json', JSON.stringify(zoneSheet, null, 2));
fs.writeFileSync('data/all_clubs.json', JSON.stringify(allClubsSheet, null, 2));
fs.writeFileSync('data/trf_contributions.json', JSON.stringify(trfSheet, null, 2));
fs.writeFileSync('data/new_clubs.json', JSON.stringify(newClubsSheet, null, 2));
fs.writeFileSync('data/district_officers.json', JSON.stringify(districtOfficersSheet, null, 2));

const baselineComplianceTotals = {
    arrearsTerminated: 0,
    arrearsResolved: 0,
    arrearsStillOpen: 0,
    noOfficersTerminated: 0,
    noOfficersResolved: 0,
    noOfficersStillOpen: 0,
    otherTerminated: 0,
    uniqueTerminatedClubs: 0
};
const uniqueTerminatedIds = new Set();
baselineComplianceClubs.forEach(c => {
    if (c.cohort === 'arrears') {
        if (c.outcome === 'terminated') baselineComplianceTotals.arrearsTerminated += 1;
        else if (c.outcome === 'resolved') baselineComplianceTotals.arrearsResolved += 1;
        else baselineComplianceTotals.arrearsStillOpen += 1;
    } else if (c.cohort === 'missing_officers') {
        if (c.outcome === 'terminated') baselineComplianceTotals.noOfficersTerminated += 1;
        else if (c.outcome === 'resolved') baselineComplianceTotals.noOfficersResolved += 1;
        else baselineComplianceTotals.noOfficersStillOpen += 1;
    } else if (c.cohort === 'other' && c.outcome === 'terminated') {
        baselineComplianceTotals.otherTerminated += 1;
    }
    if (c.outcome === 'terminated' && c.id) uniqueTerminatedIds.add(String(c.id));
});
baselineComplianceTotals.uniqueTerminatedClubs = uniqueTerminatedIds.size;
baselineComplianceClubs.sort((a, b) => {
    const d = String(a.district || '').localeCompare(String(b.district || ''), undefined, { numeric: true });
    if (d !== 0) return d;
    return String(a.name || '').localeCompare(String(b.name || ''));
});
const baselineCompliancePayload = {
    baselineDate: metadata.baselineDate || '1 July 2026',
    dataAsOf: DATA_AS_OF_DATE,
    note: 'Full-roster terminations = July club roster minus today active. Cohort Other = no July arrears/missing-officer issue. Arrears/officer resolved and still_open remain compliance-cohort only. Terminated means left active roster for any reason (not counted as resolution).',
    totals: baselineComplianceTotals,
    clubs: baselineComplianceClubs
};
fs.writeFileSync('data/baseline_compliance_outcomes.json', JSON.stringify(baselineCompliancePayload, null, 2));
console.log(`Saved data/baseline_compliance_outcomes.json (${baselineComplianceClubs.length} club-cohort rows).`);
exportToCsv(baselineComplianceClubs, 'data/baseline_compliance_outcomes.csv');

let totalWorldwideClubs = 0;
let totalWorldwideMembers = 0;
const worldwideZoneMap = {};

rotaractByDistrictSheet.forEach(currRow => {
    const dist = (currRow['District'] || '').toString().trim();
    const currClubs = parseInt(currRow['Total Active Rotaract Clubs']) || 0;
    const currMembers = parseInt(currRow['Total Reported Members']) || 0;
    const zoneRaw = (currRow['Zone'] || '').toString().trim();
    const zoneKey = zoneRaw.toLowerCase().startsWith('zone') ? zoneRaw : (zoneRaw ? `Zone ${zoneRaw}` : 'Unknown');

    totalWorldwideClubs += currClubs;
    totalWorldwideMembers += currMembers;

    const prevClubs = prevJulyData[dist] ? prevJulyData[dist].clubs : 0;
    const prevMembers = prevJulyData[dist] ? prevJulyData[dist].members : 0;

    currRow['Clubs Growth Abs'] = currClubs - prevClubs;
    currRow['Members Growth Abs'] = currMembers - prevMembers;
    currRow['Clubs Growth (%)'] = prevClubs > 0 ? ((currClubs - prevClubs) / prevClubs) * 100 : (currClubs > 0 ? 100 : 0);
    currRow['Members Growth (%)'] = prevMembers > 0 ? ((currMembers - prevMembers) / prevMembers) * 100 : (currMembers > 0 ? 100 : 0);

    // Roll up to Zone (District-First)
    if (zoneRaw && zoneRaw !== 'Unknown') {
        if (!worldwideZoneMap[zoneKey]) {
            worldwideZoneMap[zoneKey] = {
                Zone: zoneKey,
                'Total Active Rotaract Clubs': 0,
                'Total Reported Members': 0,
                prevClubs: 0,
                prevMembers: 0
            };
        }
        worldwideZoneMap[zoneKey]['Total Active Rotaract Clubs'] += currClubs;
        worldwideZoneMap[zoneKey]['Total Reported Members'] += currMembers;
        worldwideZoneMap[zoneKey].prevClubs += prevClubs;
        worldwideZoneMap[zoneKey].prevMembers += prevMembers;
    }
});

const rotaractByZoneSheet = Object.values(worldwideZoneMap).map(z => {
    const clubsGrowthAbs = z['Total Active Rotaract Clubs'] - z.prevClubs;
    const membersGrowthAbs = z['Total Reported Members'] - z.prevMembers;
    const clubsGrowthPct = z.prevClubs > 0 ? (clubsGrowthAbs / z.prevClubs) * 100 : 0;
    const membersGrowthPct = z.prevMembers > 0 ? (membersGrowthAbs / z.prevMembers) * 100 : 0;
    return {
        Zone: z.Zone,
        'Total Active Rotaract Clubs': z['Total Active Rotaract Clubs'],
        'Total Reported Members': z['Total Reported Members'],
        'Clubs Growth Abs': clubsGrowthAbs,
        'Members Growth Abs': membersGrowthAbs,
        'Clubs Growth (%)': clubsGrowthPct,
        'Members Growth (%)': membersGrowthPct
    };
});

// Process Country Growth from 1julyCountries.csv
const getCountryName = (row) => (row['Country'] || row[' '] || row['Country/Geographic Area'] || '').toString().trim();

rotaractByCountrySheet.forEach(currRow => {
    const countryName = getCountryName(currRow);
    const currClubs = parseInt(currRow['Total Active Rotaract Clubs']) || 0;
    const currMembers = parseInt(currRow['Total Reported Members']) || 0;

    const prev = prevJulyCountryData[countryName.toLowerCase()];
    const prevClubs = prev ? prev.clubs : 0;
    const prevMembers = prev ? prev.members : 0;

    currRow['Clubs Growth Abs'] = currClubs - prevClubs;
    currRow['Members Growth Abs'] = currMembers - prevMembers;
    currRow['Clubs Growth (%)'] = prevClubs > 0 ? ((currClubs - prevClubs) / prevClubs) * 100 : (currClubs > 0 ? 100 : 0);
    currRow['Members Growth (%)'] = prevMembers > 0 ? ((currMembers - prevMembers) / prevMembers) * 100 : (currMembers > 0 ? 100 : 0);
});

// Process Worldwide Interact Data from Interact by District & 1july.csv
let totalWorldwideActiveInteractClubs = 0;
let totalWorldwideSuspendedInteractClubs = 0;
let totalWorldwideInteractClubs = 0;
let prevTotalWorldwideInteractClubs = 0;
const worldwideInteractZoneMap = {};

const interactDistrictData = interactByDistrictSheet.filter(d => d['District'] && String(d['District']) !== '-1').map(currRow => {
    const dist = String(currRow['District']).trim();
    const currActive = parseInt(currRow['Total Active Interact Clubs']) || 0;
    const currSuspended = parseInt(currRow['Total Suspended Interact Clubs']) || 0;
    const currTotal = currActive + currSuspended;
    const zoneRaw = (currRow['Zone'] || '').toString().trim();
    const zoneKey = zoneRaw.toLowerCase().startsWith('zone') ? zoneRaw : (zoneRaw ? `Zone ${zoneRaw}` : 'Unknown');

    totalWorldwideActiveInteractClubs += currActive;
    totalWorldwideSuspendedInteractClubs += currSuspended;
    totalWorldwideInteractClubs += currTotal;

    const prevInteract = prevJulyData[dist] ? prevJulyData[dist].interactClubs : 0;
    prevTotalWorldwideInteractClubs += prevInteract;

    const growthAbs = currTotal - prevInteract;
    const growthPct = prevInteract > 0 ? Number(((growthAbs / prevInteract) * 100).toFixed(1)) : (currTotal > 0 ? 100 : 0);

    if (zoneRaw && zoneRaw !== 'Unknown') {
        if (!worldwideInteractZoneMap[zoneKey]) {
            worldwideInteractZoneMap[zoneKey] = {
                Zone: zoneKey,
                'Total Active Interact Clubs': 0,
                'Total Suspended Interact Clubs': 0,
                'Total Interact Clubs': 0,
                prevInteract: 0
            };
        }
        worldwideInteractZoneMap[zoneKey]['Total Active Interact Clubs'] += currActive;
        worldwideInteractZoneMap[zoneKey]['Total Suspended Interact Clubs'] += currSuspended;
        worldwideInteractZoneMap[zoneKey]['Total Interact Clubs'] += currTotal;
        worldwideInteractZoneMap[zoneKey].prevInteract += prevInteract;
    }

    return {
        District: dist,
        Zone: zoneKey,
        'Total Active Interact Clubs': currActive,
        'Total Suspended Interact Clubs': currSuspended,
        'Total Interact Clubs': currTotal,
        'Interact Growth Abs': growthAbs,
        'Interact Growth (%)': growthPct
    };
});

const interactZoneData = Object.values(worldwideInteractZoneMap).map(z => {
    const growthAbs = z['Total Interact Clubs'] - z.prevInteract;
    const growthPct = z.prevInteract > 0 ? Number(((growthAbs / z.prevInteract) * 100).toFixed(1)) : 0;
    return {
        Zone: z.Zone,
        'Total Active Interact Clubs': z['Total Active Interact Clubs'],
        'Total Suspended Interact Clubs': z['Total Suspended Interact Clubs'],
        'Total Interact Clubs': z['Total Interact Clubs'],
        'Interact Growth Abs': growthAbs,
        'Interact Growth (%)': growthPct
    };
});

function calcDelta(curr, prev) {
    if (!prev) return { text: 'New', type: 'positive', baseline: 'vs July 1st' };
    const diff = curr - prev;
    if (diff === 0) return { text: 'No change', type: 'neutral', baseline: 'vs July 1st' };
    const pct = ((Math.abs(diff) / prev) * 100).toFixed(1);
    return {
        text: `${diff > 0 ? '+' : '-'}${Math.abs(diff).toFixed(curr % 1 !== 0 ? 3 : 0)} (${pct}%)`,
        type: diff > 0 ? 'positive' : 'negative',
        baseline: 'vs July 1st'
    };
}

const avgMembersPerClub = totalWorldwideClubs > 0 ? parseFloat((totalWorldwideMembers / totalWorldwideClubs).toFixed(3)) : 0;
const prevAvgMembersPerClub = prevWorldwideClubs > 0 ? parseFloat((prevWorldwideMembers / prevWorldwideClubs).toFixed(3)) : 0;

// Process New Clubs Worldwide Data
const newClubsDistrictData = (newClubsByDistrictSheet || [])
    .map(r => ({
        District: (r['District'] || '').toString().trim(),
        Zone: (r['Zone'] || '').toString().trim(),
        newClubs: parseInt(r['Rotaract']) || 0,
        commNewClubs: parseInt(r['Community - Based']) || 0,
        univNewClubs: parseInt(r['University - Based']) || 0
    }))
    .filter(r => r.District && r.District !== '0');

const newClubsCountryData = (newClubsByCountrySheet || [])
    .map(r => ({
        Country: (r['Country'] || '').toString().trim(),
        newClubs: parseInt(r['Rotaract']) || 0,
        commNewClubs: parseInt(r['Community - Based']) || 0,
        univNewClubs: parseInt(r['University - Based']) || 0
    }))
    .filter(r => r.Country && r.Country !== '');

const zoneNewClubsAgg = {};
(newClubsByZoneSheet || []).forEach(r => {
    const zNum = (r['ZONE'] ?? r['Zone'] ?? '').toString().trim();
    if (!zNum || zNum === '0') return;
    const zKey = zNum.startsWith('Zone') ? zNum : `Zone ${zNum}`;
    if (!zoneNewClubsAgg[zKey]) {
        zoneNewClubsAgg[zKey] = {
            Zone: zKey,
            newClubs: 0,
            commNewClubs: 0,
            univNewClubs: 0
        };
    }
    zoneNewClubsAgg[zKey].newClubs += parseInt(r['Rotaract']) || 0;
    zoneNewClubsAgg[zKey].commNewClubs += parseInt(r['Community - Based']) || 0;
    zoneNewClubsAgg[zKey].univNewClubs += parseInt(r['University - Based']) || 0;
});
const newClubsZoneData = Object.values(zoneNewClubsAgg);

const totalWorldwideNewClubs = newClubsDistrictData.reduce((sum, r) => sum + r.newClubs, 0);

// Process Worldwide Rotaract Clubs
const worldwideClubs = (worldwideClubsSheet || [])
    .map(r => ({
        clubId: String(r['Rotaract Club ID'] || '').trim(),
        clubName: (r['Rotaract Club Name'] || '').toString().trim(),
        district: (r['District'] || '').toString().trim(),
        country: (r['Country/Geographic Area'] || '').toString().trim(),
        base: (r['Rotaract Club Base'] || '').toString().trim() || 'Unknown',
        status: (r['Rotaract Club Status'] || '').toString().trim() || 'Active',
        members: parseInt(r['Total Reported Members']) || 0,
        reportedTerm: (r['President /Advisor Term Reported'] || '').toString().trim(),
        sponsorClubs: (r['Sponsor Clubs'] || '').toString().trim()
    }))
    .filter(c => c.clubName || c.clubId)
    .sort((a, b) => b.members - a.members);

let commRank = 1;
let univRank = 1;
worldwideClubs.forEach((c, idx) => {
    c.worldwideRank = idx + 1;
    const baseLower = c.base.toLowerCase();
    if (baseLower === 'community') {
        c.baseRank = commRank++;
    } else if (baseLower === 'university') {
        c.baseRank = univRank++;
    }
});

const topClubsWorldwide = worldwideClubs.slice(0, 100);
const topCommunityClubsWorldwide = worldwideClubs.filter(c => c.base.toLowerCase() === 'community').slice(0, 100);
const topUniversityClubsWorldwide = worldwideClubs.filter(c => c.base.toLowerCase() === 'university').slice(0, 100);

fs.writeFileSync('data/worldwide_clubs.json', JSON.stringify(worldwideClubs, null, 2));

const worldwideSummary = {
    totalClubs: totalWorldwideClubs,
    totalClubsDelta: prevWorldwideClubs > 0 ? calcDelta(totalWorldwideClubs, prevWorldwideClubs) : null,
    totalMembers: totalWorldwideMembers,
    totalMembersDelta: prevWorldwideMembers > 0 ? calcDelta(totalWorldwideMembers, prevWorldwideMembers) : null,
    totalNewClubs: totalWorldwideNewClubs,
    avgMembersPerClub: avgMembersPerClub,
    avgMembersDelta: prevAvgMembersPerClub > 0 ? calcDelta(avgMembersPerClub, prevAvgMembersPerClub) : null,
    totalInteractClubs: totalWorldwideInteractClubs,
    totalActiveInteractClubs: totalWorldwideActiveInteractClubs,
    totalSuspendedInteractClubs: totalWorldwideSuspendedInteractClubs,
    totalInteractDelta: prevTotalWorldwideInteractClubs > 0 ? calcDelta(totalWorldwideInteractClubs, prevTotalWorldwideInteractClubs) : null,
    countryData: rotaractByCountrySheet,
    districtData: rotaractByDistrictSheet,
    zoneData: rotaractByZoneSheet,
    interactDistrictData: interactDistrictData,
    interactZoneData: interactZoneData,
    newClubsDistrictData: newClubsDistrictData,
    newClubsCountryData: newClubsCountryData,
    newClubsZoneData: newClubsZoneData,
    topClubsWorldwide: topClubsWorldwide,
    topCommunityClubsWorldwide: topCommunityClubsWorldwide,
    topUniversityClubsWorldwide: topUniversityClubsWorldwide,
    totalCommunityClubsWorldwide: commRank - 1,
    totalUniversityClubsWorldwide: univRank - 1,
    dataAsOf: DATA_AS_OF_DATE,
    lastUpdated: DATA_AS_OF_DATE
};

fs.writeFileSync('data/worldwide_summary.json', JSON.stringify(worldwideSummary, null, 2));

console.log('Data generation complete.');
