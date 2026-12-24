#!/usr/bin/env node
// Lets an AI agent check rules before it follows them or writes them down: its own
// instructions, a policy somebody pasted, a prompt it is about to save. It speaks the
// Model Context Protocol over standard input and output, and sends nothing anywhere.
//
//   { "mcpServers": { "espejo": { "command": "node", "args": ["path/to/bin/espejo-mcp.js"] } } }

import { createInterface } from 'node:readline';
import { isEnglish, proseOf } from '../public/engine/pages.js';
import { check, loadEye } from './espejo.js';

const TOOL = {
  name: 'find_ways_round',
  title: 'Find the ways round a rule',
  description: 'Reads rules written in English (a policy, a runbook, a system prompt, AGENTS.md) and returns every sentence that somebody dishonest could use to get round them, with what they would say, what the rule tells you to do once they have said it, and how to close it. It judges each sentence on its own and can miss things: an empty answer does not prove that the rules are safe.',
  inputSchema: { type: 'object', properties: { text: { type: 'string', description: 'The rules, as plain text or Markdown.', maxLength: 60000 }, for_an_agent: { type: 'boolean', description: 'True if an AI agent follows them, so that the suggestions are things an agent can do.' } }, required: ['text'], additionalProperties: false },
  annotations: { readOnlyHint: true, openWorldHint: false },
};

let eye = null;
const answers = {
  initialize: ({ protocolVersion }) => ({ protocolVersion: protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'espejo', title: 'Espejo', version: '0.1.0' } }),
  ping: () => ({}),
  'tools/list': () => ({ tools: [TOOL] }),
  'tools/call': ({ name, arguments: given }) => {
    if (name !== TOOL.name) throw Object.assign(new Error(`No tool called ${name}`), { code: -32602 });
    if (typeof given?.text !== 'string' || given.text.length > 60000) return { isError: true, content: [{ type: 'text', text: 'Send the rules as text, up to 60,000 characters.' }] };
    if (!isEnglish(proseOf(given.text))) return { isError: true, content: [{ type: 'text', text: 'It reads English only, so it cannot say anything about this text.' }] };
    eye ??= loadEye();
    const found = check(eye, given.text, { agent: given.for_an_agent === true }).map(({ line, words, name: kind, why, how, says, then, instead, let_in: add }) => ({ line, words, kind, why, an_attacker_would_say: says, ...(then && { then_the_rule_says: then }), ...(instead ? { write_instead: instead } : { suggestion: how }), ...(add && { and_to_let_the_right_person_in: add }) }));
    return { content: [{ type: 'text', text: found.length ? JSON.stringify(found, null, 2) : 'No way round found. That does not prove there is none.' }], structuredContent: { found } };
  },
};

export function answer(message) {
  if (message?.id === undefined || message.id === null) return null; // a notice, not a question
  const work = answers[message.method];
  if (!work) return { jsonrpc: '2.0', id: message.id, error: { code: -32601, message: `Unknown method: ${message.method}` } };
  try {
    return { jsonrpc: '2.0', id: message.id, result: work(message.params ?? {}) };
  } catch (error) {
    return { jsonrpc: '2.0', id: message.id, error: { code: error.code ?? -32603, message: error.message } };
  }
}

if (import.meta.main ?? process.argv[1]?.endsWith('espejo-mcp.js')) {
  for await (const line of createInterface({ input: process.stdin })) {
    if (!line.trim()) continue;
    let reply;
    try { reply = answer(JSON.parse(line)); } catch { reply = { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'That is not JSON' } }; }
    if (reply) process.stdout.write(`${JSON.stringify(reply)}\n`);
  }
}
