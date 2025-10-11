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
   * Request alt text generation from background script using clean approach:
   * 1. Try to fetch image locally in content script
   * 2. If successful, request multimodal generation from background
   * 3. If local fetch fails, request text-only generation from background
   */
  async requestAltTextGeneration(imageSrc: string, context: string): Promise<string | null> {
    try {
      console.log('🖼️  Starting alt text generation for:', imageSrc.substring(0, 60) + '...')

      // Step 1: Try to extract image blob locally in content script
      console.log('📥 Attempting local image extraction in content script...')
      const imageBlob = await this.fetchImageInContentScript(imageSrc)

      if (imageBlob) {
        console.log('✅ Local image extraction successful, requesting multimodal generation')

        // Step 2: Request multimodal generation from background (background will refetch image)
        try {
          const response = await this.requestAltTextWithImage(imageSrc, context)
          if (response) {
            console.log('✅ Multimodal alt text generation successful')
            return response
          }
        } catch (backgroundError) {
          console.warn('⚠️  Multimodal generation failed:', backgroundError)
        }
      } else {
        console.log('❌ Local image extraction failed, using text-only generation')
      }

      // Step 3: Fallback to text-only generation
      console.log('🔄 Attempting text-only alt text generation...')
      try {
        const fallbackResponse = await this.requestAltTextTextOnly(imageSrc, context)
        if (fallbackResponse) {
          console.log('✅ Text-only alt text generation successful')
          return fallbackResponse
        }
      } catch (fallbackError) {
        console.error('❌ Text-only generation also failed:', fallbackError)
      }

      console.warn('🖼️  All alt text generation methods failed')
      return null
    } catch (error) {
      console.error('🖼️  Error in alt text generation:', error)
      return null
    }
  }

  /**
   * Request alt text with image from background script (background will fetch image)
   */
  private async requestAltTextWithImage(imageSrc: string, context: string): Promise<string | null> {
    return new Promise((resolve, reject) => {
      const requestId = `alt_text_img_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`

      // Set up timeout
      const timeout = setTimeout(() => {
        reject(new Error('Alt text with image request timeout'))
      }, 30000) // 30 second timeout

      // Listen for response
      const messageListener = (message: any) => {
        if (message.type === 'ALT_TEXT_RESPONSE' && message.requestId === requestId) {
          clearTimeout(timeout)
          chrome.runtime.onMessage.removeListener(messageListener)

          if (message.success && message.text) {
            resolve(message.text)
          } else {
            reject(new Error(message.error || 'Alt text with image request failed'))
          }
        }
      }

      chrome.runtime.onMessage.addListener(messageListener)

      // Send request to background script (it will fetch the image)
      chrome.runtime.sendMessage({
        type: 'GENERATE_ALT_TEXT_WITH_IMAGE',
        requestId,
        imageSrc,
        context,
        timestamp: Date.now()
      }).catch(reject)
    })
  }

  /**
   * Request text-only alt text from background script
   */
  private async requestAltTextTextOnly(imageSrc: string, context: string): Promise<string | null> {
    return new Promise((resolve, reject) => {
      const requestId = `alt_text_txt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`

      // Set up timeout
      const timeout = setTimeout(() => {
        reject(new Error('Text-only alt text request timeout'))
      }, 15000) // 15 second timeout

      // Listen for response
      const messageListener = (message: any) => {
        if (message.type === 'ALT_TEXT_RESPONSE' && message.requestId === requestId) {
          clearTimeout(timeout)
          chrome.runtime.onMessage.removeListener(messageListener)

          if (message.success && message.text) {
            resolve(message.text)
          } else {
            reject(new Error(message.error || 'Text-only alt text request failed'))
          }
        }
      }

      chrome.runtime.onMessage.addListener(messageListener)

      // Send text-only request to background script
      chrome.runtime.sendMessage({
        type: 'GENERATE_ALT_TEXT_TEXT_ONLY',
        requestId,
        imageSrc,
        context,
        timestamp: Date.now()
      }).catch(reject)
    })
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
      console.log('🔍 [DEBUG] Direct fetch blob validation:', {
        type: typeof blob,
        constructor: blob && 'constructor' in blob ? (blob as any).constructor?.name : 'unknown',
        isBlob: blob instanceof Blob,
        hasArrayBuffer: typeof blob?.arrayBuffer === 'function',
        size: blob?.size,
        blobType: blob?.type
      })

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