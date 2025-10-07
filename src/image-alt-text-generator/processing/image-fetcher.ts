import type { ImageAnalysisRequest } from '../types'

/**
 * Image fetching utilities with file:// URL handling and content validation
 */
export class ImageFetcher {
  private memoryManager: any // Will be injected

  constructor(memoryManager?: any) {
    this.memoryManager = memoryManager
  }

  /**
   * Request image data from background script for multimodal processing with file:// URL handling.
   */
  async requestImageFromBackground(imageSrc: string): Promise<Blob | null> {
    try {
      console.log('🖼️  Requesting image data:', imageSrc.substring(0, 60) + '...')

      // Handle file:// URLs directly in content script to avoid background validation
      if (imageSrc.startsWith('file://')) {
        console.log('📁 File:// URL detected, fetching directly in content script')
        return await this.fetchImageInContentScript(imageSrc)
      }

      // Try background script fetch first for HTTP/HTTPS URLs
      try {
        const fetchResponse = await chrome.runtime.sendMessage({
          type: 'FETCH_IMAGE',
          imageUrl: imageSrc,
          requestId: `alt_text_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          options: {
            timeout: 10000, // 10 second timeout
            maxSize: 10 * 1024 * 1024, // 10MB max
            allowedContentTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml']
          }
        })

        if (fetchResponse?.type === 'FETCH_IMAGE_RESPONSE' && fetchResponse.success && fetchResponse.blob) {
          console.log('🖼️  Successfully received image blob from background:', fetchResponse.size, 'bytes')
          return fetchResponse.blob
        }
      } catch (backgroundError) {
        console.warn('🖼️  Background script fetch failed, trying content script fallback:', backgroundError)

        // Fallback: fetch directly in content script for same-origin URLs
        return await this.fetchImageInContentScript(imageSrc)
      }

      console.warn('🖼️  Failed to fetch image blob: No valid response')
      return null
    } catch (error) {
      console.error('🖼️  Error requesting image:', error)
      return null
    }
  }

  /**
   * Fetch image directly in content script for file:// URLs and same-origin fallback.
   */
  async fetchImageInContentScript(imageSrc: string): Promise<Blob | null> {
    try {
      console.log('📥 Attempting to fetch image in content script:', imageSrc)

      const response = await fetch(imageSrc)

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`)
      }

      const contentType = response.headers.get('content-type')
      if (!contentType || !contentType.startsWith('image/')) {
        throw new Error(`Invalid content type: ${contentType}`)
      }

      const blob = await response.blob()

      if (blob.size > 10 * 1024 * 1024) { // 10MB limit
        throw new Error(`Image too large: ${blob.size} bytes`)
      }

      console.log(`📥 Successfully fetched image in content script: ${blob.size} bytes, ${contentType}`)

      // Track blob for memory management
      if (this.memoryManager) {
        this.memoryManager.trackBlob(blob)
      }

      return blob

    } catch (error) {
      console.error('📥 Failed to fetch image in content script:', error)
      return null
    }
  }

  /**
   * Generate enhanced cache key that includes image availability
   */
  generateEnhancedCacheKey(imageSrc: string, context: string, hasImage: boolean): { imageSrc: string; context: string } {
    const imageSuffix = hasImage ? '_with_image' : '_text_only'
    const contextSuffix = context.length > 50 ? `_${context.substring(0, 50).replace(/\s+/g, '_')}` : `_${context.replace(/\s+/g, '_')}`

    return {
      imageSrc: `${imageSrc}${imageSuffix}`,
      context: `${context}${contextSuffix}`
    }
  }

  /**
   * Create a description of the image based on available information
   */
  createImageDescription(request: ImageAnalysisRequest): string {
    let description = ''

    // Use filename as a hint if available
    if (request.imageSrc) {
      const filename = request.imageSrc.split('/').pop() || ''
      const cleanFilename = filename.split('?')[0] // Remove query parameters
      if (cleanFilename && !cleanFilename.includes('.') === false) {
        const nameWithoutExt = cleanFilename.substring(0, cleanFilename.lastIndexOf('.'))
        description += `Filename: ${nameWithoutExt}. `
      }
    }

    // Add surrounding context
    if (request.surroundingContext) {
      description += `Context: ${request.surroundingContext}`
    }

    // Add image attributes as hints
    const img = request.imageElement
    if (img.title) {
      description += ` Title: ${img.title}.`
    }

    if (img.className) {
      description += ` Classes: ${img.className}.`
    }

    return description || 'Image with no additional context available'
  }

  /**
   * Apply generated alt text to DOM element
   */
  applyAltTextToElement(element: HTMLImageElement, altText: string): void {
    try {
      element.setAttribute('alt', altText)
      console.log('Applied alt text to image:', altText)
    } catch (error) {
      console.error('Failed to apply alt text to element:', error)
    }
  }

  /**
   * Calculate confidence score for generated alt text
   */
  calculateConfidence(altText: string, context: string): number {
    let confidence = 0.5 // Base confidence

    // Higher confidence for longer, more descriptive alt text
    if (altText.length > 20) confidence += 0.2
    if (altText.length > 50) confidence += 0.1

    // Higher confidence if alt text relates to context
    if (context && altText.toLowerCase().includes(context.toLowerCase().substring(0, 20))) {
      confidence += 0.2
    }

    // Higher confidence for specific image types that are easier to describe
    const imgSrc = context.toLowerCase()
    if (imgSrc.includes('logo') || imgSrc.includes('icon')) {
      confidence += 0.1
    }

    return Math.min(confidence, 1.0)
  }
}