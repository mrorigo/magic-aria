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
    console.log('🔍 [DEBUG] ImageAwareCacheAdapter.get called:', {
      imageSrc: imageSrc?.substring(0, 60),
      contextLength: context?.length ?? 0,
      hasImageBlob: !!imageBlob,
      imageBlobType: imageBlob ? Object.getPrototypeOf(imageBlob)?.constructor?.name ?? 'unknown' : 'no blob'
    })

    const imageHash = imageBlob ? await this.getImageHash(imageBlob) : undefined
    return this.persistentCache.getByParams({ imageSrc, context, imageHash })
  }

  async set(imageSrc: string, context: string, entry: Omit<ImageAwareCacheEntry, 'timestamp' | 'expiresAt'>, imageBlob?: Blob): Promise<void> {
    console.log('🔍 [DEBUG] ImageAwareCacheAdapter.set called:', {
      imageSrc: imageSrc?.substring(0, 60),
      contextLength: context?.length ?? 0,
      hasImageBlob: !!imageBlob,
      imageBlobType: imageBlob ? Object.getPrototypeOf(imageBlob)?.constructor?.name ?? 'unknown' : 'no blob'
    })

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
    console.log('🔍 [DEBUG] getImageHash called with:', {
      type: typeof imageBlob,
      isBlob: imageBlob instanceof Blob,
      hasArrayBuffer: typeof imageBlob?.arrayBuffer === 'function',
      size: imageBlob?.size,
      blobType: imageBlob?.type,
      stack: new Error().stack?.split('\n')[2]?.trim() // Get caller info
    })

    // Additional validation in getImageHash
    if (!imageBlob) {
      console.error('❌ [DEBUG] getImageHash: imageBlob is null/undefined')
      return `fallback_${Date.now()}_null_input`
    }

    if (!(imageBlob instanceof Blob)) {
      console.error('❌ [DEBUG] getImageHash: imageBlob is not a Blob instance:', {
        actualType: typeof imageBlob,
        constructor: imageBlob ? Object.getPrototypeOf(imageBlob)?.constructor?.name ?? 'unknown' : 'null/undefined'
      })
      return `fallback_${Date.now()}_not_blob_input`
    }

    const key = `${imageBlob.size}_${imageBlob.type}_${Date.now()}`

    if (this.imageHashCache.has(key)) {
      const hash = this.imageHashCache.get(key)
      return hash ?? `fallback_${Date.now()}_no_hash`
    }

    // Generate SHA-256 hash of image content
    const hash = await this.generateImageContentHash(imageBlob)
    this.imageHashCache.set(key, hash)

    return hash
  }

  private async generateImageContentHash(imageBlob: Blob): Promise<string> {
    try {
      // DIAGNOSTIC LOGGING: Validate blob object
      console.log('🔍 [DEBUG] generateImageContentHash called with:', {
        type: typeof imageBlob,
        constructor: imageBlob ? Object.getPrototypeOf(imageBlob)?.constructor?.name ?? 'unknown' : 'null/undefined',
        isBlob: imageBlob instanceof Blob,
        hasArrayBuffer: typeof imageBlob?.arrayBuffer === 'function',
        size: imageBlob?.size,
        blobType: imageBlob?.type,
        toString: Object.prototype.toString.call(imageBlob)
      })

      // Additional validation before calling arrayBuffer
      if (!imageBlob) {
        console.error('❌ [DEBUG] imageBlob is null/undefined')
        return `fallback_${Date.now()}_null`
      }

      if (!(imageBlob instanceof Blob)) {
        console.error('❌ [DEBUG] imageBlob is not a Blob instance:', {
          actualType: typeof imageBlob,
          constructor: imageBlob ? Object.getPrototypeOf(imageBlob)?.constructor?.name ?? 'unknown' : 'null/undefined',
          prototype: Object.getPrototypeOf(imageBlob)?.constructor?.name ?? 'unknown'
        })
        return `fallback_${Date.now()}_not_blob`
      }

      if (typeof imageBlob.arrayBuffer !== 'function') {
        console.error('❌ [DEBUG] imageBlob.arrayBuffer is not a function:', {
          arrayBufferType: typeof imageBlob.arrayBuffer,
          hasArrayBuffer: 'arrayBuffer' in imageBlob
        })
        return `fallback_${Date.now()}_no_arraybuffer`
      }

      const arrayBuffer = await imageBlob.arrayBuffer()
      console.log('✅ [DEBUG] Successfully got arrayBuffer, size:', arrayBuffer.byteLength)

      const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', arrayBuffer)
      const hashArray = Array.from(new Uint8Array(hashBuffer))
      const hash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
      console.log('✅ [DEBUG] Generated hash:', hash.substring(0, 16))
      return hash.substring(0, 16) // Use first 16 chars for key
    } catch (error) {
      console.error('❌ [DEBUG] Failed to generate image hash:', {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : 'No stack trace',
        blobInfo: imageBlob ? {
          size: imageBlob.size,
          type: imageBlob.type,
          constructor: imageBlob ? Object.getPrototypeOf(imageBlob)?.constructor?.name ?? 'unknown' : 'null/undefined'
        } : 'null/undefined'
      })
      const errorMessage = error instanceof Error ? error.message : String(error)
      return `fallback_${Date.now()}_${errorMessage.replace(/[^a-zA-Z0-9]/g, '_')}`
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