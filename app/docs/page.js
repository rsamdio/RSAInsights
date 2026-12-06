import DocsClient from '@/components/docs/DocsClient';

export const metadata = {
    title: 'MCP',
    description:
        'Connect Claude, ChatGPT, Cursor, and other AI apps to live Rotaract South Asia analytics. Free public MCP server: membership since July 1, unpaid dues, districts, Foundation giving, and worldwide rankings.',
};

export default function DocsPage() {
    return <DocsClient />;
}
