import { NextResponse } from 'next/server';
import { getBaselineComplianceOutcomes } from '@/lib/services/analyticsService';
import { withApiTelemetry } from '@/lib/telemetry/axiom';

export const dynamic = 'force-dynamic';

const CACHE_HEADERS = {
    'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800',
    'Netlify-Vary': 'query',
    'Access-Control-Allow-Origin': '*',
};

/**
 * GET /api/v1/compliance/baseline-outcomes
 *
 * July arrears / missing-officer baseline cohort outcomes vs today's active roster.
 * outcome=terminated|resolved|still_open; cohort=arrears|missing_officers.
 * Use dedupe=true with outcome=terminated for unique club rows (Both cohort when dual).
 */
export const GET = withApiTelemetry(async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const district = searchParams.get('district') || '';
        const zone = searchParams.get('zone') || '';
        const base = searchParams.get('base') || '';
        const country = searchParams.get('country') || '';
        const cohort = searchParams.get('cohort') || '';
        const outcome = searchParams.get('outcome') || searchParams.get('issueType') || '';
        const dedupeParam = searchParams.get('dedupe');
        const dedupeTerminated = outcome === 'terminated' && dedupeParam !== 'false';
        const limit = searchParams.get('limit') || 25;
        const offset = searchParams.get('offset') || 0;

        const result = await getBaselineComplianceOutcomes({
            district,
            zone,
            base,
            country,
            cohort,
            outcome,
            limit,
            offset,
            dedupeTerminated
        });

        return NextResponse.json(result, { headers: CACHE_HEADERS });
    } catch (error) {
        console.error('API /v1/compliance/baseline-outcomes error:', error);
        return NextResponse.json({ error: 'Failed to retrieve baseline compliance outcomes' }, { status: 500 });
    }
}, { route: '/api/v1/compliance/baseline-outcomes' });
