import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { expect, it, vi } from 'vitest'
import { apply, Config } from '../src/index.ts'

it('registers with the host and generates a report from the current session snapshot', async () => {
  const cwd = await mkdtemp(join(tmpdir(), 'dsh-token-dashboard-'))
  try {
    const session = { id: 's1', createdAt: 1700000000000, cwd }
    const event = { type: 'assistant/message', time: session.createdAt, data: {
      message: { source: { provider: 'local', model: 'fixture' } },
      usage: { inputTokens: 7, outputTokens: 2, cacheReadTokens: 3 },
    } }
    const sessionQuery = {
      listSessions: vi.fn(async () => [{ header: session }]),
      readSession: vi.fn(async () => ({ session, inheritedEventCount: 1, events: [event, event] })),
      readTitle: vi.fn(async () => ({ title: 'Example session' })),
    }
    const register = vi.fn()
    apply({ tools: { register }, sessionQuery } as unknown as Context, Config({ fileName: 'token-dashboard.html', readConcurrency: 4 }))
    expect(register).toHaveBeenCalledTimes(1)
    const tool = register.mock.calls[0]![0]
    expect(tool.name).toBe('token_dashboard')
    const signal = new AbortController().signal
    const result = await tool.execute({}, { agent: { id: session.id }, signal })
    expect(sessionQuery.listSessions).toHaveBeenCalledWith(signal)
    expect(sessionQuery.readTitle).toHaveBeenCalledWith('s1', signal)
    expect(result).toContain('Total tokens: 12')
    const html = await readFile(join(cwd, 'token-dashboard.html'), 'utf8')
    expect(html).toContain('Example session')
    expect(html).toContain('fixture')
  } finally {
    await rm(cwd, { recursive: true, force: true })
  }
})
