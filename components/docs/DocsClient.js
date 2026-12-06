'use client';

import { useState } from 'react';
import SectionJumpBar from '@/components/ui/SectionJumpBar';
import { scrollElementBelowChrome } from '@/lib/stickyChrome';

const MCP_ENDPOINT = 'https://insights.rsamdio.org/api/mcp';
const SSE_ENDPOINT = 'https://insights.rsamdio.org/sse';
const CLAUDE_DIRECTORY_URL = 'https://claude.ai/directory/rsainsights';
const CHATGPT_PLUGIN_URL =
    'https://chatgpt.com/plugins/plugin_asdk_app_6ad0c19aaa448191806eefd29e8edec7';

const TOOL_GROUPS = [
    {
        title: 'Overview & rankings',
        tools: [
            {
                name: 'get_summary',
                description:
                    'South Asia or one zone at a glance: clubs, members, unpaid dues, missing officer reports, Foundation giving, new clubs, and change since July 1.',
                example: 'How is Zone 5 doing overall compared with July 1?',
            },
            {
                name: 'get_leaderboards',
                description:
                    'Top lists for largest clubs, fastest growth since July 1, Foundation donors, unpaid dues, at-risk clubs, top districts, and new charters.',
                example: 'Which Rotaract clubs grew the most since July 1?',
            },
            {
                name: 'get_worldwide_rankings',
                description:
                    'Global Rotaract and Interact standings: club size, country growth, and district benchmarks.',
                example: 'What are the largest Rotaract clubs in the world?',
            },
        ],
    },
    {
        title: 'Districts & zones',
        tools: [
            {
                name: 'get_districts',
                description:
                    'South Asia district directory with membership, unpaid dues, officer reporting, Foundation giving, Interact, and DG / DRR / DRC contacts.',
                example: 'List districts in Zone 5 sorted by membership.',
            },
            {
                name: 'get_district_insights',
                description: 'One district in detail: figures, leadership contacts, and club health.',
                example: 'Give me a briefing on District 3000.',
            },
            {
                name: 'get_zone_summary',
                description:
                    'Totals for one RI Zone (4, 5, 6, or 7): clubs, members, unpaid dues, and district breakdown.',
                example: 'Summarize Zone 6 for me.',
            },
        ],
    },
    {
        title: 'Clubs',
        tools: [
            {
                name: 'search_clubs',
                description:
                    'Search and filter clubs by name, district, zone, country, club type, unpaid dues, missing officers, and growth since July 1.',
                example: 'Find university-based Rotaract clubs in Delhi with the most members.',
            },
            {
                name: 'get_club_profile',
                description:
                    'One club by ID or name. Active clubs include July 1 membership, unpaid dues, officers, Foundation giving, and Interact. Terminated clubs return status Terminated.',
                example: 'Show the full profile for club ID 8824847.',
            },
            {
                name: 'get_new_clubs',
                description:
                    'Newly chartered Rotaract clubs with charter dates, members, and sponsor Rotary clubs.',
                example: 'Which new Rotaract clubs were chartered in District 3000?',
            },
        ],
    },
    {
        title: 'Unpaid dues, officers & outcomes since July 1',
        tools: [
            {
                name: 'find_compliance_risks',
                description:
                    'Current issues (unpaid dues, missing officer reports, at risk of termination) or outcomes since July 1 (terminated, resolved, still open).',
                example: 'Which clubs in Zone 5 have unpaid dues of US$75 or more?',
            },
            {
                name: 'find_dual_risk_clubs',
                description:
                    'Clubs that currently have both unpaid dues and missing officer reports.',
                example: 'Show clubs in District 3000 with both unpaid dues and missing officer reports.',
            },
            {
                name: 'list_baseline_outcomes',
                description:
                    'Clubs by outcome since July 1: terminated (no longer active), resolved, or still open. Filter by what was true on July 1.',
                example: 'Which clubs are no longer active and had neither issue on July 1?',
            },
        ],
    },
    {
        title: 'Interact, sponsorship & Foundation giving',
        tools: [
            {
                name: 'get_interact_analytics',
                description:
                    'Interact club counts across South Asia, including clubs sponsored by Rotaract.',
                example: 'Which Rotaract clubs in South Asia sponsor Interact clubs?',
            },
            {
                name: 'find_rotary_opportunities',
                description:
                    'Rotary clubs that do not yet sponsor a Rotaract club, or that do not have an Interact club.',
                example: 'Which Rotary clubs in District 3000 do not sponsor any Rotaract club?',
            },
            {
                name: 'get_foundation_giving',
                description:
                    'The Rotary Foundation giving for Rotaract clubs: Annual Fund, PolioPlus, and totals.',
                example: 'Which Rotaract clubs give the most to The Rotary Foundation?',
            },
        ],
    },
];

