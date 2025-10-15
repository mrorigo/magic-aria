import type { ImageAnalysisRequest, EnhancedAltTextGenerationOptions } from '../types'

/**
 * Context extraction utilities for better AI prompts
 */
export class ContextExtractor {
  private options: EnhancedAltTextGenerationOptions

  constructor(options: EnhancedAltTextGenerationOptions) {
    this.options = options
  }

  /**
   * Extract surrounding text context for better AI prompts
   */
  async extractSurroundingContext(imageElement: HTMLImageElement): Promise<string> {
    const radius = this.options.contextRadius ?? 100

    // Get the image's position in the document
    const treeWalker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      null
    )

    let context = ''
    const texts: string[] = []

    // Collect nearby text nodes
    while (treeWalker.nextNode()) {
      const textNode = treeWalker.currentNode
      const range = document.createRange()

      try {
        range.selectNodeContents(textNode)
        const textRect = range.getBoundingClientRect()
        const imageRect = imageElement.getBoundingClientRect()

        // Check if text is near the image (within 200px vertically)
        const verticalDistance = Math.abs(textRect.top - imageRect.top)
        if (verticalDistance < 200) {
          const text = textNode.textContent?.trim()
          if (text && text.length > 3) { // Filter very short text
            texts.push(text)
          }
        }
      } catch (error) {
        // Skip problematic text nodes
        continue
      }
    }

    // Combine nearby texts into context
    context = texts.slice(0, 5).join(' ') // Limit to first 5 relevant texts

    // Also check for nearby headings and landmarks
    const nearbyElements = this.getNearbySemanticElements(imageElement)
    if (nearbyElements.length > 0) {
      context += ' Near: ' + nearbyElements.join(', ')
    }

    return context.substring(0, radius * 2) // Limit total context length
  }

  /**
   * Get nearby semantic elements like headings, landmarks, etc.
   */
  private getNearbySemanticElements(imageElement: HTMLImageElement): string[] {
    const nearby: string[] = []

    // Check for nearby headings
    const headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6')
    for (const heading of headings) {
      const headingRect = heading.getBoundingClientRect()
      const imageRect = imageElement.getBoundingClientRect()

      if (Math.abs(headingRect.top - imageRect.top) < 300) {
        const headingText = heading.textContent?.trim()
        if (headingText && headingText.length > 0) {
          nearby.push(`${heading.tagName.toLowerCase()}: ${headingText}`)
        }
      }
    }

    // Check for landmarks
    const landmarks = document.querySelectorAll('[role="banner"], [role="navigation"], [role="main"], [role="contentinfo"]')
    for (const landmark of landmarks) {
      const landmarkRect = landmark.getBoundingClientRect()
      const imageRect = imageElement.getBoundingClientRect()

      if (Math.abs(landmarkRect.top - imageRect.top) < 400) {
        const role = landmark.getAttribute('role') ?? landmark.tagName.toLowerCase()
        nearby.push(`landmark: ${role}`)
      }
    }

    return nearby.slice(0, 3) // Limit to 3 nearby elements
  }

  /**
   * Create analysis requests with surrounding context for each image
   */
  async createAnalysisRequests(images: HTMLImageElement[]): Promise<ImageAnalysisRequest[]> {
    const requests: ImageAnalysisRequest[] = []

    for (const img of images) {
      const context = await this.extractSurroundingContext(img)
      const imageSrc = img.src ?? img.getAttribute('data-src') ?? ''

      requests.push({
        imageElement: img,
        surroundingContext: context,
        imageSrc,
        currentAlt: img.getAttribute('alt') ?? undefined
      })
    }

    return requests
  }

  /**
   * Find images without alt text on the current page
   */
  findImagesWithoutAlt(): HTMLImageElement[] {
    const images = Array.from(document.querySelectorAll('img'))
    return images.filter(img => {
      return !img.hasAttribute('alt') || img.getAttribute('alt') === ''
    })
  }
}