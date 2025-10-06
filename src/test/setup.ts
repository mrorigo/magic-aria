// Test setup file for Vitest
import { beforeAll, afterEach, vi } from 'vitest'
import { setupChromeMocks, resetChromeMocks } from './chrome-mocks'
import { JSDOM } from 'jsdom'

// Setup comprehensive Chrome extension API mocks
const mockChrome = setupChromeMocks()

// Make mocks available globally for tests
Object.defineProperty(global, 'chrome', {
  value: mockChrome,
  writable: true
})

// Setup JSDOM environment for DOM testing
const jsdom = new JSDOM('<!DOCTYPE html><html><body></body></html>', {
  url: 'https://example.com',
  pretendToBeVisual: true,
  resources: 'usable'
})

const { window } = jsdom

// Setup global DOM APIs
Object.defineProperty(global, 'window', {
  value: window,
  writable: true
})

Object.defineProperty(global, 'document', {
  value: window.document,
  writable: true
})

Object.defineProperty(global, 'navigator', {
  value: window.navigator,
  writable: true
})

Object.defineProperty(global, 'DOMParser', {
  value: window.DOMParser,
  writable: true
})

// Setup other global objects that might be needed
Object.defineProperty(global, 'HTMLElement', {
  value: window.HTMLElement,
  writable: true
})

Object.defineProperty(global, 'HTMLImageElement', {
  value: window.HTMLImageElement,
  writable: true
})

Object.defineProperty(global, 'HTMLInputElement', {
  value: window.HTMLInputElement,
  writable: true
})

Object.defineProperty(global, 'HTMLAnchorElement', {
  value: window.HTMLAnchorElement,
  writable: true
})

Object.defineProperty(global, 'HTMLButtonElement', {
  value: window.HTMLButtonElement,
  writable: true
})

Object.defineProperty(global, 'HTMLFormElement', {
  value: window.HTMLFormElement,
  writable: true
})

Object.defineProperty(global, 'HTMLLabelElement', {
  value: window.HTMLLabelElement,
  writable: true
})

Object.defineProperty(global, 'HTMLHeadingElement', {
  value: window.HTMLHeadingElement,
  writable: true
})

// Mock IntersectionObserver for testing
Object.defineProperty(global, 'IntersectionObserver', {
  value: class MockIntersectionObserver {
    constructor(callback: any, options: any) {
      this.callback = callback
      this.options = options
    }

    callback: any
    options: any

    observe(element: Element) {
      // Simulate immediate intersection for testing
      setTimeout(() => {
        if (this.callback) {
          this.callback([{
            target: element,
            isIntersecting: true,
            intersectionRatio: 1.0
          }])
        }
      }, 0)
    }

    unobserve() {
      // Mock implementation
    }

    disconnect() {
      // Mock implementation
    }
  },
  writable: true
})

// Setup global test environment
beforeAll(() => {
  // Global test setup if needed
})

afterEach(() => {
  // Clean up after each test
  vi.clearAllMocks()
  resetChromeMocks(mockChrome)

  // Clear DOM changes
  document.body.innerHTML = ''
  document.head.innerHTML = ''
})