const ALL_TOOLS = TOOL_GROUPS.flatMap((g) => g.tools);

const RESOURCES = [
    { uri: 'rotaract://summary', name: 'South Asia overview', desc: 'Key metrics across Zones 4-7' },
    { uri: 'rotaract://leaderboards', name: 'Top rankings', desc: 'Largest clubs, growth since July 1, Foundation giving, unpaid dues' },
    { uri: 'rotaract://new-clubs', name: 'New clubs', desc: 'Newly chartered clubs with dates and sponsors' },
    { uri: 'rotaract://interact', name: 'Interact & Rotaract sponsors', desc: 'Interact overview and Rotaract-sponsored Interact clubs' },
    { uri: 'rotaract://worldwide', name: 'Worldwide standings', desc: 'Global stats, country growth, district rankings' },
    { uri: 'rotaract://zones', name: 'The four South Asia zones', desc: 'Zone metrics and district lists' },
    { uri: 'rotaract://districts', name: 'Districts summary', desc: 'Districts with metrics and leadership contacts' },
    { uri: 'rotaract://dual-risk', name: 'Unpaid dues and missing officer reports', desc: 'Clubs that currently have both issues open' },
    { uri: 'rotaract://baseline-outcomes', name: 'Terminated since July 1', desc: 'Clubs no longer active since July 1' },
];

const PROMPTS = [
    {
        name: 'club_rankings_dossier',
        label: 'Club rankings briefing',
        desc: 'Short briefing on top clubs, largest clubs, and Foundation giving leaders.',
        args: 'district (optional), zone (optional)',
    },
    {
        name: 'audit_district_compliance',
        label: 'District issues check',
        desc: 'Review unpaid dues, termination risk, and missing officer reports for one district.',
        args: 'district (for example "3000")',
    },
    {
        name: 'sponsorship_opportunity_report',
        label: 'Sponsorship opportunities',
        desc: 'Find Rotary clubs without Rotaract or Interact sponsorship.',
        args: 'district (for example "3000")',
    },
    {
        name: 'zone_performance_comparison',
        label: 'Zone comparison',
        desc: 'Compare club growth, university vs community split, and Foundation giving.',
        args: 'zone (for example "5")',
    },
];

