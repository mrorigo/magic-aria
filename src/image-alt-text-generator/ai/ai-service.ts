import type { ImageAnalysisRequest } from '../types'

/**
 * AI service integration for prompt generation and AI communication
 */
export class AIService {
  /**
    * Generate alt text using AI with actual image data (enhanced mode)
    */
   async generateAltTextMultimodal(request: ImageAnalysisRequest, imageBlob: Blob): Promise<string> {
     try {
       console.log('🤖 Enhanced AI Alt Text Generation (with image data):')
       console.log(`   🖼️  Image size: ${imageBlob.size} bytes`)
       console.log(`   📋 Image type: ${imageBlob.type}`)

       // Enhanced prompt that includes image source for background script fetching
       const promptText = `You are an expert at writing concise, meaningful alt text for images.
Describe this image in a way that's helpful for screen reader users.
Focus on the main subject and any text content.
Keep descriptions under 125 characters.

 Image context from page: ${request.surroundingContext || 'No context available'}
 Image source: ${request.imageSrc}

 Generate appropriate alt text:`

       // Send request to background script (it will fetch image if needed)
       console.log('🖼️  Sending alt text with image request to background script')
       const generatedText = await this.sendAltTextWithImageRequest(promptText, request.imageSrc, request.surroundingContext)

       console.log(`   ✅ Enhanced response: "${generatedText.substring(0, 100)}${generatedText.length > 100 ? '...' : ''}"`)
       return generatedText

     } catch (error) {
       console.error('❌ Enhanced generation failed, falling back to text-only:', error)

       // Fallback to text-only generation if enhanced mode fails
       return await this.generateAltTextTextOnly(request)
     }
   }

  /**
   * Generate alt text using text-based AI generation
   */
  async generateAltTextTextOnly(request: ImageAnalysisRequest): Promise<string> {
    // Use the existing text-based approach as fallback
    const imageDescription = this.createImageDescription(request)

    const promptText = `You are an expert at writing concise, meaningful alt text for images.
Describe this image in a way that's helpful for screen reader users.
Focus on the main subject and any text content.
Keep descriptions under 125 characters.
Response should be only the alt text, no quotes or explanations.

Image: ${imageDescription}

Generate appropriate alt text:`

    // Log prompt details
    const promptSize = this.getTextSize(promptText)
    console.log('🤖 AI Alt Text Generation (via background script):')
    console.log(`   📝 Prompt: "${promptText.substring(0, 100)}${promptText.length > 100 ? '...' : ''}"`)
    console.log(`   📏 Prompt size: ${promptSize.characters} chars, ~${promptSize.tokens} tokens`)
    console.log(`   🖼️  Image context: ${imageDescription.substring(0, 80)}${imageDescription.length > 80 ? '...' : ''}`)

    console.log('📝 Sending text-only alt text request to background script')
    const response = await this.sendAltTextTextOnlyRequest(promptText, request.imageSrc, request.surroundingContext)

    console.log(`   ✅ Text-only response: "${response.substring(0, 100)}${response.length > 100 ? '...' : ''}"`)

    // Log response details
    const responseSize = this.getTextSize(response)
    console.log(`   📏 Response size: ${responseSize.characters} chars, ~${responseSize.tokens} tokens`)

    return response
  }

  /**
   * Generate alt text using AI service with multimodal support
   */
  async generateAltTextWithAI(request: ImageAnalysisRequest, imageBlob?: Blob | null): Promise<string> {
    const startTime = performance.now()

    try {
      let generatedText: string

      if (imageBlob) {
        // Use multimodal generation with actual image data
        console.log('🖼️  Using multimodal AI generation with image blob')
        generatedText = await this.generateAltTextMultimodal(request, imageBlob)
      } else {
        // Fall back to text-based generation using context
        console.log('📝 Using text-based AI generation (no image available)')
        generatedText = await this.generateAltTextTextOnly(request)
      }

      // Extract the alt text from the response (take first line, limit length)
      let altText = generatedText.trim().split('\n')[0]

      // Ensure alt text is under 125 characters as per requirements
      if (altText.length > 125) {
        const originalLength = altText.length
        altText = altText.substring(0, 122) + '...'
        console.log(`   ✂️  Truncated alt text from ${originalLength} to ${altText.length} characters`)
      }

      const processingTime = performance.now() - startTime
      console.log(`   ⏱️  Generation completed in ${processingTime.toFixed(2)}ms`)

      return altText

    } catch (error) {
      const processingTime = performance.now() - startTime

      // Comprehensive error logging and handling
      console.error('❌ AI Alt Text Generation Failed:')
      console.error(`   🖼️  Image: ${request.imageSrc}`)
      console.error(`   ⏱️  Failed after ${processingTime.toFixed(2)}ms`)
      console.error(`   💥 Error:`, error)

      // Handle specific error types
      if (error instanceof Error) {
        if (error.name === 'QuotaExceededError' || error.message.includes('quota')) {
          console.error('   🚫 Quota exceeded - rate limit or usage limit reached')
        } else if (error.message.includes('network') || error.message.includes('fetch')) {
          console.error('   🌐 Network error - check internet connection')
        } else if (error.message.includes('timeout')) {
          console.error('   ⏰ Request timeout - model may be overloaded')
        } else if (error.message.includes('model') || error.message.includes('unavailable')) {
          console.error('   🤖 Model unavailable - check if Prompt API is supported')
        }
      }

      throw error
    }
  }

 /**
  * Send alt text with image request to background script
  */
 private async sendAltTextWithImageRequest(_promptText: string, imageSrc: string, context: string): Promise<string> {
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

     // Send request to background script (it will fetch the image and generate prompt)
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
  * Send text-only alt text request to background script
  */
 private async sendAltTextTextOnlyRequest(_promptText: string, imageSrc: string, context: string): Promise<string> {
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
   * Calculate text size in characters and estimated tokens
   */
  private getTextSize(text: string): { characters: number; tokens: number } {
    const characters = text.length
    // Rough token estimation (1 token ≈ 4 characters for most languages)
    const tokens = Math.ceil(characters / 4)
    return { characters, tokens }
  }

  /**
   * Create a description of the image based on available information
   */
  private createImageDescription(request: ImageAnalysisRequest): string {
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
}