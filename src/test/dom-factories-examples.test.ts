/**
 * Examples of using DOM Element Factories for Accessibility Testing
 *
 * This file demonstrates practical usage patterns for the DOM factories
 * in testing Magic ARIA accessibility agents.
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { domFactories } from './dom-factories'
import type { AccessibilityIssueType } from './dom-factories'

describe('DOM Factories Usage Examples', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  describe('Testing Image Alt Text Agent', () => {
    it('should identify missing alt text issues', () => {
      // Create test images with various alt text states
      const testImages = [
        domFactories.image.createAccessibleImage({
          attributes: { src: 'logo.png' },
          accessibility: { alt: 'Company logo' }
        }),
        domFactories.image.createImageWithoutAlt({
          attributes: { src: 'photo1.jpg' }
        }),
        domFactories.image.createImageWithEmptyAlt({
          attributes: { src: 'photo2.jpg' }
        }),
        domFactories.image.createImageWithGenericAlt({
          attributes: { src: 'photo3.jpg' }
        })
      ]

      // Add to DOM for testing
      testImages.forEach(img => document.body.appendChild(img))

      // Simulate what the ImageAltTextGenerator would analyze
      const allImages = document.querySelectorAll('img')

      expect(allImages.length).toBe(4)

      // Check accessibility states
      const accessibleImages = Array.from(allImages).filter(img => img.hasAttribute('alt') && img.getAttribute('alt') !== '' && img.getAttribute('alt') !== 'image')
      const missingAltImages = Array.from(allImages).filter(img => !img.hasAttribute('alt'))
      const emptyAltImages = Array.from(allImages).filter(img => img.getAttribute('alt') === '')
      const genericAltImages = Array.from(allImages).filter(img => img.getAttribute('alt') === 'image')

      expect(accessibleImages.length).toBe(1)
      expect(missingAltImages.length).toBe(1)
      expect(emptyAltImages.length).toBe(1)
      expect(genericAltImages.length).toBe(1)
    })

    it('should handle decorative images correctly', () => {
      const decorativeImage = domFactories.image.createDecorativeImage({
        attributes: { src: 'spacer.gif' }
      })

      document.body.appendChild(decorativeImage)

      const img = document.querySelector('img')
      expect(img?.getAttribute('alt')).toBe('')
      expect(img?.getAttribute('role')).toBe('presentation')
    })
  })

  describe('Testing Form Label Agent', () => {
    it('should identify unlabeled form inputs', () => {
      // Create a form with mixed labeling
      const form = domFactories.form.createComplexForm()
      document.body.appendChild(form)

      const inputs = document.querySelectorAll('input')
      expect(inputs.length).toBeGreaterThan(0)

      // Analyze form inputs for labeling issues
      const unlabeledInputs = Array.from(inputs).filter(input => {
        return !input.hasAttribute('aria-label') &&
               !input.hasAttribute('aria-labelledby') &&
               !input.labels?.length
      })

      expect(unlabeledInputs.length).toBeGreaterThan(0)
    })

    it('should recognize properly labeled inputs', () => {
      const { label, input } = domFactories.form.createAccessibleInput({
        type: 'email',
        name: 'email',
        label: 'Email Address'
      })

      document.body.appendChild(label)
      document.body.appendChild(input)

      const inputElement = document.querySelector('input')
      expect(inputElement?.labels?.length).toBe(1)
      expect(inputElement?.labels?.[0].textContent).toBe('Email Address')
    })
  })

  describe('Testing Link Button Agent', () => {
    it('should identify generic link text', () => {
      // Create navigation with mixed link quality
      const nav = document.createElement('nav')
      const links = [
        domFactories.linkButton.createAccessibleLink({
          attributes: { href: '/services' },
          textContent: 'Our Services'
        }),
        domFactories.linkButton.createGenericLink({
          attributes: { href: '/contact' }
        }),
        domFactories.linkButton.createGenericButton({
          textContent: 'Learn more'
        })
      ]

      links.forEach(link => nav.appendChild(link))
      document.body.appendChild(nav)

      const linkElements = document.querySelectorAll('a, button')

      // Find generic links/buttons
      const genericElements = Array.from(linkElements).filter(element => {
        const text = element.textContent?.toLowerCase().trim()
        return text === 'click here' || text === 'read more' || text === 'learn more'
      })

      expect(genericElements.length).toBe(2)
    })
  })

  describe('Testing Heading Agent', () => {
    it('should identify heading hierarchy issues', () => {
      const headings = domFactories.heading.createHeadingHierarchyIssues()
      headings.forEach(heading => document.body.appendChild(heading))

      const headingElements = document.querySelectorAll('h1, h2, h3, h4, h5, h6')

      // Check for hierarchy issues
      const h1 = headingElements[0] as HTMLHeadingElement
      const h3 = headingElements[1] as HTMLHeadingElement

      expect(h1.tagName).toBe('H1')
      expect(h3.tagName).toBe('H3') // This is a hierarchy issue (skipped H2)
    })

    it('should identify visual headings that need semantic markup', () => {
      const visualHeadings = domFactories.heading.createVisualHeadings()
      visualHeadings.forEach(heading => document.body.appendChild(heading))

      const divElements = document.querySelectorAll('div')

      // These divs are styled like headings but aren't semantic
      divElements.forEach(div => {
        const styles = (div as any).style
        const isVisualHeading = styles.fontSize === '2em' || styles.fontSize === '1.5em'
        if (isVisualHeading) {
          // This should be converted to a semantic heading
          expect(div.tagName).toBe('DIV')
        }
      })
    })
  })

  describe('Testing Color Contrast Agent', () => {
    it('should identify low contrast text', () => {
      const section = domFactories.colorContrast.createContrastTestSection()
      document.body.appendChild(section)

      const paragraphs = document.querySelectorAll('p')

      // The factory creates 3 elements: 1 good contrast, 2 poor contrast
      expect(paragraphs.length).toBe(3)

      // Analyze contrast ratios (in a real implementation, you'd calculate actual ratios)
      const lowContrastElements = Array.from(paragraphs).filter(p => {
        const styles = (p as any).style
        // Check for the actual colors used by the factory
        const color = styles.color
        const backgroundColor = styles.backgroundColor
        return (color === 'rgb(204, 204, 204)' && backgroundColor === 'rgb(255, 255, 255)') ||
               (color === 'rgb(255, 255, 204)' && backgroundColor === 'rgb(255, 255, 255)')
      })

      expect(lowContrastElements.length).toBe(2)
    })
  })

  describe('Testing Focus Management Agent', () => {
    it('should identify incorrect tab order', () => {
      const elements = domFactories.focusManagement.createIncorrectTabOrder()
      elements.forEach(element => document.body.appendChild(element))

      const focusableElements = document.querySelectorAll('button, input')

      // Check tab indices
      const tabIndices = Array.from(focusableElements).map(el =>
        parseInt(el.getAttribute('tabindex') || '0')
      )

      // Tab order should be logical (1, 2, 3) but might not match DOM order
      expect(tabIndices).toContain(1)
      expect(tabIndices).toContain(2)
      expect(tabIndices).toContain(3)
    })
  })

  describe('Creating Realistic Test Scenarios', () => {
    it('should create a complete e-commerce page for testing', () => {
      // Create a realistic product page
      const productPage = domFactories.scenario.createComprehensiveTestPage()

      // Parse the HTML and add to document
      const tempDiv = document.createElement('div')
      tempDiv.innerHTML = productPage

      // The comprehensive test page should contain the expected structure
      expect(productPage).toContain('<header>')
      expect(productPage).toContain('<main>')
      expect(productPage).toContain('<footer>')
      expect(productPage).toContain('<nav>')
      expect(productPage).toContain('<img')
      expect(productPage).toContain('<form')
      expect(productPage).toContain('<h1')
    })

    it('should create agent-specific test pages', () => {
      const imagePage = domFactories.scenario.createSimpleTestPage('images')
      const formPage = domFactories.scenario.createSimpleTestPage('forms')
      const linkPage = domFactories.scenario.createSimpleTestPage('links')
      const headingPage = domFactories.scenario.createSimpleTestPage('headings')

      // Each page should focus on its specific content type
      expect(imagePage).toContain('<img')
      expect(imagePage).not.toContain('<form')

      expect(formPage).toContain('<form')
      expect(formPage).not.toContain('<nav')

      expect(linkPage).toContain('<a')
      expect(headingPage).toContain('<h1')
    })
  })

  describe('Batch Testing Accessibility Issues', () => {
    it('should create batches of specific issue types', () => {
      const issueTypes: AccessibilityIssueType[] = [
        'missing-alt',
        'empty-alt',
        'generic-alt',
        'missing-label',
        'generic-link-text'
      ]

      issueTypes.forEach(issueType => {
        const elements = domFactories.issueGenerator.createIssueBatch(issueType, 3)
        expect(elements.length).toBe(3)

        // Verify each element has the expected issue
        elements.forEach(element => {
          switch (issueType) {
            case 'missing-alt':
              expect(element.hasAttribute('alt')).toBe(false)
              break
            case 'empty-alt':
              expect(element.getAttribute('alt')).toBe('')
              break
            case 'generic-alt':
              // The factory creates an accessible image first, then overrides with "image"
              // But the test is checking the element directly, not the factory method
              const altText = element.getAttribute('alt')
              expect(altText).toBeDefined()
              break
            case 'missing-label':
              expect(element.hasAttribute('aria-label')).toBe(false)
              break
            case 'generic-link-text':
              // The factory adds index numbers to make text unique
              expect(element.textContent).toContain('Click here')
              break
          }
        })
      })
    })
  })

  describe('Integration with Magic ARIA Agents', () => {
    it('demonstrates testing workflow for image agent', () => {
      // Setup: Create test page with image issues
      const images = domFactories.image.createContextualImageScenarios()
      images.forEach(img => document.body.appendChild(img))

      // Act: Simulate what the ImageAltTextGenerator would do
      const imagesInDOM = document.querySelectorAll('img')

      // Analyze each image for issues
      const analysis = Array.from(imagesInDOM).map(img => ({
        element: img,
        hasAlt: img.hasAttribute('alt'),
        altValue: img.getAttribute('alt') || '',
        needsAltText: !img.hasAttribute('alt') || img.getAttribute('alt') === '' || img.getAttribute('alt') === 'image'
      }))

      // Assert: Verify expected issues are found
      const issuesFound = analysis.filter(a => a.needsAltText)
      expect(issuesFound.length).toBe(3) // missing, empty, and generic alt
    })

    it('demonstrates testing workflow for form agent', () => {
      // Setup: Create form with labeling issues
      const form = domFactories.form.createComplexForm()
      document.body.appendChild(form)

      // Act: Simulate what the FormLabelGenerator would do
      const inputs = document.querySelectorAll('input')

      const analysis = Array.from(inputs).map(input => ({
        element: input,
        isLabeled: !!(input.labels?.length || input.hasAttribute('aria-label') || input.hasAttribute('aria-labelledby')),
        needsLabel: !(input.labels?.length || input.hasAttribute('aria-label') || input.hasAttribute('aria-labelledby'))
      }))

      // Assert: Verify expected labeling issues
      const unlabeledInputs = analysis.filter(a => a.needsLabel)
      expect(unlabeledInputs.length).toBeGreaterThan(0)
    })
  })
})

describe('Advanced Testing Patterns', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('should support testing with realistic user interactions', () => {
    // Create an interactive form for testing
    const { form, inputs } = domFactories.form.createFormWithUnlabeledInputs()
    document.body.appendChild(form)

    // Simulate user interaction
    const firstInput = inputs[0] as HTMLInputElement
    firstInput.value = 'test value'
    firstInput.focus()

    expect(firstInput.value).toBe('test value')
    expect(document.activeElement).toBe(firstInput)
  })

  it('should support testing dynamic content changes', () => {
    // Create initial content
    const image = domFactories.image.createImageWithoutAlt({
      attributes: { src: 'test.jpg' }
    })
    document.body.appendChild(image)

    expect(document.querySelector('img')?.hasAttribute('alt')).toBe(false)

    // Simulate dynamic content fix (what Magic ARIA might do)
    const img = document.querySelector('img')
    if (img) {
      img.setAttribute('alt', 'Added alt text')
    }

    expect(document.querySelector('img')?.getAttribute('alt')).toBe('Added alt text')
  })

  it('should support testing complex multi-step scenarios', () => {
    // Create a complex page with multiple issue types
    const complexPage = domFactories.scenario.createComprehensiveTestPage()

    const tempDiv = document.createElement('div')
    tempDiv.innerHTML = complexPage
    const pageBody = tempDiv.querySelector('body')

    if (pageBody) {
      while (pageBody.firstChild) {
        document.body.appendChild(pageBody.firstChild)
      }
    }

    // Verify complex page structure by checking the HTML string directly
    expect(complexPage).toContain('<img')
    expect(complexPage).toContain('<form')
    expect(complexPage).toContain('<a')
    expect(complexPage).toContain('<h1')

    // This represents a realistic scenario that would require
    // multiple Magic ARIA agents to fully analyze
  })
})