const PLATFORMS = [
    {
        id: 'claude',
        name: 'Claude',
        audience: 'Easiest for most people',
        steps: [
            'Open Claude on the web or desktop.',
            'Find Rotaract Insights in the Connectors directory (or use the listing link).',
            'Click Connect and approve access. No Insights account is required.',
            'Ask a normal question, for example: "Which clubs in Zone 5 grew the most since July 1?"',
        ],
        link: { href: CLAUDE_DIRECTORY_URL, label: 'Open on Claude' },
        tip: 'If Claude lists fewer than 15 tools, open the connector settings and choose Sync from server.',
        config: null,
    },
    {
        id: 'chatgpt',
        name: 'ChatGPT',
        audience: 'One-click install',
        steps: [
            'Open ChatGPT in your browser.',
            'Open the Rotaract Insights plugin listing.',
            'Click Install / Get it on ChatGPT and confirm.',
            'Ask about clubs, districts, unpaid dues, or growth since July 1.',
        ],
        link: { href: CHATGPT_PLUGIN_URL, label: 'Open on ChatGPT' },
        tip: 'ChatGPT picks the tools for you. Ask in plain language.',
        config: null,
    },
    {
        id: 'cursor',
        name: 'Cursor',
        audience: 'Developers & power users',
        steps: [
            'In Cursor, open Settings, then MCP.',
            'Add a new MCP server.',
            'Choose SSE (or remote URL) and paste the SSE endpoint.',
            'Save, enable the server, then ask about Rotaract South Asia data.',
        ],
        tip: 'Server name can be anything memorable, for example rotaract-south-asia.',
        config: JSON.stringify(
            { name: 'rotaract-south-asia', type: 'sse', url: SSE_ENDPOINT },
            null,
            2
        ),
        configLabel: 'Cursor MCP entry',
    },
    {
        id: 'claude-code',
        name: 'Claude Code',
        audience: 'Terminal / CLI',
        steps: [
            'Open a terminal where the Claude Code CLI is installed.',
            'Run the add command below.',
            'Restart Claude Code if it was already running.',
            'Ask questions as usual; tools are called when needed.',
        ],
        tip: 'To remove later: claude mcp remove rotaract-south-asia',
        config: `claude mcp add --transport http rotaract-south-asia ${MCP_ENDPOINT}`,
        configLabel: 'Claude Code command',
    },
    {
        id: 'vscode',
        name: 'VS Code',
        audience: 'GitHub Copilot / MCP',
        steps: [
            'Create or open .vscode/mcp.json (or your user MCP config).',
            'Add the server block below.',
            'Reload the window if Copilot does not pick it up immediately.',
            'Ask Copilot Chat about South Asia Rotaract data.',
        ],
        tip: 'Some VS Code builds use "servers" instead of "mcpServers". Match the shape your editor expects.',
        config: JSON.stringify(
            {
                servers: {
                    'rotaract-south-asia': { type: 'http', url: MCP_ENDPOINT },
                },
            },
            null,
            2
        ),
        configLabel: 'VS Code mcp.json',
    },
    {
        id: 'gemini',
        name: 'Gemini / Antigravity',
        audience: 'Google AI tools',
        steps: [
            'Open your Gemini or Antigravity MCP config (often under ~/.gemini/).',
            'Add the server block under mcpServers.',
            'Restart the app or reload MCP servers.',
            'Ask about membership, unpaid dues, or district leadership.',
        ],
        tip: 'If the client prefers SSE, use the SSE URL instead of the HTTP endpoint.',
        config: JSON.stringify(
            {
                mcpServers: {
                    'rotaract-south-asia': { url: SSE_ENDPOINT },
                },
            },
            null,
            2
        ),
        configLabel: 'Gemini / Antigravity config',
    },
    {
        id: 'other',
        name: 'Any MCP client',
        audience: 'Codex, Windsurf, Cline, n8n, and more',
        steps: [
            'Copy the MCP server URL (or SSE URL).',
            'In your app, add a custom / remote MCP server.',
            'If the app only speaks local stdio, use npx mcp-remote with the SSE URL.',
            'Approve access if asked. Public and read-only; no login required.',
        ],
        tip: 'Prefer the HTTP MCP endpoint when the client supports Streamable HTTP. Use SSE when asked for an SSE URL.',
        config: JSON.stringify(
            {
                mcpServers: {
                    'rotaract-south-asia': {
                        command: 'npx',
                        args: ['-y', 'mcp-remote', SSE_ENDPOINT],
                    },
                },
            },
            null,
            2
        ),
        configLabel: 'stdio bridge via mcp-remote',
    },
];

