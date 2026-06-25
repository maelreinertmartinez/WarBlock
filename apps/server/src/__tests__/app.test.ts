import { describe, it, expect } from 'vitest'
import { createApp } from '../index'

describe('server/app', () => {
  it('createApp returns an object with version', () => {
    const app = createApp()
    expect(app.version).toBeDefined()
  })

  it('start method exists', () => {
    const app = createApp()
    expect(typeof app.start).toBe('function')
  })
})
