import { createMcpHandler } from 'mcp-handler';
import { z } from 'zod';
import { preScan } from '@/backend/prescan';
import { inspectLink } from '@/backend/tools/link';
import { checkDomain } from '@/backend/tools/domain';
import { checkPhone, checkUpi } from '@/backend/tools/phone-upi';
import { searchScamPatterns } from '@/backend/tools/patterns';
import { getClientIp, rateLimit } from '@/backend/request';

/**
 * MCP server: exposes Satark's investigation tools to any MCP client
 * (Claude Desktop, Cursor, VS Code...) at /api/mcp over Streamable HTTP.
 *
 * Same functions as the in-app agent (one implementation, two transports).
 * Deliberately READ-ONLY: report_scam is not exposed, because external MCP
 * clients may auto-approve tool calls and we require a human for writes.
 */

const asText = (data: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] });

const mcp = createMcpHandler(
  (server) => {
    server.registerTool(
      'prescan_message',
      {
        title: 'Pre-scan a suspicious message',
        description: 'Extract links, phone numbers, UPI IDs, urgency cues and AI-manipulation attempts from a message (no network calls).',
        inputSchema: z.object({ message: z.string().min(1).max(4000) }),
      },
      async ({ message }) => asText(preScan(message)),
    );
    server.registerTool(
      'inspect_link',
      {
        title: 'Safely inspect a link',
        description: 'Follow redirects (SSRF-protected, no JavaScript) and report final domain, page title and sensitive-data forms.',
        inputSchema: z.object({ url: z.string().min(4).max(500) }),
      },
      async ({ url }) => asText(await inspectLink(url)),
    );
    server.registerTool(
      'check_domain',
      {
        title: 'Check a domain',
        description: 'Domain age (RDAP), DNS, brand look-alike detection and community reports.',
        inputSchema: z.object({ domain: z.string().min(3).max(253) }),
      },
      async ({ domain }) => asText(await checkDomain(domain)),
    );
    server.registerTool(
      'check_phone',
      {
        title: 'Check a phone number',
        description: 'Country, line type, TRAI numbering rules and community reports.',
        inputSchema: z.object({ phone: z.string().min(6).max(25) }),
      },
      async ({ phone }) => asText(await checkPhone(phone)),
    );
    server.registerTool(
      'check_upi',
      {
        title: 'Check a UPI ID',
        description: 'UPI handle provider, suspicious naming and community reports.',
        inputSchema: z.object({ upiId: z.string().min(3).max(100) }),
      },
      async ({ upiId }) => asText(await checkUpi(upiId)),
    );
    server.registerTool(
      'search_scam_patterns',
      {
        title: 'Search Indian scam patterns',
        description: 'Keyword search over known fraud playbooks built from official advisories.',
        inputSchema: z.object({ query: z.string().min(3).max(300) }),
      },
      async ({ query }) => asText(searchScamPatterns(query, 3)),
    );
  },
  { serverInfo: { name: 'satark-scam-investigator', version: '1.0.0' } },
);

async function handler(req: Request) {
  const limit = await rateLimit(`mcp:${getClientIp(req)}`, 60, 600);
  if (!limit.ok) return Response.json({ error: 'Rate limit exceeded' }, { status: 429 });
  return mcp(req);
}

export { handler as GET, handler as POST };
