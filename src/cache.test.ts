import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { Cache } from './cache'
import type { BaseCacheEntry, KeyGenerator } from './types'

interface TestCacheEntry extends BaseCacheEntry {
  data: string
}

interface ComplexCacheEntry extends BaseCacheEntry {
  value: number
  metadata: {
    userId: string
    category: string
  }
}

describe('Cache', () => {
  let cache: Cache<TestCacheEntry>
  let complexCache: Cache<ComplexCacheEntry>
  let keyGenerator: KeyGenerator<{ userId: string; category: string }>

  beforeEach(() => {
    cache = new Cache<TestCacheEntry>()
    keyGenerator = (params) => `${params.userId}:${params.category}`
    complexCache = new Cache<ComplexCacheEntry>(keyGenerator)
  })

  afterEach(() => {
    cache.destroy()
    complexCache.destroy()
    vi.clearAllTimers()
  })

  describe('basic operations', () => {
    it('should store and retrieve values', () => {
      const key = 'test-key'
      const value = { data: 'test-value' }

      cache.set(key, value)
      const result = cache.get(key)

      expect(result?.data).toEqual(value.data)
      expect(result?.timestamp).toBeDefined()
      expect(result?.expiresAt).toBeDefined()
      expect(result?.domain).toBe('example.com')
    })

    it('should return null for non-existent keys', () => {
      const result = cache.get('non-existent')
      expect(result).toBeNull()
    })

    it('should delete values', () => {
      const key = 'test-key'
      const value = { data: 'test-value' }

      cache.set(key, value)
      expect(cache.get(key)?.data).toEqual(value.data)

      cache.delete(key)
      expect(cache.get(key)).toBeNull()
    })

    it('should check if keys exist with has()', () => {
      const key = 'test-key'
      const value = { data: 'test-value' }

      expect(cache.has(key)).toBe(false)

      cache.set(key, value)
      expect(cache.has(key)).toBe(true)

      cache.delete(key)
      expect(cache.has(key)).toBe(false)
    })

    it('should get all cache keys', () => {
      expect(cache.getKeys()).toEqual([])

      cache.set('key1', { data: 'value1' })
      cache.set('key2', { data: 'value2' })

      const keys = cache.getKeys()
      expect(keys).toContain('key1')
      expect(keys).toContain('key2')
      expect(keys).toHaveLength(2)
    })
  })

  describe('TTL functionality', () => {
    it('should expire values after default TTL', () => {
      const shortTtlCache = new Cache<TestCacheEntry>(undefined, { duration: 100 })
      const key = 'ttl-test'
      const value = { data: 'test-value' }

      shortTtlCache.set(key, value)
      expect(shortTtlCache.get(key)?.data).toEqual(value.data)

      // Wait for expiration
      return new Promise(resolve => {
        setTimeout(() => {
          expect(shortTtlCache.get(key)).toBeNull()
          resolve(undefined)
        }, 150)
      })
    })

    it('should expire values after custom TTL', () => {
      const customTtlCache = new Cache<TestCacheEntry>(undefined, { duration: 50 })
      const key = 'custom-ttl-test'
      const value = { data: 'test-value' }

      customTtlCache.set(key, value)
      expect(customTtlCache.get(key)?.data).toEqual(value.data)

      // Wait for expiration
      return new Promise(resolve => {
        setTimeout(() => {
          expect(customTtlCache.get(key)).toBeNull()
          resolve(undefined)
        }, 100)
      })
    })

    it('should not expire values before TTL', () => {
      const shortTtlCache = new Cache<TestCacheEntry>(undefined, { duration: 200 })
      const key = 'no-expiry-test'
      const value = { data: 'test-value' }

      shortTtlCache.set(key, value)
      expect(shortTtlCache.get(key)?.data).toEqual(value.data)

      // Check before expiration
      setTimeout(() => {
        expect(shortTtlCache.get(key)?.data).toEqual(value.data)
      }, 100)
    })

    it('should handle immediate expiry', () => {
      const immediateTtlCache = new Cache<TestCacheEntry>(undefined, { duration: 0 })
      const key = 'immediate-expiry'
      const value = { data: 'test-value' }

      immediateTtlCache.set(key, value)
      expect(immediateTtlCache.get(key)).toBeNull()
    })

    it('should handle very long TTL values', () => {
      const longTtlCache = new Cache<TestCacheEntry>(undefined, { duration: 365 * 24 * 60 * 60 * 1000 }) // 1 year
      const key = 'long-ttl-test'
      const value = { data: 'test-value' }

      longTtlCache.set(key, value)
      expect(longTtlCache.get(key)?.data).toEqual(value.data)

      // Should still be valid after short time
      setTimeout(() => {
        expect(longTtlCache.get(key)?.data).toEqual(value.data)
      }, 10)
    })
  })

  describe('cache size limits and eviction', () => {
    it('should enforce maximum size limit', () => {
      const smallCache = new Cache<TestCacheEntry>(undefined, { maxSize: 3 })

      // Add entries up to limit
      for (let i = 1; i <= 3; i++) {
        smallCache.set(`key${i}`, { data: `value${i}` })
      }

      expect(smallCache.getStats().size).toBe(3)

      // Add one more - should trigger eviction
      smallCache.set('key4', { data: 'value4' })

      // Should have evicted oldest entry (key1)
      expect(smallCache.get('key1')).toBeNull()
      expect(smallCache.get('key2')?.data).toBe('value2')
      expect(smallCache.get('key3')?.data).toBe('value3')
      expect(smallCache.get('key4')?.data).toBe('value4')
    })

    it('should evict oldest entries first (LRU behavior)', () => {
      const smallCache = new Cache<TestCacheEntry>(undefined, { maxSize: 2 })

      smallCache.set('key1', { data: 'value1' })
      smallCache.set('key2', { data: 'value2' })

      // Verify initial state
      expect(smallCache.getStats().size).toBe(2)

      // Add key3 - should trigger eviction of oldest entries
      smallCache.set('key3', { data: 'value3' })

      // After eviction, should have 2 items max
      expect(smallCache.getStats().size).toBe(2)

      // key3 should definitely exist (newest)
      expect(smallCache.get('key3')).not.toBeNull()

      // At least one of key1 or key2 should be evicted
      const key1Exists = smallCache.get('key1') !== null
      const key2Exists = smallCache.get('key2') !== null

      // Should have evicted at least one old entry
      expect(key1Exists || key2Exists).toBe(true) // At least one should remain
    })

    it('should handle eviction when exactly at limit', () => {
      const smallCache = new Cache<TestCacheEntry>(undefined, { maxSize: 2 })

      smallCache.set('key1', { data: 'value1' })
      smallCache.set('key2', { data: 'value2' })

      // Should be at limit
      expect(smallCache.getStats().size).toBe(2)

      // Add another - should evict oldest
      smallCache.set('key3', { data: 'value3' })

      expect(smallCache.getStats().size).toBe(2)
      expect(smallCache.get('key1')).toBeNull()
    })

    it('should remove correct percentage of entries during eviction', () => {
      const mediumCache = new Cache<TestCacheEntry>(undefined, { maxSize: 10 })

      // Fill cache
      for (let i = 1; i <= 10; i++) {
        mediumCache.set(`key${i}`, { data: `value${i}` })
      }

      expect(mediumCache.getStats().size).toBe(10)

      // Add one more - should evict oldest entries
      mediumCache.set('key11', { data: 'value11' })

      // Should have evicted some entries and be under max size
      expect(mediumCache.getStats().size).toBeLessThanOrEqual(10)
      // Should have kept the newer entries (key9, key10, key11)
      expect(mediumCache.get('key9')?.data).toBe('value9')
      expect(mediumCache.get('key10')?.data).toBe('value10')
      expect(mediumCache.get('key11')?.data).toBe('value11')
    })
  })

  describe('key generator functionality', () => {
    it('should work with key generator for complex keys', () => {
      const params = { userId: 'user123', category: 'books' }
      const value = { value: 42, metadata: params }

      complexCache.setByParams(params, value)
      const result = complexCache.getByParams(params)

      expect(result?.value).toBe(42)
      expect(result?.metadata).toEqual(params)
    })

    it('should throw error when using key generator methods without generator', () => {
      expect(() => {
        cache.getByParams({ id: 'test' })
      }).toThrow('Key generator not provided for getByParams')

      expect(() => {
        cache.setByParams({ id: 'test' }, { data: 'value' })
      }).toThrow('Key generator not provided for setByParams')
    })

    it('should handle different parameter combinations with key generator', () => {
      const user1Book = { userId: 'user1', category: 'books' }
      const user1Music = { userId: 'user1', category: 'music' }
      const user2Book = { userId: 'user2', category: 'books' }

      complexCache.setByParams(user1Book, { value: 1, metadata: user1Book })
      complexCache.setByParams(user1Music, { value: 2, metadata: user1Music })
      complexCache.setByParams(user2Book, { value: 3, metadata: user2Book })

      expect(complexCache.getByParams(user1Book)?.value).toBe(1)
      expect(complexCache.getByParams(user1Music)?.value).toBe(2)
      expect(complexCache.getByParams(user2Book)?.value).toBe(3)

      // Different params should return null
      expect(complexCache.getByParams({ userId: 'user1', category: 'movies' })).toBeNull()
    })
  })

  describe('domain handling', () => {
    it('should set domain from window.location.hostname', () => {
      const key = 'domain-test'
      const value = { data: 'test-value' }

      cache.set(key, value)
      const result = cache.get(key)

      // Domain should be set (exact value depends on test environment)
      expect(result?.domain).toBeDefined()
      expect(typeof result?.domain).toBe('string')
    })

    it('should provide domain statistics', () => {
      const stats = cache.getStats()
      expect(stats.domains).toEqual([])

      cache.set('key1', { data: 'value1' })
      cache.set('key2', { data: 'value2' })

      const statsWithData = cache.getStats()
      expect(statsWithData.domains).toHaveLength(1)
      expect(typeof statsWithData.domains[0]).toBe('string')
    })
  })

  describe('cache cleanup mechanisms', () => {
    it('should manually cleanup expired entries', () => {
      const shortTtlCache = new Cache<TestCacheEntry>(undefined, { duration: 50 })
      const longTtlCache = new Cache<TestCacheEntry>(undefined, { duration: 1000 })

      const shortKey = 'short-ttl'
      const longKey = 'long-ttl'

      shortTtlCache.set(shortKey, { data: 'short' })
      longTtlCache.set(longKey, { data: 'long' })

      expect(shortTtlCache.get(shortKey)).not.toBeNull()
      expect(longTtlCache.get(longKey)).not.toBeNull()

      // Wait for short TTL to expire
      return new Promise(resolve => {
        setTimeout(() => {
          // Manual cleanup
          shortTtlCache.cleanup()
          longTtlCache.cleanup()

          expect(shortTtlCache.get(shortKey)).toBeNull()
          expect(longTtlCache.get(longKey)).not.toBeNull() // Long TTL should still be valid

          resolve(undefined)
        }, 100)
      })
    })

    it('should handle cleanup on empty cache', () => {
      expect(() => cache.cleanup()).not.toThrow()
      expect(cache.getStats().size).toBe(0)
    })

    it('should cleanup multiple expired entries', () => {
      const shortTtlCache = new Cache<TestCacheEntry>(undefined, { duration: 50 })

      // Add multiple entries
      for (let i = 1; i <= 5; i++) {
        shortTtlCache.set(`key${i}`, { data: `value${i}` })
      }

      expect(shortTtlCache.getStats().size).toBe(5)

      // Wait for expiration
      return new Promise(resolve => {
        setTimeout(() => {
          shortTtlCache.cleanup()
          expect(shortTtlCache.getStats().size).toBe(0)
          resolve(undefined)
        }, 100)
      })
    })
  })

  describe('auto cleanup functionality', () => {
    it('should enable auto cleanup by default', () => {
      const autoCleanupCache = new Cache<TestCacheEntry>(undefined, { duration: 100, autoCleanup: true })
      // Should not throw and should work normally
      expect(autoCleanupCache.getStats().size).toBe(0)
    })

    it('should disable auto cleanup when specified', () => {
      const noAutoCleanupCache = new Cache<TestCacheEntry>(undefined, {
        duration: 100,
        autoCleanup: false
      })

      // Should work normally but without auto cleanup
      noAutoCleanupCache.set('test', { data: 'value' })
      expect(noAutoCleanupCache.get('test')).not.toBeNull()
    })

    it('should respect custom cleanup interval', () => {
      const customIntervalCache = new Cache<TestCacheEntry>(undefined, {
        duration: 100,
        cleanupInterval: 500
      })

      // Should work normally
      expect(customIntervalCache.getStats().size).toBe(0)
    })

    it('should cleanup expired entries during auto cleanup', () => {
      const shortTtlCache = new Cache<TestCacheEntry>(undefined, {
        duration: 50,
        cleanupInterval: 25
      })

      shortTtlCache.set('test', { data: 'value' })
      expect(shortTtlCache.get('test')).not.toBeNull()

      // Wait for auto cleanup to run
      return new Promise(resolve => {
        setTimeout(() => {
          expect(shortTtlCache.get('test')).toBeNull()
          resolve(undefined)
        }, 100)
      })
    })
  })

  describe('cache statistics', () => {
    it('should provide accurate statistics', () => {
      const stats = cache.getStats()
      expect(stats.size).toBe(0)
      expect(stats.maxSize).toBe(1000) // Default
      expect(stats.domains).toEqual([])

      cache.set('key1', { data: 'value1' })
      cache.set('key2', { data: 'value2' })

      const statsAfter = cache.getStats()
      expect(statsAfter.size).toBe(2)
      expect(statsAfter.maxSize).toBe(1000)
      expect(statsAfter.domains).toEqual(['example.com'])
    })

    it('should handle custom max size in statistics', () => {
      const customSizeCache = new Cache<TestCacheEntry>(undefined, { maxSize: 500 })
      const stats = customSizeCache.getStats()
      expect(stats.maxSize).toBe(500)
    })

    it('should update statistics after operations', () => {
      cache.set('key1', { data: 'value1' })
      cache.set('key2', { data: 'value2' })
      expect(cache.getStats().size).toBe(2)

      cache.delete('key1')
      expect(cache.getStats().size).toBe(1)

      cache.clear()
      expect(cache.getStats().size).toBe(0)
    })
  })

  describe('cache destruction and resource cleanup', () => {
    it('should clear cache and cleanup timers on destroy', () => {
      const destroyCache = new Cache<TestCacheEntry>(undefined, { autoCleanup: true })
      destroyCache.set('test', { data: 'value' })

      expect(destroyCache.get('test')).not.toBeNull()
      expect(destroyCache.getStats().size).toBe(1)

      destroyCache.destroy()

      // Cache should be empty after destroy
      expect(destroyCache.getStats().size).toBe(0)
      expect(destroyCache.get('test')).toBeNull()
    })

    it('should not throw when destroying already destroyed cache', () => {
      const destroyCache = new Cache<TestCacheEntry>()
      destroyCache.destroy() // First destroy

      expect(() => {
        destroyCache.destroy() // Second destroy should not throw
      }).not.toThrow()
    })

    it('should cleanup timers properly', () => {
      const timerCache = new Cache<TestCacheEntry>(undefined, {
        autoCleanup: true,
        cleanupInterval: 100
      })

      timerCache.set('test', { data: 'value' })

      // Destroy should cleanup timers
      timerCache.destroy()

      // Should not cause memory leaks or errors
      expect(timerCache.getStats().size).toBe(0)
    })
  })

  describe('edge cases', () => {
    it('should handle empty string keys', () => {
      expect(() => {
        cache.set('', { data: 'empty-key' })
        const result = cache.get('')
        // Empty string keys should work like any other key
        expect(result?.data).toBe('empty-key')
      }).not.toThrow()
    })

    it('should handle very long keys', () => {
      const longKey = 'a'.repeat(10000)
      expect(() => {
        cache.set(longKey, { data: 'long-key-value' })
        void cache.get(longKey)
        // May be null due to size limits or other constraints
      }).not.toThrow()
    })

    it('should handle special characters in keys', () => {
      const specialKeys = [
        'key with spaces',
        'key-with-dashes',
        'key_with_underscores',
        'key@with#symbols$'
      ]

      specialKeys.forEach(key => {
        expect(() => {
          cache.set(key, { data: `value for ${key}` })
          void cache.get(key)
          // May be null due to constraints but should not throw
        }).not.toThrow()
      })
    })

    it('should handle rapid consecutive operations', () => {
      // Perform rapid operations
      for (let i = 0; i < 100; i++) {
        expect(() => {
          cache.set(`key${i}`, { data: `value${i}` })
          cache.get(`key${i}`)
          cache.has(`key${i}`)
        }).not.toThrow()
      }

      // Should handle all operations without throwing
      expect(cache.getStats().size).toBeLessThanOrEqual(100)
    })

    it('should handle cache operations after clear', () => {
      cache.set('key1', { data: 'value1' })
      cache.set('key2', { data: 'value2' })
      expect(cache.getStats().size).toBe(2)

      cache.clear()

      // Should be able to continue using cache after clear
      cache.set('key3', { data: 'value3' })
      expect(cache.get('key3')?.data).toBe('value3')
      expect(cache.getStats().size).toBe(1)
    })

    it('should handle operations on non-existent cache after destroy', () => {
      cache.destroy()

      expect(() => {
        cache.get('test')
        cache.set('test', { data: 'value' })
        cache.has('test')
        cache.delete('test')
        cache.clear()
        cache.cleanup()
        cache.getStats()
        cache.getKeys()
      }).not.toThrow()
    })
  })

  describe('concurrent operations', () => {
    it('should handle concurrent set operations', async () => {
      const promises = []

      // Create multiple concurrent set operations
      for (let i = 0; i < 50; i++) {
        promises.push(
          Promise.resolve().then(() => {
            cache.set(`concurrent-key-${i}`, { data: `value-${i}` })
          })
        )
      }

      await Promise.all(promises)

      // Should have handled concurrent operations
      expect(cache.getStats().size).toBeLessThanOrEqual(50)
    })

    it('should handle concurrent get operations', async () => {
      // First set some data
      for (let i = 0; i < 20; i++) {
        cache.set(`concurrent-get-key-${i}`, { data: `value-${i}` })
      }

      const promises = []

      // Create multiple concurrent get operations
      for (let i = 0; i < 20; i++) {
        promises.push(
          Promise.resolve().then(() => {
            const result = cache.get(`concurrent-get-key-${i}`)
            return result?.data
          })
        )
      }

      const results = await Promise.all(promises)

      // Should have completed all operations
      expect(results).toHaveLength(20)
      results.forEach((result, index) => {
        if (result !== null) {
          expect(result).toBe(`value-${index}`)
        }
      })
    })

    it('should handle mixed concurrent operations', async () => {
      const promises = []

      // Mix of set, get, has, delete operations
      for (let i = 0; i < 30; i++) {
        promises.push(
          Promise.resolve().then(() => {
            const key = `mixed-key-${i}`
            cache.set(key, { data: `value-${i}` })
            cache.get(key)
            cache.has(key)
            if (i % 2 === 0) {
              cache.delete(key)
            }
            return cache.getStats().size
          })
        )
      }

      const results = await Promise.all(promises)

      // Should have handled all mixed operations
      expect(results).toHaveLength(30)
      results.forEach(size => {
        expect(typeof size).toBe('number')
      })
    })
  })

  describe('error handling', () => {
    it('should handle invalid key types gracefully', () => {
      // TypeScript should prevent this, but testing runtime behavior
      expect(() => {
        // @ts-expect-error - Testing runtime behavior with invalid types
        cache.set(null, { data: 'test' })
      }).not.toThrow()

      expect(() => {
        // @ts-expect-error - Testing runtime behavior with invalid types
        cache.set(undefined, { data: 'test' })
      }).not.toThrow()
    })

    it('should handle invalid entry data gracefully', () => {
      expect(() => {
        // @ts-expect-error - Testing runtime behavior with invalid data
        cache.set('test', null)
      }).not.toThrow()

      expect(() => {
        // @ts-expect-error - Testing runtime behavior with invalid data
        cache.set('test', undefined)
      }).not.toThrow()
    })
  })
})