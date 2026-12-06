import { getDistrictData, getUnifiedIssues, getZoneSummary, getArrears, getNoOfficers, getRotaryNoSponsor, getRotaryNoInteract, getDashboardSummary, getDistrictOfficers, getNewClubs, getTRFContributions, getAllClubs } from '@/lib/api';
import MetricCard from '@/components/ui/MetricCard';
import Link from 'next/link';
import DistrictTable from '@/components/tables/DistrictTable';
import GlobalTables from '@/components/tables/GlobalTables';
import BarChart from '@/components/charts/BarChart';
import ClubLeaderboardsSection from '@/components/sections/ClubLeaderboardsSection';
import JsonLd from '@/components/seo/JsonLd';
import Breadcrumbs from '@/components/ui/Breadcrumbs';
import SectionJumpBar from '@/components/ui/SectionJumpBar';

export const revalidate = false; // build-time static, regenerated on next build

export async function generateStaticParams() {
    // Generate static pages for all districts
    const zoneTableData = getZoneSummary() || [];
    const districtSet = new Set();
    zoneTableData.forEach(item => {
        const dist = item['RI District']?.toString()?.trim();
        if (dist) districtSet.add(dist);
    });
    return Array.from(districtSet).map(dist => ({ districtId: dist }));
}

export async function generateMetadata({ params }) {
    const { districtId } = await params;
    const districtData = await getDistrictData(districtId);
    const stats = districtData?.stats || {};
    const zoneName = districtData?.zone || 'South Asia';
    const clubsCount = stats.totalClubs ? `${stats.totalClubs.toLocaleString()} clubs` : 'clubs';
    const membersCount = stats.totalMembers ? `${stats.totalMembers.toLocaleString()} members` : 'members';

    const districtTitle = `District ${districtId}`;

    return {
        title: districtTitle,
        description: `Official performance metrics for Rotary/Rotaract District ${districtId} (${zoneName}): ${clubsCount}, ${membersCount}, TRF giving, dues compliance, and full club directory.`,
        alternates: {
            canonical: `https://insights.rsamdio.org/district/${districtId}`,
        },
        openGraph: {
            title: `${districtTitle} | Insights | Rotaract South Asia MDIO`,
            description: `Official performance metrics for Rotary/Rotaract District ${districtId} (${zoneName}): ${clubsCount}, ${membersCount}.`,
            url: `https://insights.rsamdio.org/district/${districtId}`,
            siteName: 'Rotaract South Asia MDIO Insights',
            images: [
                {
                    url: '/rsamdio.webp',
                    width: 1200,
                    height: 630,
                    alt: `${districtTitle} | Insights | Rotaract South Asia MDIO`,
                },
            ],
            type: 'website',
        },
        twitter: {
            card: 'summary_large_image',
            site: '@rsa_mdio',
            creator: '@rsa_mdio',
            title: `${districtTitle} | Insights | Rotaract South Asia MDIO`,
            description: `Official performance metrics for Rotary/Rotaract District ${districtId} (${zoneName}): ${clubsCount}, ${membersCount}.`,
            images: ['/rsamdio.webp'],
        },
    };
}

