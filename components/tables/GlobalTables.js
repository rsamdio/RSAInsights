'use client';
import { Suspense, useState, useEffect, useRef } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import Tabs from '@/components/ui/Tabs';
import DataTable from './DataTable';
import Link from 'next/link';

const TAB_ALIASES = {
    summary: 'summary',
    districts: 'summary',
    district: 'summary',
    arrears: 'arrears',
    officers: 'officers',
    missing_officers: 'officers',
    rotary: 'rotary',
    rotary_no_interact: 'rotary_no_interact',
    new_clubs: 'new_clubs',
    trf: 'trf',
    all_clubs: 'all_clubs',
    terminated: 'terminated',
    terminated_clubs: 'terminated',
};

function LazyTabContent({ tabKey, initialData, columns, exportFilename, zone, district, cache }) {
    // Include schema version for tabs whose trimmed payload shape changed (growth / Other cohort).
    const schemaVersion = (tabKey === 'all_clubs' || tabKey === 'terminated') ? 'v2' : 'v1';
    const cacheKey = `${tabKey}:${schemaVersion}:${zone || 'all'}:${district || 'all'}`;
    const cachedData = cache?.current?.[cacheKey];

    const [data, setData] = useState(initialData || cachedData || null);
    const [loading, setLoading] = useState(!initialData && !cachedData);
    const [error, setError] = useState(null);
    const [retryCount, setRetryCount] = useState(0);

    useEffect(() => {
        if (initialData) {
            setData(initialData);
            setLoading(false);
            return;
        }

        if (cache?.current?.[cacheKey]) {
            setData(cache.current[cacheKey]);
            setLoading(false);
            return;
        }

        let isMounted = true;
        const controller = new AbortController();
        setLoading(true);
        setError(null);

        const params = new URLSearchParams();
        if (district) params.set('district', district);
        if (zone) params.set('zone', zone);

        const url = `/api/table-data/${tabKey}${params.toString() ? `?${params.toString()}` : ''}`;

        fetch(url, { signal: controller.signal })
            .then(res => {
                if (!res.ok) throw new Error(`HTTP error ${res.status}`);
                return res.json();
            })
            .then(json => {
                if (isMounted) {
                    const loaded = Array.isArray(json) ? json : [];
                    if (cache?.current) {
                        cache.current[cacheKey] = loaded;
                    }
                    setData(loaded);
                    setLoading(false);
                }
            })
            .catch(err => {
                if (err.name === 'AbortError') return;
                if (isMounted) {
                    console.error(`Failed to load ${tabKey} table:`, err);
                    setError(err.message);
                    setLoading(false);
                }
            });

        return () => {
            isMounted = false;
            controller.abort();
        };
    }, [tabKey, zone, district, initialData, cacheKey, cache, retryCount]);

    if (loading) {
        return (
            <div style={{ padding: '24px 8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px', alignItems: 'center' }}>
                    <div className="skeleton-pulse" style={{ width: '220px', height: '36px', borderRadius: '6px' }} />
                    <div className="skeleton-pulse" style={{ width: '120px', height: '36px', borderRadius: '6px' }} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {[...Array(6)].map((_, i) => (
                        <div key={i} className="skeleton-pulse" style={{ width: '100%', height: '44px', borderRadius: '4px' }} />
                    ))}
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div style={{ padding: '30px', textAlign: 'center', color: 'var(--danger)' }}>
                <p>Failed to load records ({error}).</p>
                <button 
                    type="button"
                    onClick={() => { 
                        if (cache?.current) {
                            delete cache.current[cacheKey];
                        }
                        setError(null); 
                        setRetryCount(c => c + 1);
                    }}
                    style={{ padding: '6px 16px', borderRadius: '6px', border: '1px solid var(--border-color)', background: '#fff', cursor: 'pointer' }}
                >
                    Retry
                </button>
            </div>
        );
    }

    return <DataTable data={data || []} columns={columns} exportFilename={exportFilename} />;
}

