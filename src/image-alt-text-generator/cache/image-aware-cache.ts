import type { ImageAwareCacheEntry, EnhancedAltTextGenerationOptions } from '../types'
import { PersistentCacheAdapter } from '../../persistent-cache-adapter'
import { MemoryManager } from '../infrastructure/memory-manager'

/**
 * Enhanced image-aware cache adapter using persistent cache with content hashing and advanced metrics
 */
export class ImageAwareCacheAdapter {
  private persistentCache: PersistentCacheAdapter<ImageAwareCacheEntry>
  private imageHashCache = new Map<string, string>()
  private memoryManager: MemoryManager

  constructor(options: EnhancedAltTextGenerationOptions) {
    this.persistentCache = new PersistentCacheAdapter<ImageAwareCacheEntry>((params: { imageSrc: string; context: string; imageHash?: string }) => {
      return this.generateImageAwareKey(params)
    }, {
      url: window.location.href,
      analyzerType: 'image-alt-text-generator',
      enableFallback: true,
      operationTimeout: 5000
    })
    this.memoryManager = new MemoryManager(options)
  }

  private generateImageAwareKey(params: { imageSrc: string; context: string; imageHash?: string }): string {
    const { imageSrc, context, imageHash } = params

    // Create base key with image hash if available
    const baseKey = imageHash ? `${imageSrc}_${imageHash}` : `${imageSrc}_no_image`
    const contextHash = this.simpleHash(context)

    return `${baseKey}_${contextHash}`.substring(0, 64) // Limit key length
  }

  private simpleHash(str: string): string {
    let hash = 0
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i)
      hash = ((hash << 5) - hash) + char
      hash = hash & hash // Convert to 32-bit integer
    }
    return Math.abs(hash).toString(36)
  }

  async get(imageSrc: string, context: string, imageBlob?: Blob): Promise<ImageAwareCacheEntry | null> {
    const imageHash = imageBlob ? await this.getImageHash(imageBlob) : undefined
    return this.persistentCache.getByParams({ imageSrc, context, imageHash })
  }

  async set(imageSrc: string, context: string, entry: Omit<ImageAwareCacheEntry, 'timestamp' | 'expiresAt'>, imageBlob?: Blob): Promise<void> {
    const imageHash = imageBlob ? await this.getImageHash(imageBlob) : undefined
    const fullEntry: ImageAwareCacheEntry = {
      ...entry,
      imageHash,
      timestamp: Date.now(),
      expiresAt: Date.now() + (24 * 60 * 60 * 1000), // 24 hours
      domain: window.location.hostname
    }

    await this.persistentCache.setByParams({ imageSrc, context, imageHash }, fullEntry)

    // Memory management
    if (imageBlob) {
      this.memoryManager.trackBlob(imageBlob)
    }
  }

  private async getImageHash(imageBlob: Blob): Promise<string> {
    const key = `${imageBlob.size}_${imageBlob.type}_${Date.now()}`

    if (this.imageHashCache.has(key)) {
      return this.imageHashCache.get(key)!
    }

    // Generate SHA-256 hash of image content
    const hash = await this.generateImageContentHash(imageBlob)
    this.imageHashCache.set(key, hash)

    return hash
  }

  private async generateImageContentHash(imageBlob: Blob): Promise<string> {
    try {
      const arrayBuffer = await imageBlob.arrayBuffer()
      const hashBuffer = await crypto.subtle.digest('SHA-256', arrayBuffer)
      const hashArray = Array.from(new Uint8Array(hashBuffer))
      const hash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
      return hash.substring(0, 16) // Use first 16 chars for key
    } catch (error) {
      console.warn('Failed to generate image hash:', error)
      return `fallback_${Date.now()}`
    }
  }

  clear(): void {
    this.persistentCache.clearSync()
    this.imageHashCache.clear()
  }

  cleanup(): void {
    this.persistentCache.cleanupSync()
    this.memoryManager.cleanup()
  }

  getStats(): { size: number; maxSize: number; domains: string[] } {
    return this.persistentCache.getStatsSync()
  }

  getKeys(): string[] {
    return this.persistentCache.getKeysSync()
  }

  getMemoryUsage(): { cacheSize: number; imageHashCacheSize: number; blobCount: number } {
    return {
      cacheSize: this.getStats().size,
      imageHashCacheSize: this.imageHashCache.size,
      blobCount: this.memoryManager.getBlobCount()
    }
  }
}