export default async function DistrictPage({ params }) {
    const { districtId } = await params;
    const districtData = await getDistrictData(districtId);
    
    if (!districtData) {
        return (
            <div style={{ padding: '40px 20px', maxWidth: '800px', margin: '0 auto', textAlign: 'center' }}>
                <div className="card" style={{ padding: '50px 30px' }}>
                    <div style={{ fontSize: '48px', marginBottom: '15px' }}>🔍</div>
                    <h2 style={{ margin: '0 0 10px 0', color: 'var(--text-main)' }}>District Not Found</h2>
                    <p style={{ color: 'var(--text-muted)', marginBottom: '25px' }}>
                        District <strong>{districtId}</strong> could not be located in the master directory for Zones 4, 5, 6 & 7.
                    </p>
                    <Link 
                        href="/" 
                        style={{ display: 'inline-block', background: 'var(--primary)', color: '#fff', padding: '10px 20px', borderRadius: '6px', textDecoration: 'none', fontWeight: 600 }}
                    >
                        ← Back to South Asia Dashboard
                    </Link>
                </div>
            </div>
        );
    }
    
    const stats = districtData.stats;
    const allIssues = await getUnifiedIssues();
    
    // Filter clubs for this district
    const districtClubs = allIssues.filter(c => c.district.toString() === districtId.toString());

    const penGood = stats.totalRotary ? Math.round((stats.rotaryWithSponsor / stats.totalRotary) * 100) : 0;
    const penBad = stats.totalRotary ? Math.round((stats.rotaryWithoutSponsor / stats.totalRotary) * 100) : 0;

    const allZoneTableData = await getZoneSummary() || [];
    const allArrearsData = await getArrears() || [];
    const allOfficersData = await getNoOfficers() || [];
    const allRotaryData = await getRotaryNoSponsor() || [];
    const allRotaryNoInteractData = await getRotaryNoInteract() || [];
    const allNewClubs = await getNewClubs() || [];
    const allTrfData = await getTRFContributions() || [];
    const allClubsRoster = await getAllClubs() || [];

    const prevSummary = await getDashboardSummary();
    let prevDistrictStats = null;
    
    if (prevSummary && prevSummary.previous && prevSummary.previous.zones) {
        Object.keys(prevSummary.previous.zones).forEach(z => {
            if (prevSummary.previous.zones[z].districts && prevSummary.previous.zones[z].districts[districtId]) {
                prevDistrictStats = prevSummary.previous.zones[z].districts[districtId];
            }
        });
    }

    const getDelta = (key, format = 'number') => {
        if (!prevDistrictStats || (!prevDistrictStats[key] && prevDistrictStats[key] !== 0)) return null;
        const diff = stats[key] - prevDistrictStats[key];
        if (diff === 0) return null;
        
        const pct = prevDistrictStats[key] ? Math.abs((diff / prevDistrictStats[key]) * 100).toFixed(1) : 0;
        const isGood = key === 'totalClubs' || key === 'totalMembers' || key === 'totalRotary' || key === 'totalInteractClubs' ? diff > 0 : diff < 0; 
        
        const arrow = diff > 0 ? '↑' : '↓';
        const absDiff = Math.abs(diff);
        let diffStr = absDiff.toLocaleString();
        if (format === 'inr') {
            diffStr = `₹${Math.round(absDiff).toLocaleString('en-IN')}`;
        } else if (format === 'usd') {
            diffStr = `$${absDiff.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        }

        const textStr = `${arrow} ${diffStr} (${pct}%)`;
        return { text: textStr, type: isGood ? 'positive' : 'negative', baseline: 'vs July 1' };
    };

    const getComplianceComparison = (resolvedKey, terminatedKey) => {
        if (!prevDistrictStats) return null;
        const resolved = prevDistrictStats[resolvedKey] || 0;
        const terminated = prevDistrictStats[terminatedKey] || 0;
        if (!resolved && !terminated) return null;
        return { resolved, terminated, baseline: 'vs July 1' };
    };

    const formatClubsShareValue = (count) => {
        const share = stats.totalClubs > 0
            ? ((count / stats.totalClubs) * 100).toFixed(1)
            : '0.0';
        return (
            <>
                {(count || 0).toLocaleString()}
                <span className="value-unit"> clubs</span>
                <span className="value-share"> ({share}%)</span>
            </>
        );
    };

    const zoneTableData = allZoneTableData.filter(z => z['RI District'].toString() === districtId.toString());
    const arrearsData = allArrearsData.filter(c => c.District.toString() === districtId.toString());
    const officersData = allOfficersData.filter(c => c.District.toString() === districtId.toString());
    const rotaryData = allRotaryData.filter(c => c.District.toString() === districtId.toString());
    const rotaryNoInteractData = allRotaryNoInteractData.filter(c => c.District.toString() === districtId.toString());
    const newClubsData = allNewClubs.filter(c => c.District.toString() === districtId.toString());
    const trfData = allTrfData.filter(c => c.District.toString() === districtId.toString());
    const allClubsData = allClubsRoster.filter(c => c.District.toString() === districtId.toString());
    
    const allOfficersList = await getDistrictOfficers() || [];
    const distLeadership = allOfficersList.find(r => r.District.toString() === districtId.toString());

    const atRiskUniv = arrearsData.filter(c => Number(c[' USD Outstanding '] || 0) >= 75 && (c['Club Base'] || '').toLowerCase().includes('university')).length;
    const atRiskComm = arrearsData.filter(c => Number(c[' USD Outstanding '] || 0) >= 75 && (c['Club Base'] || '').toLowerCase().includes('community')).length;

    const demographicsBaseChart = {
        labels: ['University', 'Community'],
        datasets: [{
            label: 'Total Clubs',
            data: [stats.totalUniv, stats.totalComm],
            backgroundColor: ['#1a73e8', '#1e8e3e'],
            borderRadius: 6
        }]
    };

    const membersBaseChart = {
        labels: ['University', 'Community'],
        datasets: [{
            label: 'Total Members',
            data: [stats.membersUniv, stats.membersComm],
            backgroundColor: ['#1a73e8', '#f9ab00'],
            borderRadius: 6
        }]
    };

    const trfFundChart = {
        labels: ['Annual', 'PolioPlus', 'Endowment', 'Other'],
        datasets: [{
            label: 'Contributions (USD)',
            data: [stats.trfAnnualUSD, stats.trfPolioUSD, stats.trfEndowmentUSD, stats.trfOtherUSD],
            backgroundColor: ['#1a73e8', '#d93025', '#9c27b0', '#00acc1'],
            borderRadius: 6
        }]
    };

    const arrearsBaseChart = {
        labels: ['University', 'Community'],
        datasets: [{
            label: 'Clubs in Arrears',
            data: [stats.arrUniv, stats.arrComm],
            backgroundColor: ['#1a73e8', '#f9ab00'],
            borderRadius: 6
        }]
    };

    const officersBaseChart = {
        labels: ['University', 'Community'],
        datasets: [{
            label: 'Clubs missing Officers',
            data: [stats.noOffUniv, stats.noOffComm],
            backgroundColor: ['#d93025', '#8e24aa'],
            borderRadius: 6
        }]
    };
    
    const termBaseChart = {
        labels: ['University', 'Community'],
        datasets: [{
            label: 'At Risk of Termination',
            data: [atRiskUniv, atRiskComm],
            backgroundColor: ['#d93025', '#c5221f'],
            borderRadius: 6
        }]
    };

    const avgMembers = stats.totalClubs > 0 ? (stats.totalMembers / stats.totalClubs) : 0;
    const prevAvgMembers = prevDistrictStats?.totalClubs > 0 ? (prevDistrictStats.totalMembers / prevDistrictStats.totalClubs) : 0;
    
    let avgDelta = null;
    if (prevAvgMembers) {
        const diff = avgMembers - prevAvgMembers;
        if (diff !== 0) {
            const pct = Math.abs((diff / prevAvgMembers) * 100).toFixed(1);
            const isGood = diff > 0;
            const arrow = diff > 0 ? '↑' : '↓';
            const absDiff = Math.abs(diff);
            const diffStr = absDiff.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 });
            const textStr = `${arrow} ${diffStr} (${pct}%)`;
            avgDelta = { text: textStr, type: isGood ? 'positive' : 'negative', baseline: 'vs July 1' };
        }
    }

    const activeInteract = (stats.totalInteractClubs || 0) - (stats.suspendedInteractClubs || 0);
    const activeInteractPct = stats.totalInteractClubs > 0 ? Math.round((activeInteract / stats.totalInteractClubs) * 100) : 0;
    const rotaractSponsorPct = stats.totalClubs > 0 ? ((stats.rotaractWithInteract / stats.totalClubs) * 100).toFixed(1) : 0;

    const zoneNum = districtData.zone ? districtData.zone.replace(/[^0-9]/g, '') : '';
    const districtSchema = {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        '@id': `https://insights.rsamdio.org/district/${districtId}#webpage`,
        url: `https://insights.rsamdio.org/district/${districtId}`,
        name: `District ${districtId} | Insights | Rotaract South Asia MDIO`,
        description: `Official performance metrics and club directory for District ${districtId} (${districtData.zone}).`,
        breadcrumb: {
            '@type': 'BreadcrumbList',
            itemListElement: [
                {
                    '@type': 'ListItem',
                    position: 1,
                    name: 'Home',
                    item: 'https://insights.rsamdio.org',
                },
                {
                    '@type': 'ListItem',
                    position: 2,
                    name: districtData.zone,
                    item: `https://insights.rsamdio.org/zone/${zoneNum}`,
                },
                {
                    '@type': 'ListItem',
                    position: 3,
                    name: `District ${districtId}`,
                    item: `https://insights.rsamdio.org/district/${districtId}`,
                },
            ],
        },
        about: {
            '@type': 'AdministrativeArea',
            name: `Rotary District ${districtId}`,
            description: `Rotary & Rotaract District ${districtId} under ${districtData.zone}.`,
        },
    };

    const jumpItems = [
        { id: 'section-summary', label: 'Overview' },
        { id: 'section-compliance', label: 'Dues & Officers' },
        { id: 'section-charts', label: 'Top Charts' },
        { id: 'section-tables', label: 'Tables' },
    ];
    const zoneHref = `/zone/${String(districtData.zone || '').replace(/^Zone\s*/i, '')}`;
    const tablesHref = (tab) => `/district/${districtId}?tab=${tab}#section-tables`;

    return (
        <div style={{ animation: 'fadeIn 0.5s ease-out' }}>
            <JsonLd schema={districtSchema} />
            <Breadcrumbs items={[
                { label: 'Home', href: '/' },
                { label: districtData.zone, href: zoneHref },
                { label: `District ${districtId}` },
            ]} />
            <SectionJumpBar items={jumpItems} />
            <div id="section-summary" className="page-section-anchor">
            <h2 className="section-title" style={{ marginTop: 0 }}>Overview - District {districtId}</h2>
            
            {distLeadership && (
                <section className="metrics-grid three-cols leadership-grid" aria-label="District leadership">
                    <div className="card leadership-role">
                        <h3>District Governor (DG)</h3>
                        <div className="leadership-name">{distLeadership['DG'] || 'Unknown'}</div>
                    </div>
                    <div className="card leadership-role">
                        <h3>District Rotaract Representative (DRR)</h3>
                        <div className="leadership-name">{distLeadership['DRR'] || 'Unknown'}</div>
                    </div>
                    <div className="card leadership-role">
                        <h3>District Rotaract Committee Chair (DRC)</h3>
                        <div className="leadership-name">{distLeadership['DRC'] || 'Unknown'}</div>
                    </div>
                </section>
            )}
            
            <section className="metrics-grid three-cols" style={{ marginBottom: '20px' }}>
                <MetricCard title="Total Rotaract Clubs" value={stats.totalClubs?.toLocaleString()} trend={getDelta('totalClubs')} delay={0.05} />
                <MetricCard title="Total Members" value={stats.totalMembers?.toLocaleString()} trend={getDelta('totalMembers')} delay={0.1} />
                <MetricCard title="Average Members per Club" value={avgMembers.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} trend={avgDelta} delay={0.15} />
                <MetricCard title="Newly Chartered Clubs" value={stats.newTotalClubs?.toLocaleString()} delay={0.2} />
                <MetricCard title="Clubs Giving to The Rotary Foundation" value={stats.trfClubs?.toLocaleString()} delay={0.25} />
                <MetricCard title="Total Foundation Giving (USD)" value={`$${stats.trfContributionsUSD?.toLocaleString()}`} delay={0.3} />
            </section>

            <h2 className="section-title">Club Types and Foundation Giving</h2>
            <section className="charts-grid three-cols" style={{ marginBottom: '40px' }}>
                <BarChart data={demographicsBaseChart} title="Clubs by Type" />
                <BarChart data={membersBaseChart} title="Members by Club Type" />
                <BarChart data={trfFundChart} title="Foundation Giving by Fund (USD)" />
            </section>

            <h2 className="section-title">Rotary Sponsorship of Rotaract</h2>
            <section className="metrics-grid three-cols" style={{ marginBottom: '40px' }}>
                <MetricCard title="Total Rotary Clubs" value={stats.totalRotary?.toLocaleString() || '0'} trend={getDelta('totalRotary')} delay={0.05} />
                <MetricCard title="Rotary with Sponsored Rotaract" value={stats.rotaryWithSponsor?.toLocaleString() || '0'} trend={{text: `${penGood}% Sponsor Rotaract`, type: 'positive'}} delay={0.1} />
                <MetricCard title="Rotary without a Rotaract Club" value={stats.rotaryWithoutSponsor?.toLocaleString() || '0'} trend={{text: `${penBad}% Without Rotaract`, type: 'negative'}} isWarning={true} delay={0.15} />
            </section>

            <h2 className="section-title">Interact Clubs and Sponsors</h2>
            <section className="metrics-grid four-cols" style={{ marginBottom: '40px' }}>
                <MetricCard title="Total Interact Clubs" value={stats.totalInteractClubs?.toLocaleString() || '0'} trend={getDelta('totalInteractClubs')} delay={0.05} />
                <MetricCard title="Active Interact Clubs" value={activeInteract.toLocaleString()} trend={{text: `${activeInteractPct}% Active`, type: 'positive'}} delay={0.1} />
                <MetricCard title="Rotary without an Interact Club" value={stats.rotaryWithoutInteract?.toLocaleString() || '0'} trend={stats.totalRotary ? {text: `${Math.round(((stats.rotaryWithoutInteract || 0) / stats.totalRotary) * 100)}% Without Interact`, type: 'negative'} : null} isWarning={true} delay={0.15} />
                <MetricCard title="Rotaract Sponsoring Interact" value={stats.rotaractWithInteract?.toLocaleString() || '0'} trend={{text: `${rotaractSponsorPct}% of Rotaract Clubs`, type: 'positive'}} delay={0.2} />
            </section>

            </div>

            <div id="section-compliance" className="page-section-anchor">
            <h2 className="section-title">Dues and Officer Reporting</h2>
            <section className="metrics-grid five-cols" style={{ marginBottom: '20px' }}>
                <MetricCard title="Unpaid Dues*" value={`₹${Math.round(stats.outstanding || 0).toLocaleString('en-IN')}`} trend={getDelta('outstanding', 'inr')} delay={0.05} />
                <MetricCard
                    title="Clubs in Arrears"
                    value={formatClubsShareValue(stats.arrearsClubs || 0)}
                    comparison={getComplianceComparison('arrearsResolved', 'arrearsTerminated')}
                    delay={0.1}
                    href={tablesHref('arrears')}
                />
                <MetricCard title="At Risk of Termination" value={stats.atRisk?.toLocaleString()} isWarning={true} trend={getDelta('atRisk')} delay={0.15} />
                <MetricCard
                    title="Clubs Missing Officer Reports"
                    value={formatClubsShareValue(stats.noOfficers || 0)}
                    comparison={getComplianceComparison('noOfficersResolved', 'noOfficersTerminated')}
                    delay={0.2}
                    href={tablesHref('officers')}
                />
                <MetricCard title="Suspended Interact Clubs" value={stats.suspendedInteractClubs?.toLocaleString() || '0'} trend={stats.totalInteractClubs ? {text: `${Math.round(((stats.suspendedInteractClubs || 0) / stats.totalInteractClubs) * 100)}% of Interact`, type: 'negative'} : null} isWarning={true} delay={0.25} />
            </section>
            
            <section className="charts-grid three-cols" style={{ marginBottom: '40px' }}>
                <BarChart data={termBaseChart} title="At Risk of Termination by Base" />
                <BarChart data={arrearsBaseChart} title="Clubs with Unpaid Dues by Club Type" />
                <BarChart data={officersBaseChart} title="Clubs Missing Officer Reports by Club Type" />
            </section>
            </div>
            
            <div id="section-charts" className="page-section-anchor">
            <ClubLeaderboardsSection 
                allClubsData={allClubsData} 
                trfData={trfData} 
                arrearsData={arrearsData} 
            />
            </div>
            
            <h2 className="section-title">Clubs with Issues in District {districtId}</h2>
            <DistrictTable districtClubs={districtClubs} />

            <div id="section-tables" className="page-section-anchor">
            <h2 className="section-title" style={{ marginTop: '40px' }}>District and Club Tables - District {districtId}</h2>
            <GlobalTables 
                zoneTableData={zoneTableData}
                zone={districtData.zone}
                district={districtId}
                arrearsData={arrearsData} 
                officersData={officersData} 
                rotaryData={rotaryData} 
                rotaryNoInteractData={rotaryNoInteractData}
                newClubsData={newClubsData}
                trfData={trfData}
                allClubsData={allClubsData}
            />
            </div>
        </div>
    );
}
