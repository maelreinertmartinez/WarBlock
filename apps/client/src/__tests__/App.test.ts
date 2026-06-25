import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import App from '../App.vue'

describe('App.vue', () => {
  it('renders without crashing', () => {
    const wrapper = mount(App)
    expect(wrapper.exists()).toBe(true)
  })

  it('displays WarBlock in the title', () => {
    const wrapper = mount(App)
    expect(wrapper.text()).toContain('WarBlock')
  })
})
