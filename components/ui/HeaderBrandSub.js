'use client';

import { useParams, usePathname } from 'next/navigation';

/**
 * Contextual brand subtitle under the Insights logo.
 * Home: South Asia scope. Drilldowns: current zone/district/club/worldwide.
 */
export function getBrandSubtitle(pathname = '/', params = {}) {
    if (pathname.startsWith('/worldwide')) return 'Worldwide';
    if (pathname.startsWith('/docs')) return 'API & Docs';
    if (pathname.startsWith('/privacy') || pathname.startsWith('/terms') || pathname.startsWith('/contact')) {
        return null;
    }

    const zoneId = params?.zoneId;
    if (zoneId) {
        const num = String(zoneId).replace(/[^0-9]/g, '') || zoneId;
        return `Zone ${num}`;
    }

    const districtId = params?.districtId;
    if (districtId) return `District ${districtId}`;

    const clubId = params?.clubId;
    if (clubId) return `Club ${clubId}`;

    if (pathname === '/' || pathname === '') return 'Zones 4-7';

    return null;
}

export default function HeaderBrandSub() {
    const pathname = usePathname() || '/';
    const params = useParams() || {};
    const label = getBrandSubtitle(pathname, params);

    if (!label) return null;

    return <span className="header-brand-sub">{label}</span>;
}