function GlobalTablesInner({ 
    zoneTableData, 
    zone, 
    district, 
    arrearsData, 
    officersData, 
    rotaryData, 
    rotaryNoInteractData, 
    newClubsData, 
    trfData, 
    allClubsData,
    terminatedData
}) {
    const tabCache = useRef({});
    const searchParams = useSearchParams();
    const router = useRouter();
    const pathname = usePathname();
    const rawTab = (searchParams.get('tab') || '').toLowerCase().trim();
    const initialTabKey = TAB_ALIASES[rawTab] || null;

    const validZoneData = (zoneTableData || []).filter(row => {
        const d = (row['RI District'] || '').toString().trim();
        return d && d !== 'Grand Total';
    });

    const districtCols = [
        { 
            header: 'District', 
            id: 'RI_District', 
            accessorKey: 'RI District',
            accessorFn: row => String(row['RI District'] || ''),
            cell: info => (
                <Link 
                    href={`/district/${info.getValue()}`}
                    style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'none' }}
                >
                    {info.getValue()}
                </Link>
            )
        },
        { 
            header: 'Zone', 
            id: 'RI_Zone',
            accessorKey: 'RI Zone',
            accessorFn: row => String(row['RI Zone'] || '') 
        },
        { 
            header: 'Clubs', 
            id: 'Total_Clubs',
            accessorKey: 'Total Clubs',
            accessorFn: row => Number(row['Total Clubs'] || 0) 
        },
        { 
            header: 'Members', 
            id: 'Total_Members',
            accessorKey: 'Total Reported Members',
            accessorFn: row => Number(row['Total Reported Members'] ?? row['Members'] ?? row.totalMembers ?? 0),
            cell: info => Number(info.getValue()).toLocaleString()
        },
        { 
            header: 'Avg. Members/Club', 
            id: 'Avg_Membership',
            accessorKey: 'Avg Membership',
            accessorFn: row => {
                const clubs = Number(row['Total Clubs'] || 0);
                const members = Number(row['Total Reported Members'] ?? row['Members'] ?? row.totalMembers ?? 0);
                if (row['Avg Membership'] !== undefined && row['Avg Membership'] !== null) {
                    return Number(row['Avg Membership']);
                }
                return clubs > 0 ? Number((members / clubs).toFixed(2)) : 0;
            },
            cell: info => Number(info.getValue()).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        },
        { 
            header: 'Rotary Clubs', 
            id: 'Total_Rotary_Clubs',
            accessorKey: 'Total Rotary Clubs',
            accessorFn: row => Number(row['Total Rotary Clubs'] || 0),
            cell: info => Number(info.getValue()).toLocaleString()
        },
        { 
            header: 'Rotary without Rotaract', 
            id: 'Rotary_without_Rotaract_Club',
            accessorKey: 'Rotary without Rotaract Club',
            accessorFn: row => Number(row['Rotary without Rotaract Club'] || 0),
            cell: info => Number(info.getValue()).toLocaleString()
        },
        { 
            header: 'Interact Clubs', 
            id: 'TotalInteractClubs',
            accessorKey: 'TotalInteractClubs',
            accessorFn: row => Number(row['TotalInteractClubs'] || 0),
            cell: info => Number(info.getValue()).toLocaleString()
        },
        { 
            header: 'Rotary without Interact', 
            id: 'Rotary_without_Interact_Club',
            accessorKey: 'Rotary without Interact Club',
            accessorFn: row => Number(row['Rotary without Interact Club'] || 0),
            cell: info => Number(info.getValue()).toLocaleString()
        },
        { 
            header: 'Unpaid Dues (₹)*', 
            id: 'TotalINR',
            accessorKey: 'TotalINR',
            accessorFn: row => Number(row.TotalINR ?? row['Total Outstanding (INR)'] ?? row.outstanding ?? row.TotalUSD ?? 0),
            cell: info => `₹${Math.round(info.getValue()).toLocaleString('en-IN')}` 
        },
        { 
            header: 'Clubs with Unpaid Dues', 
            id: 'TotalClubsArrears',
            accessorKey: 'TotalClubsArrears',
            accessorFn: row => Number(row.TotalClubsArrears ?? row.arrearsClubs ?? 0) 
        },
        { 
            header: 'Missing Officer Reports', 
            id: 'No_Officer_Total',
            accessorKey: 'No Officer Total',
            accessorFn: row => Number(row['No Officer Total'] || 0) 
        },
        { 
            header: 'Foundation Giving (USD)', 
            id: 'Total_Contributions_USD',
            accessorKey: 'Total Contributions USD',
            accessorFn: row => Number(row['Total Contributions USD'] || 0),
            cell: info => `$${info.getValue().toLocaleString()}` 
        },
        {
            header: 'Action',
            id: 'action',
            cell: info => {
                const districtId = info.row.original['RI District'] || info.row.original.District;
                return districtId ? (
                    <Link 
                        href={`/district/${districtId}`}
                        style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'none', whiteSpace: 'nowrap' }}
                    >
                        Explore →
                    </Link>
                ) : null;
            }
        }
    ];

    const arrearsCols = [
        { 
            header: 'Zone', 
            id: 'RI_Zone', 
            accessorKey: 'RI Zone',
            accessorFn: row => String(row['RI Zone'] || '').replace('Zone ', '').trim()
        },
        { header: 'District', accessorKey: 'District' },
        { 
            header: 'Club Name', 
            id: 'Club_Name', 
            accessorKey: 'Club Name',
            cell: info => {
                const clubId = info.row.original['NF Cust Number'] || info.row.original['Club ID'];
                return clubId ? (
                    <Link 
                        href={`/club/${clubId}`}
                        style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'none' }}
                    >
                        {info.getValue()}
                    </Link>
                ) : info.getValue();
            }
        },
        { header: 'Club Type', id: 'Club_Base', accessorKey: 'Club Base' },
        { 
            header: 'Sponsor Clubs', 
            id: 'Sponsor_Clubs', 
            accessorKey: 'Sponsor Clubs',
            accessorFn: row => {
                const val = row['Sponsor Clubs'] || row.sponsorClubs || '';
                return val === 'None Reported' ? '' : val;
            },
            cell: info => info.getValue() || '---'
        },
        { 
            header: 'Affected Members', 
            id: 'Billable_Member_Count',
            accessorKey: 'Billable Member Count',
            accessorFn: row => Number(row['Billable Member Count'] ?? row.billableMembers ?? row.members ?? 0),
            cell: info => Number(info.getValue() || 0).toLocaleString()
        },
        { 
            header: 'Unpaid Dues (₹)*', 
            id: 'Outstanding_INR',
            accessorKey: 'Outstanding INR',
            accessorFn: row => Number(row['Outstanding INR'] ?? row.outstanding ?? row.outstandingINR ?? row[' USD Outstanding '] ?? 0),
            cell: info => `₹${Math.round(info.getValue()).toLocaleString('en-IN')}` 
        },
        {
            header: 'Action',
            id: 'action',
            cell: info => {
                const clubId = info.row.original['NF Cust Number'] || info.row.original['Club ID'];
                return clubId ? (
                    <Link 
                        href={`/club/${clubId}`}
                        style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'none', whiteSpace: 'nowrap' }}
                    >
                        View Report →
                    </Link>
                ) : null;
            }
        }
    ];

    const officersCols = [
        { 
            header: 'Zone', 
            id: 'RI_Zone', 
            accessorKey: 'RI Zone',
            accessorFn: row => String(row['RI Zone'] || '').replace('Zone ', '').trim()
        },
        { header: 'District', accessorKey: 'District' },
        { 
            header: 'Club Name', 
            id: 'Rotaract_Club_Name', 
            accessorKey: 'Rotaract Club Name',
            cell: info => {
                const clubId = info.row.original['Club ID'];
                return clubId ? (
                    <Link 
                        href={`/club/${clubId}`}
                        style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'none' }}
                    >
                        {info.getValue()}
                    </Link>
                ) : info.getValue();
            }
        },
        { header: 'Club Type', id: 'Club_Base', accessorKey: 'Club Base' },
        { 
            header: 'Sponsor Clubs', 
            id: 'Sponsor_Clubs', 
            accessorKey: 'Sponsor Clubs',
            accessorFn: row => {
                const val = row['Sponsor Clubs'] || row.sponsorClubs || '';
                return val === 'None Reported' ? '' : val;
            },
            cell: info => info.getValue() || '---'
        },
        {
            header: 'Action',
            id: 'action',
            cell: info => {
                const clubId = info.row.original['Club ID'];
                return clubId ? (
                    <Link 
                        href={`/club/${clubId}`}
                        style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'none', whiteSpace: 'nowrap' }}
                    >
                        View Report →
                    </Link>
                ) : null;
            }
        }
    ];

    const rotaryCols = [
        { 
            header: 'Zone', 
            id: 'RI_Zone', 
            accessorKey: 'RI Zone',
            accessorFn: row => String(row['RI Zone'] || '').replace('Zone ', '').trim()
        },
        { header: 'District', accessorKey: 'District' },
        { header: 'Rotary Club Name', id: 'Club_Name', accessorKey: 'Club Name' },
        { header: 'Members', id: 'Current_Member_Count', accessorKey: 'Current Member Count' }
    ];

    const rotaryNoInteractCols = [
        { 
            header: 'Zone', 
            id: 'RI_Zone', 
            accessorKey: 'RI Zone',
            accessorFn: row => String(row['RI Zone'] || '').replace('Zone ', '').trim()
        },
        { header: 'District', accessorKey: 'District' },
        { header: 'Rotary Club Name', id: 'Club_Name', accessorKey: 'Club Name' },
        { header: 'Members', id: 'Current_Member_Count', accessorKey: 'Current Member Count' },
        { 
            header: 'Sponsored Rotaract', 
            id: 'Total_Rotaract_Sponsored', 
            accessorKey: 'Total Rotaract Sponsored',
            cell: info => info.getValue() ?? 0
        }
    ];

    const newClubsCols = [
        { 
            header: 'Zone', 
            id: 'RI_Zone', 
            accessorKey: 'RI Zone',
            accessorFn: row => String(row['RI Zone'] || '').replace('Zone ', '').trim()
        },
        { header: 'District', accessorKey: 'District' },
        { 
            header: 'Club Name', 
            id: 'Club_Name', 
            accessorKey: 'Club Name',
            cell: info => {
                const clubId = info.row.original['Club ID'];
                return clubId ? (
                    <Link 
                        href={`/club/${clubId}`}
                        style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'none' }}
                    >
                        {info.getValue()}
                    </Link>
                ) : info.getValue();
            }
        },
        { header: 'Club Type', id: 'Club_Subtype', accessorKey: 'Club Subtype' },
        { 
            header: 'Sponsor Clubs', 
            id: 'Sponsor_Clubs', 
            accessorKey: 'Sponsor Clubs',
            accessorFn: row => {
                const val = row['Sponsor Clubs'] || row.sponsorClubs || '';
                return val === 'None Reported' ? '' : val;
            },
            cell: info => info.getValue() || '---'
        },
        { header: 'Charter Date', id: 'Club_Charter_Date', accessorKey: 'Club Charter Date' },
        { header: 'Members', id: 'Member_Count', accessorKey: 'Member Count' },
        {
            header: 'Action',
            id: 'action',
            cell: info => {
                const clubId = info.row.original['Club ID'];
                return clubId ? (
                    <Link 
                        href={`/club/${clubId}`}
                        style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'none', whiteSpace: 'nowrap' }}
                    >
                        View Report →
                    </Link>
                ) : null;
            }
        }
    ];

    const trfCols = [
        { 
            header: 'Zone', 
            id: 'RI_Zone', 
            accessorKey: 'RI Zone',
            accessorFn: row => String(row['RI Zone'] || '').replace('Zone ', '').trim()
        },
        { header: 'District', accessorKey: 'District' },
        { 
            header: 'Club Name', 
            id: 'Club_Name', 
            accessorKey: 'Club Name',
            cell: info => {
                const clubId = info.row.original['Club No.'] || info.row.original['Club No'];
                return clubId ? (
                    <Link 
                        href={`/club/${clubId}`}
                        style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'none' }}
                    >
                        {info.getValue()}
                    </Link>
                ) : info.getValue();
            }
        },
        { 
            header: 'Sponsor Clubs', 
            id: 'Sponsor_Clubs', 
            accessorKey: 'Sponsor Clubs',
            accessorFn: row => {
                const val = row['Sponsor Clubs'] || row.sponsorClubs || '';
                return val === 'None Reported' ? '' : val;
            },
            cell: info => info.getValue() || '---'
        },
        { 
            header: 'Annual Fund', 
            id: 'Annual_Fund_Contribution_USD',
            accessorKey: 'Annual Fund Contribution USD',
            accessorFn: row => Number(row['Annual Fund Contribution USD'] || 0),
            cell: info => `$${info.getValue().toLocaleString()}` 
        },
        { 
            header: 'PolioPlus', 
            id: 'PolioPlus_Fund_Contribution_USD',
            accessorKey: 'PolioPlus Fund Contribution USD',
            accessorFn: row => Number(row['PolioPlus Fund Contribution USD'] || 0),
            cell: info => `$${info.getValue().toLocaleString()}` 
        },
        { 
            header: 'Other Funds', 
            id: 'Other_Funds_Contribution_USD',
            accessorKey: 'Other Funds Contribution USD',
            accessorFn: row => Number(row['Other Funds Contribution USD'] || 0),
            cell: info => `$${info.getValue().toLocaleString()}` 
        },
        { 
            header: 'Foundation Giving (USD)', 
            id: 'Total_Contributions_USD_TRF',
            accessorKey: 'Total Contributions USD',
            accessorFn: row => Number(row['Total Contributions USD'] || 0),
            cell: info => `$${info.getValue().toLocaleString()}` 
        },
        {
            header: 'Action',
            id: 'action',
            cell: info => {
                const clubId = info.row.original['Club No.'] || info.row.original['Club No'];
                return clubId ? (
                    <Link 
                        href={`/club/${clubId}`}
                        style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'none', whiteSpace: 'nowrap' }}
                    >
                        View Report →
                    </Link>
                ) : null;
            }
        }
    ];

    const allClubsCols = [
        { 
            header: 'Zone', 
            id: 'Zone', 
            accessorKey: 'Zone',
            accessorFn: row => String(row['Zone'] || '').replace('Zone ', '').trim()
        },
        { header: 'District', accessorKey: 'District' },
        { header: 'Club ID', id: 'Club_ID', accessorKey: 'Club ID' },
        { 
            header: 'Club Name', 
            id: 'Club_Name', 
            accessorKey: 'Club Name',
            cell: info => {
                const clubId = info.row.original['Club ID'] || info.row.original['Rotaract Club ID'];
                return clubId ? (
                    <Link 
                        href={`/club/${clubId}`}
                        style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'none' }}
                    >
                        {info.getValue()}
                    </Link>
                ) : info.getValue();
            }
        },
        { header: 'Club Type', id: 'Rotaract_Club_Base', accessorKey: 'Rotaract Club Base' },
        { 
            header: 'Sponsor Clubs', 
            id: 'Sponsor_Clubs', 
            accessorKey: 'Sponsor Clubs',
            accessorFn: row => {
                const val = row['Sponsor Clubs'] || row.sponsorClubs || '';
                return val === 'None Reported' ? '' : val;
            },
            cell: info => info.getValue() || '---'
        },
        { header: 'Members', id: 'Total_Reported_Members', accessorKey: 'Total Reported Members' },
        {
            header: 'Members on July 1',
            id: 'previousMembers',
            accessorKey: 'previousMembers',
            accessorFn: row => Number(row.previousMembers ?? 0)
        },
        {
            header: 'Member Change vs July 1',
            id: 'memberGrowthAbs',
            accessorKey: 'memberGrowthAbs',
            accessorFn: row => Number(row.memberGrowthAbs ?? 0),
            cell: info => {
                const val = Number(info.getValue() || 0);
                if (val > 0) return `+${val.toLocaleString()}`;
                return val.toLocaleString();
            }
        },
        {
            header: 'Member Change (%) vs July 1',
            id: 'memberGrowthPct',
            accessorKey: 'memberGrowthPct',
            accessorFn: row => Number(row.memberGrowthPct ?? 0),
            cell: info => {
                const val = Number(info.getValue() || 0);
                const prefix = val > 0 ? '+' : '';
                return `${prefix}${val.toLocaleString(undefined, { maximumFractionDigits: 1 })}%`;
            }
        },
        {
            header: 'Action',
            id: 'action',
            cell: info => {
                const clubId = info.row.original['Club ID'] || info.row.original['Rotaract Club ID'];
                return clubId ? (
                    <Link 
                        href={`/club/${clubId}`}
                        style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'none', whiteSpace: 'nowrap' }}
                    >
                        View Report →
                    </Link>
                ) : null;
            }
        }
    ];

    // Clubs terminated since July 1. Termination is not resolution.
    const terminatedCols = [
        {
            header: 'Zone',
            id: 'RI_Zone',
            accessorKey: 'RI Zone',
            accessorFn: row => String(row['RI Zone'] || '').replace('Zone ', '').trim()
        },
        { header: 'District', accessorKey: 'District' },
        {
            header: 'Club Name',
            id: 'Club_Name',
            accessorKey: 'Club Name',
            cell: info => info.getValue() || '---'
        },
        { header: 'Club Type', id: 'Club_Base', accessorKey: 'Club Base' },
        {
            header: 'Issue on July 1',
            id: 'Cohort',
            accessorKey: 'Cohort',
            cell: info => info.getValue() || '---'
        },
        {
            header: 'Members on July 1',
            id: 'July_Members',
            accessorKey: 'July Members',
            accessorFn: row => {
                const val = row['July Members'] ?? row.previousMembers;
                return val === '' || val == null ? null : Number(val);
            },
            cell: info => {
                const val = info.getValue();
                return val == null || Number.isNaN(Number(val)) ? '---' : Number(val).toLocaleString();
            }
        },
        {
            header: 'Sponsor Clubs',
            id: 'Sponsor_Clubs',
            accessorKey: 'Sponsor Clubs',
            accessorFn: row => {
                const val = row['Sponsor Clubs'] || row.sponsorClubs || '';
                return val === 'None Reported' ? '' : val;
            },
            cell: info => info.getValue() || '---'
        },
        {
            header: 'Unpaid Dues on July 1 (₹)*',
            id: 'Outstanding_INR',
            accessorKey: 'Outstanding INR',
            accessorFn: row => Number(row['Outstanding INR'] ?? row.outstandingINR ?? 0),
            cell: info => {
                const val = Number(info.getValue() || 0);
                return val > 0 ? `₹${Math.round(val).toLocaleString('en-IN')}` : '---';
            }
        }
    ];

    const tabsData = [
        { id: 'summary', label: 'District Summary', content: () => <DataTable data={validZoneData} columns={districtCols} exportFilename="District_Summary" /> },
        { id: 'arrears', label: 'Clubs in Arrears', content: () => <LazyTabContent key={`arrears:${zone || 'all'}:${district || 'all'}`} tabKey="arrears" initialData={arrearsData} columns={arrearsCols} exportFilename="Clubs_In_Arrears" zone={zone} district={district} cache={tabCache} /> },
        { id: 'officers', label: 'Missing Officers', content: () => <LazyTabContent key={`officers:${zone || 'all'}:${district || 'all'}`} tabKey="officers" initialData={officersData} columns={officersCols} exportFilename="Missing_Officers" zone={zone} district={district} cache={tabCache} /> },
        { id: 'rotary', label: 'Rotary without Rotaract', content: () => <LazyTabContent key={`rotary:${zone || 'all'}:${district || 'all'}`} tabKey="rotary" initialData={rotaryData} columns={rotaryCols} exportFilename="Rotary_Without_Rotaract" zone={zone} district={district} cache={tabCache} /> },
        { id: 'rotary_no_interact', label: 'Rotary without Interact', content: () => <LazyTabContent key={`rotary_no_interact:${zone || 'all'}:${district || 'all'}`} tabKey="rotary_no_interact" initialData={rotaryNoInteractData} columns={rotaryNoInteractCols} exportFilename="Rotary_Without_Interact" zone={zone} district={district} cache={tabCache} /> },
        { id: 'new_clubs', label: 'New Clubs', content: () => <LazyTabContent key={`new_clubs:${zone || 'all'}:${district || 'all'}`} tabKey="new_clubs" initialData={newClubsData} columns={newClubsCols} exportFilename="New_Clubs" zone={zone} district={district} cache={tabCache} /> },
        { id: 'trf', label: 'Foundation Giving', content: () => <LazyTabContent key={`trf:${zone || 'all'}:${district || 'all'}`} tabKey="trf" initialData={trfData} columns={trfCols} exportFilename="TRF_Contributions" zone={zone} district={district} cache={tabCache} /> },
        { id: 'all_clubs', label: 'Club Directory', content: () => <LazyTabContent key={`all_clubs:v2:${zone || 'all'}:${district || 'all'}`} tabKey="all_clubs" initialData={allClubsData} columns={allClubsCols} exportFilename="All_Clubs_Roster" zone={zone} district={district} cache={tabCache} /> },
        { id: 'terminated', label: 'Terminated Clubs', content: () => <LazyTabContent key={`terminated:v2:${zone || 'all'}:${district || 'all'}`} tabKey="terminated" initialData={terminatedData} columns={terminatedCols} exportFilename="Terminated_Clubs" zone={zone} district={district} cache={tabCache} /> }
    ];

    const handleTabChange = (tabId) => {
        if (!tabId) return;
        const params = new URLSearchParams(searchParams.toString());
        if (tabId === 'summary') {
            params.delete('tab');
        } else {
            params.set('tab', tabId);
        }
        const query = params.toString();
        router.replace(`${pathname}${query ? `?${query}` : ''}#section-tables`, { scroll: false });
    };

    useEffect(() => {
        if (!initialTabKey || typeof window === 'undefined') return;
        const el = document.getElementById('section-tables');
        if (!el) return;
        const headerOffset = 110;
        const top = el.getBoundingClientRect().top + window.scrollY - headerOffset;
        window.scrollTo({ top, behavior: 'smooth' });
    }, [initialTabKey]);

    return (
        <Tabs
            tabs={tabsData}
            initialTabKey={initialTabKey}
            onTabChange={handleTabChange}
        />
    );
}

export default function GlobalTables(props) {
    return (
        <Suspense fallback={<div style={{ padding: '20px', color: 'var(--text-muted)' }}>Loading tables...</div>}>
            <GlobalTablesInner {...props} />
        </Suspense>
    );
}