const FAQS = [
    {
        q: 'What is the Rotaract Insights MCP server?',
        a: 'It is a remote MCP server that lets an AI app such as Claude, ChatGPT, or Cursor look up live Rotaract and Rotary figures for South Asia (Zones 4, 5, 6, and 7): membership, unpaid dues, missing officer reports, Foundation giving, Interact, sponsorship opportunities, and worldwide rankings. It exposes 15 tools, 9 resources, and 4 ready-made workflows. Everything is read-only.',
    },
    {
        q: 'Do I need an account?',
        a: 'No. The dashboard and the MCP server are free and public. You do not create an Insights account. Your AI app may still ask you to approve the connector inside that app.',
    },
    {
        q: 'Which AI apps work with it?',
        a: 'Claude (directory listing), ChatGPT (plugin), Cursor, Claude Code, VS Code with Copilot, Gemini / Antigravity, and any other client that can add a remote MCP server. Apps that only speak local stdio can connect with npx mcp-remote.',
    },
    {
        q: 'What do I say to the assistant?',
        a: 'Ask in everyday language. Examples: "Which clubs in District 3000 have unpaid dues?", "How has Zone 5 grown since July 1?", "Which Rotary clubs in my district do not sponsor Rotaract yet?" Your assistant chooses the tools.',
    },
    {
        q: 'What does "terminated" mean?',
        a: 'Terminated means the club is no longer active compared with the July 1 list. It is never counted as "resolved." Clubs that cleared an unpaid-dues or officer issue and are still active are listed as resolved.',
    },
    {
        q: 'Is this official Rotary International notice?',
        a: 'No. Figures come from Rotary International / RISAO sources and are published by Rotaract South Asia MDIO for information. Formal invoices and termination notices come only from Rotary International or RISAO.',
    },
    {
        q: 'What data does it cover?',
        a: 'South Asia focus: RI Zones 4-7. Worldwide tools cover all Rotary districts globally and are labeled separately. Outstanding dues are shown in INR (rounded at club level). Foundation giving stays in USD.',
    },
    {
        q: 'How do I disconnect it?',
        a: "Remove Rotaract Insights from your assistant's connectors or MCP settings. In Claude or ChatGPT, open the connector and remove it. In Cursor, VS Code, or Gemini, delete the server entry from the MCP config. In Claude Code, run: claude mcp remove rotaract-south-asia.",
    },
];

const JUMP_ITEMS = [
    { id: 'setup', label: 'Setup' },
    { id: 'tools', label: 'Tools' },
    { id: 'try', label: 'Try' },
    { id: 'faq', label: 'FAQ' },
];

function sampleArgsForTool(name) {
    switch (name) {
        case 'get_summary':
            return { zone: 'Zone 5' };
        case 'get_club_profile':
            return { clubId: '8824847' };
        case 'get_district_insights':
            return { district: '3000' };
        case 'get_zone_summary':
            return { zone: '5' };
        case 'get_leaderboards':
            return { category: 'clubs_by_member_growth', limit: 5 };
        case 'list_baseline_outcomes':
            return { outcome: 'terminated', limit: 10 };
        case 'find_compliance_risks':
            return { riskType: 'at_risk_only', limit: 5 };
        case 'find_rotary_opportunities':
            return { opportunityType: 'no_rotaract', district: '3000', limit: 5 };
        default:
            return {};
    }
}

function CodeBlock({ text, copyKey, copiedKey, onCopy, label }) {
    return (
        <div className="mcp-docs-code">
            {label && <div className="mcp-docs-code-label">{label}</div>}
            <pre>{text}</pre>
            <button
                type="button"
                className={`mcp-docs-code-copy${label ? '' : ' no-label'}`}
                onClick={() => onCopy(copyKey, text)}
            >
                {copiedKey === copyKey ? 'Copied' : 'Copy'}
            </button>
        </div>
    );
}

export default function DocsClient() {
    const [activePlatform, setActivePlatform] = useState('claude');
    const [copiedKey, setCopiedKey] = useState('');
    const [selectedToolIndex, setSelectedToolIndex] = useState(0);
    const [toolArgsText, setToolArgsText] = useState(JSON.stringify({ zone: 'Zone 5' }, null, 2));
    const [testLoading, setTestLoading] = useState(false);
    const [testResponse, setTestResponse] = useState(null);
    const [openFaq, setOpenFaq] = useState(0);
    const [tryOpen, setTryOpen] = useState(false);

    const platform = PLATFORMS.find((p) => p.id === activePlatform) || PLATFORMS[0];
    const selectedTool = ALL_TOOLS[selectedToolIndex];

    const handleCopy = (key, text) => {
        navigator.clipboard.writeText(text);
        setCopiedKey(key);
        setTimeout(() => setCopiedKey(''), 2500);
    };

    const handleSelectTool = (idx) => {
        setSelectedToolIndex(idx);
        setToolArgsText(JSON.stringify(sampleArgsForTool(ALL_TOOLS[idx].name), null, 2));
        setTestResponse(null);
    };

    const handleRunTool = async () => {
        setTestLoading(true);
        setTestResponse(null);
        let parsedArgs = {};
        try {
            parsedArgs = toolArgsText.trim() ? JSON.parse(toolArgsText) : {};
        } catch (e) {
            setTestResponse({ error: 'Invalid JSON in arguments: ' + e.message });
            setTestLoading(false);
            return;
        }

        const startTime = Date.now();
        try {
            const res = await fetch('/api/mcp', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    jsonrpc: '2.0',
                    id: Date.now(),
                    method: 'tools/call',
                    params: {
                        name: selectedTool.name,
                        arguments: parsedArgs,
                    },
                }),
            });
            const data = await res.json();
            setTestResponse({
                status: res.status,
                elapsedMs: Date.now() - startTime,
                body: data,
            });
        } catch (err) {
            setTestResponse({ status: 500, error: err.message });
        } finally {
            setTestLoading(false);
        }
    };

    return (
        <div className="mcp-docs">
            <SectionJumpBar items={JUMP_ITEMS} />

            <section className="mcp-docs-panel mcp-docs-panel--hero">
                <h1 className="mcp-docs-title">Ask your AI about Rotaract in South Asia</h1>
                <p className="mcp-docs-lead">
                    Connect ChatGPT, Claude, Cursor, or any MCP client to live club and district figures for
                    Zones 4, 5, 6, and 7: membership since July 1, unpaid dues, missing officer reports,
                    Foundation giving, Interact, sponsorship opportunities, and worldwide rankings. Ask in
                    plain language; your assistant picks the tools.
                </p>

                <div className="mcp-docs-cta-row">
                    <a
                        className="mcp-docs-btn mcp-docs-btn--primary"
                        href={CHATGPT_PLUGIN_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        Get it on ChatGPT ↗
                    </a>
                    <a
                        className="mcp-docs-btn mcp-docs-btn--secondary"
                        href={CLAUDE_DIRECTORY_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        Connect on Claude ↗
                    </a>
                    <button
                        type="button"
                        className="mcp-docs-btn mcp-docs-btn--ghost"
                        onClick={() => {
                            const el = document.getElementById('setup');
                            if (!el) return;
                            scrollElementBelowChrome(el, { behavior: 'smooth', extra: 8 });
                            if (typeof history !== 'undefined' && history.replaceState) {
                                history.replaceState(null, '', '#setup');
                            }
                        }}
                    >
                        Other apps
                    </button>
                </div>

                <div className="mcp-docs-url-box">
                    <div>
                        <div className="mcp-docs-url-label">Server URL</div>
                        <code className="mcp-docs-url-value">{MCP_ENDPOINT}</code>
                        <div className="mcp-docs-url-note">
                            SSE (when your app asks for it): <code>{SSE_ENDPOINT}</code>
                        </div>
                    </div>
                    <button
                        type="button"
                        className="mcp-docs-btn mcp-docs-btn--ghost"
                        onClick={() => handleCopy('server_url', MCP_ENDPOINT)}
                    >
                        {copiedKey === 'server_url' ? 'Copied' : 'Copy URL'}
                    </button>
                </div>

                <p className="mcp-docs-meta">
                    {ALL_TOOLS.length} tools · {RESOURCES.length} resources · {PROMPTS.length} workflows ·
                    published by Rotaract South Asia MDIO · open data (ODbL)
                </p>
            </section>

            <section className="mcp-docs-panel page-section-anchor" id="setup">
                <h2 className="mcp-docs-h2">Set it up in three steps</h2>
                <p className="mcp-docs-body">
                    Most people use Claude or ChatGPT above. For other apps, pick your platform and follow the
                    short checklist.
                </p>
                <ol className="mcp-docs-steps">
                    <li className="mcp-docs-step">
                        <span className="mcp-docs-step-num">1</span>
                        <p>Copy the server URL, or use the Claude / ChatGPT listing.</p>
                    </li>
                    <li className="mcp-docs-step">
                        <span className="mcp-docs-step-num">2</span>
                        <p>Add it as a connector, plugin, or remote MCP server in your AI app.</p>
                    </li>
                    <li className="mcp-docs-step">
                        <span className="mcp-docs-step-num">3</span>
                        <p>Ask a normal question. You do not need to name the tools.</p>
                    </li>
                </ol>

                <h3 className="mcp-docs-h3" style={{ marginTop: '22px' }}>
                    Setup for your AI app
                </h3>
                <div className="mcp-docs-pills" role="tablist" aria-label="AI app">
                    {PLATFORMS.map((p) => (
                        <button
                            key={p.id}
                            type="button"
                            role="tab"
                            aria-selected={activePlatform === p.id}
                            className={`mcp-docs-pill${activePlatform === p.id ? ' is-active' : ''}`}
                            onClick={() => setActivePlatform(p.id)}
                        >
                            {p.name}
                        </button>
                    ))}
                </div>

                <div className="mcp-docs-platform" role="tabpanel">
                    <div className="mcp-docs-platform-head">
                        <h3>{platform.name}</h3>
                        <span>{platform.audience}</span>
                    </div>
                    <ol>
                        {platform.steps.map((step) => (
                            <li key={step}>{step}</li>
                        ))}
                    </ol>
                    {platform.link && (
                        <a
                            className="mcp-docs-btn mcp-docs-btn--primary"
                            href={platform.link.href}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            {platform.link.label} ↗
                        </a>
                    )}
                    {platform.config && (
                        <CodeBlock
                            text={platform.config}
                            copyKey={`platform_${platform.id}`}
                            copiedKey={copiedKey}
                            onCopy={handleCopy}
                            label={platform.configLabel}
                        />
                    )}
                    {platform.tip && <p className="mcp-docs-tip">Tip: {platform.tip}</p>}
                </div>
            </section>

            <section className="mcp-docs-panel">
                <h2 className="mcp-docs-h2">Dashboard alone, or with an AI assistant</h2>
                <p className="mcp-docs-body">
                    The public dashboard is always available. MCP adds a conversational layer on the same
                    verified data.
                </p>
                <div className="mcp-docs-compare">
                    <div className="mcp-docs-compare-card">
                        <h3>Dashboard alone</h3>
                        <ul>
                            <li>Browse charts and tables yourself</li>
                            <li>Filter by zone, district, or club</li>
                            <li>Open Worldwide for global standings</li>
                        </ul>
                    </div>
                    <div className="mcp-docs-compare-card">
                        <h3>With Claude / ChatGPT / Cursor</h3>
                        <ul>
                            <li>Ask in plain language and get ranked lists</li>
                            <li>Pull club or district briefings in chat</li>
                            <li>Find unpaid dues, terminations, and sponsorship gaps without leaving the conversation</li>
                        </ul>
                    </div>
                </div>
            </section>

            <section className="mcp-docs-panel page-section-anchor" id="tools">
                <h2 className="mcp-docs-h2">What your assistant can look up: {ALL_TOOLS.length} tools</h2>
                <p className="mcp-docs-body">
                    Your assistant picks the tools itself; you just ask. Each tool only reads data.
                </p>
                {TOOL_GROUPS.map((group) => (
                    <div key={group.title} className="mcp-docs-tool-group">
                        <h3>{group.title}</h3>
                        {group.tools.map((tool) => (
                            <div key={tool.name} className="mcp-docs-tool">
                                <div className="mcp-docs-tool-name">{tool.name}</div>
                                <p>{tool.description}</p>
                                <p className="mcp-docs-tool-example">Example: &ldquo;{tool.example}&rdquo;</p>
                            </div>
                        ))}
                    </div>
                ))}
            </section>

            <section className="mcp-docs-panel">
                <h2 className="mcp-docs-h2">Resources and ready-made workflows</h2>
                <p className="mcp-docs-body">
                    Resources are live snapshots an assistant can attach without calling a tool. Workflows are
                    named prompt templates for common briefings.
                </p>
                <h3 className="mcp-docs-h3" style={{ marginTop: '16px' }}>
                    {RESOURCES.length} resources
                </h3>
                <div className="mcp-docs-grid">
                    {RESOURCES.map((res) => (
                        <div key={res.uri} className="mcp-docs-tile">
                            <code>{res.uri}</code>
                            <strong>{res.name}</strong>
                            <span>{res.desc}</span>
                        </div>
                    ))}
                </div>
                <h3 className="mcp-docs-h3" style={{ marginTop: '18px' }}>
                    {PROMPTS.length} workflows
                </h3>
                <div className="mcp-docs-grid">
                    {PROMPTS.map((p) => (
                        <div key={p.name} className="mcp-docs-tile">
                            <code>/{p.name}</code>
                            <strong>{p.label}</strong>
                            <span>{p.desc}</span>
                            <span>Arguments: {p.args}</span>
                        </div>
                    ))}
                </div>
            </section>

            <section className="mcp-docs-panel page-section-anchor" id="try">
                <button
                    type="button"
                    className="mcp-docs-disclosure"
                    aria-expanded={tryOpen}
                    onClick={() => setTryOpen((v) => !v)}
                >
                    <div>
                        <h2 className="mcp-docs-h2" style={{ marginBottom: 4 }}>
                            Try a tool in the browser
                        </h2>
                        <p className="mcp-docs-body">
                            Optional for technical users. Most people connect Claude or ChatGPT instead.
                        </p>
                    </div>
                    <span className="mcp-docs-disclosure-chevron" aria-hidden="true">
                        {tryOpen ? '−' : '+'}
                    </span>
                </button>

                {tryOpen && (
                    <>
                        <div className="mcp-docs-try-controls">
                            <label htmlFor="mcp-tool-select">Tool</label>
                            <select
                                id="mcp-tool-select"
                                value={selectedToolIndex}
                                onChange={(e) => handleSelectTool(Number(e.target.value))}
                            >
                                {ALL_TOOLS.map((t, idx) => (
                                    <option key={t.name} value={idx}>
                                        {t.name}
                                    </option>
                                ))}
                            </select>
                            <button
                                type="button"
                                className="mcp-docs-btn mcp-docs-btn--primary"
                                onClick={handleRunTool}
                                disabled={testLoading}
                                style={{ marginLeft: 'auto' }}
                            >
                                {testLoading ? 'Running…' : 'Run tool'}
                            </button>
                        </div>
                        <p className="mcp-docs-body" style={{ marginBottom: 12, fontSize: 13.5 }}>
                            {selectedTool.description}
                        </p>
                        <div className="mcp-docs-try-grid">
                            <div>
                                <label htmlFor="mcp-tool-args">Arguments (JSON)</label>
                                <textarea
                                    id="mcp-tool-args"
                                    value={toolArgsText}
                                    onChange={(e) => setToolArgsText(e.target.value)}
                                    rows={8}
                                />
                            </div>
                            <div>
                                <div className="mcp-docs-try-response-label">
                                    <span>Response</span>
                                    {testResponse?.elapsedMs != null && (
                                        <span style={{ color: '#059669' }}>
                                            {testResponse.elapsedMs}ms · HTTP {testResponse.status}
                                        </span>
                                    )}
                                </div>
                                <div
                                    className={`mcp-docs-try-response${testResponse?.error ? ' is-error' : ''}`}
                                >
                                    {testResponse
                                        ? JSON.stringify(testResponse.body || testResponse.error, null, 2)
                                        : 'Click Run tool to call /api/mcp…'}
                                </div>
                            </div>
                        </div>
                    </>
                )}
            </section>

            <section className="mcp-docs-panel page-section-anchor" id="faq">
                <h2 className="mcp-docs-h2">Questions people ask</h2>
                <div className="mcp-docs-faq">
                    {FAQS.map((item, idx) => {
                        const open = openFaq === idx;
                        return (
                            <div
                                key={item.q}
                                className={`mcp-docs-faq-item${open ? ' is-open' : ''}`}
                            >
                                <button
                                    type="button"
                                    aria-expanded={open}
                                    onClick={() => setOpenFaq(open ? -1 : idx)}
                                >
                                    <span>{item.q}</span>
                                    <span aria-hidden="true">{open ? '−' : '+'}</span>
                                </button>
                                {open && <p>{item.a}</p>}
                            </div>
                        );
                    })}
                </div>
            </section>

            <section className="mcp-docs-panel" style={{ paddingTop: 18, paddingBottom: 18 }}>
                <h2 className="mcp-docs-h2" style={{ fontSize: 17 }}>
                    Also useful
                </h2>
                <ul className="mcp-docs-links">
                    <li>
                        <a href="/">Public dashboard</a> · browse the same figures in the browser
                    </li>
                    <li>
                        <a href="/privacy">Privacy</a> · what we collect and how MCP calls are handled
                    </li>
                    <li>
                        <a href="/terms">Terms</a> · open data license (ODbL) and rounding notes
                    </li>
                    <li>
                        <a href="/contact">Contact</a> · Rotaract South Asia MDIO
                    </li>
                </ul>
            </section>
        </div>
    );
}
