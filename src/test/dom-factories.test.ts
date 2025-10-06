/**
 * Tests for DOM Element Factories and Test Data Generators
 *
 * These tests demonstrate how to use the DOM factories for accessibility testing
 * and verify that they generate the expected elements with proper accessibility states.
 */

import { describe, it, expect, beforeEach } from 'vitest'
import {
  domFactories,
  ImageFactory,
  FormFactory,
  LinkButtonFactory,
  HeadingFactory,
  TestScenarioGenerator,
  AccessibilityIssueGenerator,
  ColorContrastFactory,
  SkipLinkFactory,
  FocusManagementFactory
} from './dom-factories'
import type { AccessibilityIssueType } from './dom-factories'

describe('DOM Element Factories', () => {
  beforeEach(() => {
    // Clear the document before each test
    document.body.innerHTML = ''
  })

  describe('ImageFactory', () => {
    it('creates accessible images with proper alt text', () => {
      const image = domFactories.image.createAccessibleImage({
        attributes: { src: 'test.jpg' },
        accessibility: { alt: 'Test image description' }
      })

      expect(image.tagName).toBe('IMG')
      expect(image.getAttribute('src')).toBe('test.jpg')
      expect(image.getAttribute('alt')).toBe('Test image description')
    })

    it('creates images without alt text', () => {
      const image = domFactories.image.createImageWithoutAlt({
        attributes: { src: 'test.jpg' }
      })

      expect(image.tagName).toBe('IMG')
      expect(image.hasAttribute('alt')).toBe(false)
    })

    it('creates images with empty alt text', () => {
      const image = domFactories.image.createImageWithEmptyAlt({
        attributes: { src: 'test.jpg' }
      })

      expect(image.getAttribute('alt')).toBe('')
    })

    it('creates images with generic alt text', () => {
      const image = domFactories.image.createImageWithGenericAlt({
        attributes: { src: 'test.jpg' }
      })

      expect(image.getAttribute('alt')).toBe('image')
    })

    it('creates decorative images with proper role', () => {
      const image = domFactories.image.createDecorativeImage({
        attributes: { src: 'spacer.gif' }
      })

      expect(image.getAttribute('alt')).toBe('')
      expect(image.getAttribute('role')).toBe('presentation')
    })

    it('creates contextual image scenarios', () => {
      const images = domFactories.image.createContextualImageScenarios()

      expect(images).toHaveLength(4)
      expect(images[0].getAttribute('alt')).toBeTruthy() // Accessible image
      expect(images[1].hasAttribute('alt')).toBe(false) // Missing alt
      expect(images[2].getAttribute('alt')).toBe('') // Empty alt
      expect(images[3].getAttribute('alt')).toBe('image') // Generic alt
    })
  })

  describe('FormFactory', () => {
    it('creates accessible form inputs with labels', () => {
      const { label, input } = domFactories.form.createAccessibleInput({
        type: 'email',
        name: 'email',
        label: 'Email Address',
        required: true
      })

      expect(label.tagName).toBe('LABEL')
      expect(input.tagName).toBe('INPUT')
      expect(label.textContent).toBe('Email Address')
      expect(input.getAttribute('type')).toBe('email')
      expect(input.getAttribute('name')).toBe('email')
      expect(input.getAttribute('required')).toBe('true')
      expect(label.getAttribute('for')).toBe(input.id)
    })

    it('creates unlabeled inputs', () => {
      const input = domFactories.form.createUnlabeledInput({
        attributes: { type: 'text', name: 'test' }
      })

      expect(input.tagName).toBe('INPUT')
      expect(input.hasAttribute('aria-label')).toBe(false)
    })

    it('creates forms with multiple unlabeled inputs', () => {
      const { form, inputs } = domFactories.form.createFormWithUnlabeledInputs()

      expect(form.tagName).toBe('FORM')
      expect(inputs).toHaveLength(3)
      expect(inputs[0].getAttribute('type')).toBe('text')
      expect(inputs[1].getAttribute('type')).toBe('email')
      expect(inputs[2].getAttribute('type')).toBe('tel')
    })

    it('creates complex forms with mixed accessibility', () => {
      const form = domFactories.form.createComplexForm()

      expect(form.tagName).toBe('FORM')

      const inputs = form.querySelectorAll('input')
      expect(inputs.length).toBeGreaterThan(0)

      // Should contain both accessible and inaccessible inputs
      const hasUnlabeledInputs = Array.from(inputs).some(input =>
        !input.hasAttribute('aria-label') &&
        !input.labels?.length
      )
      expect(hasUnlabeledInputs).toBe(true)
    })
  })

  describe('LinkButtonFactory', () => {
    it('creates accessible links with descriptive text', () => {
      const link = domFactories.linkButton.createAccessibleLink({
        attributes: { href: '/services' },
        textContent: 'Our Services'
      })

      expect(link.tagName).toBe('A')
      expect(link.getAttribute('href')).toBe('/services')
      expect(link.textContent).toBe('Our Services')
    })

    it('creates generic links', () => {
      const link = domFactories.linkButton.createGenericLink({
        attributes: { href: '/test' }
      })

      expect(link.textContent).toBe('Click here')
    })

    it('creates accessible buttons', () => {
      const button = domFactories.linkButton.createAccessibleButton({
        textContent: 'Submit Form'
      })

      expect(button.tagName).toBe('BUTTON')
      expect(button.textContent).toBe('Submit Form')
    })

    it('creates navigation links with mixed accessibility', () => {
      const links = domFactories.linkButton.createNavigationLinks()

      expect(links.length).toBeGreaterThan(0)

      // Should contain both accessible and generic links
      const hasGenericLinks = links.some(link =>
        link.textContent?.toLowerCase().includes('click here')
      )
      expect(hasGenericLinks).toBe(true)
    })
  })

  describe('HeadingFactory', () => {
    it('creates proper heading hierarchy', () => {
      const headings = domFactories.heading.createProperHeadingHierarchy()

      expect(headings).toHaveLength(6)
      expect(headings[0].tagName).toBe('H1')
      expect(headings[1].tagName).toBe('H2')
      expect(headings[2].tagName).toBe('H3')
      expect(headings[3].tagName).toBe('H3')
      expect(headings[4].tagName).toBe('H2')
      expect(headings[5].tagName).toBe('H3')
    })

    it('creates heading hierarchy issues', () => {
      const headings = domFactories.heading.createHeadingHierarchyIssues()

      expect(headings).toHaveLength(5)
      expect(headings[0].tagName).toBe('H1')
      expect(headings[1].tagName).toBe('H3') // Skipped H2
      expect(headings[2].tagName).toBe('H4') // Skipped H3
    })

    it('creates visual headings', () => {
      const visualHeadings = domFactories.heading.createVisualHeadings()

      expect(visualHeadings).toHaveLength(2)
      expect(visualHeadings[0].tagName).toBe('DIV')
      expect(visualHeadings[1].tagName).toBe('DIV')

      // Check styling is applied
      const styles = (visualHeadings[0] as any).style
      expect(styles.fontSize).toBe('2em')
    })

    it('creates documents with missing headings', () => {
      const sections = domFactories.heading.createDocumentWithMissingHeadings()

      expect(sections.length).toBeGreaterThan(0)

      // Should contain sections without proper headings
      const hasSectionsWithoutH2 = sections.some(section => {
        const h2Elements = section.querySelectorAll('h2')
        return h2Elements.length === 0 && section.querySelector('p')
      })
      expect(hasSectionsWithoutH2).toBe(true)
    })
  })

  describe('TestScenarioGenerator', () => {
    it('creates comprehensive test pages', () => {
      const html = domFactories.scenario.createComprehensiveTestPage()

      expect(html).toContain('<!DOCTYPE html>')
      expect(html).toContain('<title>')
      expect(html).toContain('Test Page')
      expect(html).toContain('<main>')
      expect(html).toContain('<img') // Should contain images
      expect(html).toContain('<form') // Should contain forms
      expect(html).toContain('<nav') // Should contain navigation
    })

    it('creates image-focused test pages', () => {
      const html = domFactories.scenario.createSimpleTestPage('images')

      expect(html).toContain('Image Accessibility Test')
      expect(html).toContain('<img')
      // Should not contain forms or complex navigation
      expect(html).not.toContain('<form')
    })

    it('creates form-focused test pages', () => {
      const html = domFactories.scenario.createSimpleTestPage('forms')

      expect(html).toContain('Form Accessibility Test')
      expect(html).toContain('<form')
      expect(html).toContain('<input')
    })

    it('creates link-focused test pages', () => {
      const html = domFactories.scenario.createSimpleTestPage('links')

      expect(html).toContain('Link Accessibility Test')
      expect(html).toContain('<nav')
      expect(html).toContain('<a')
    })

    it('creates heading-focused test pages', () => {
      const html = domFactories.scenario.createSimpleTestPage('headings')

      expect(html).toContain('Heading Accessibility Test')
      expect(html).toContain('<h1')
      expect(html).toContain('<h2')
    })
  })

  describe('AccessibilityIssueGenerator', () => {
    it('creates batches of specific issue types', () => {
      const images = AccessibilityIssueGenerator.createIssueBatch('missing-alt', 3)

      expect(images).toHaveLength(3)
      images.forEach(img => {
        expect(img.tagName).toBe('IMG')
        expect(img.hasAttribute('alt')).toBe(false)
      })
    })

    it('creates different issue types correctly', () => {
      const missingAltImages = AccessibilityIssueGenerator.createIssueBatch('missing-alt', 2)
      const emptyAltImages = AccessibilityIssueGenerator.createIssueBatch('empty-alt', 2)
      const genericLinks = AccessibilityIssueGenerator.createIssueBatch('generic-link-text', 2)

      expect(missingAltImages.every(img => !img.hasAttribute('alt'))).toBe(true)
      expect(emptyAltImages.every(img => img.getAttribute('alt') === '')).toBe(true)
      expect(genericLinks.every(link => link.textContent?.includes('Click here'))).toBe(true)
    })
  })
  
  describe('ColorContrastFactory', () => {
    beforeEach(() => {
      document.body.innerHTML = ''
    })
  
    it('creates low contrast text', () => {
      const text = domFactories.colorContrast.createLowContrastText({
        textContent: 'Test low contrast text'
      })
  
      expect(text.tagName).toBe('P')
      expect(text.textContent).toBe('Test low contrast text')
  
      const styles = (text as any).style
      expect(styles.color).toBe('rgb(204, 204, 204)')
      expect(styles.backgroundColor).toBe('rgb(255, 255, 255)')
    })
  
    it('creates high contrast text', () => {
      const text = domFactories.colorContrast.createHighContrastText({
        textContent: 'Test high contrast text'
      })
  
      expect(text.tagName).toBe('P')
      expect(text.textContent).toBe('Test high contrast text')
  
      const styles = (text as any).style
      expect(styles.color).toBe('rgb(0, 0, 0)')
      expect(styles.backgroundColor).toBe('rgb(255, 255, 255)')
    })
  
    it('creates sections with mixed contrast issues', () => {
      const section = domFactories.colorContrast.createContrastTestSection()
  
      expect(section.tagName).toBe('SECTION')
  
      const paragraphs = section.querySelectorAll('p')
      expect(paragraphs.length).toBe(3)
  
      // Should contain various contrast levels
      const styles = Array.from(paragraphs).map(p => (p as any).style)
      expect(styles.some(s => s.color === 'rgb(0, 0, 0)')).toBe(true) // Good contrast (black)
      expect(styles.some(s => s.color === 'rgb(204, 204, 204)')).toBe(true) // Poor contrast (light gray)
      expect(styles.some(s => s.color === 'rgb(255, 255, 204)')).toBe(true) // Very poor contrast (light yellow)
    })
  })
  
  describe('SkipLinkFactory', () => {
    beforeEach(() => {
      document.body.innerHTML = ''
    })
  
    it('creates accessible skip links', () => {
      const skipLink = domFactories.skipLink.createAccessibleSkipLink({
        attributes: { href: '#main', class: 'skip-link' }
      })
  
      expect(skipLink.tagName).toBe('A')
      expect(skipLink.getAttribute('href')).toBe('#main')
      expect(skipLink.textContent).toBe('Skip to main content')
      expect(skipLink.getAttribute('class')).toBe('skip-link')
  
      const styles = (skipLink as any).style
      expect(styles.position).toBe('absolute')
    })
  
    it('creates pages without skip links', () => {
      const html = domFactories.skipLink.createPageWithoutSkipLinks()
  
      expect(html).toContain('<!DOCTYPE html>')
      expect(html).toContain('<nav')
      expect(html).toContain('<main')
      expect(html).toContain('Main navigation')
      // Should not contain skip links
      expect(html).not.toContain('skip-link')
      expect(html).not.toContain('Skip to')
    })
  })
  
  describe('FocusManagementFactory', () => {
    beforeEach(() => {
      document.body.innerHTML = ''
    })
  
    it('creates elements with proper tab order', () => {
      const elements = domFactories.focusManagement.createProperTabOrder()
  
      expect(elements).toHaveLength(3)
      expect(elements[0].tagName).toBe('BUTTON')
      expect(elements[1].tagName).toBe('INPUT')
      expect(elements[2].tagName).toBe('BUTTON')
  
      // All should have tabIndex 0 (default for focusable elements)
      elements.forEach(element => {
        expect(element.getAttribute('tabindex')).toBe('0')
      })
    })
  
    it('creates elements with incorrect tab order', () => {
      const elements = domFactories.focusManagement.createIncorrectTabOrder()
  
      expect(elements).toHaveLength(3)
  
      // Should have non-sequential tab indices
      const tabIndices = elements.map(el => parseInt(el.getAttribute('tabindex') || '0'))
      expect(tabIndices).toContain(1)
      expect(tabIndices).toContain(2)
      expect(tabIndices).toContain(3)
    })
  
    it('creates focus trap scenarios', () => {
      const modal = domFactories.focusManagement.createFocusTrap()
  
      expect(modal.tagName).toBe('DIV')
      expect(modal.getAttribute('role')).toBe('dialog')
      expect(modal.getAttribute('aria-modal')).toBe('true')
  
      const buttons = modal.querySelectorAll('button')
      expect(buttons.length).toBe(2)
    })
  })
})

describe('Integration with Magic ARIA Agents', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('creates test data for image alt text agent', () => {
    const images = domFactories.image.createContextualImageScenarios()

    // Add images to document
    images.forEach(img => document.body.appendChild(img))

    // Verify images are in DOM
    const domImages = document.querySelectorAll('img')
    expect(domImages.length).toBe(4)

    // Check accessibility states
    expect(domImages[0].hasAttribute('alt')).toBe(true) // Accessible
    expect(domImages[1].hasAttribute('alt')).toBe(false) // Missing alt
    expect(domImages[2].getAttribute('alt')).toBe('') // Empty alt
    expect(domImages[3].getAttribute('alt')).toBe('image') // Generic alt
  })

  it('creates test data for form label agent', () => {
    const { form, inputs } = domFactories.form.createFormWithUnlabeledInputs()

    document.body.appendChild(form)

    // Verify form is in DOM
    const formElement = document.querySelector('form')
    const inputElements = document.querySelectorAll('input')

    expect(formElement).toBeTruthy()
    expect(inputElements.length).toBe(3)

    // Check that inputs are unlabeled
    inputElements.forEach(input => {
      expect(input.hasAttribute('aria-label')).toBe(false)
      expect(input.labels?.length || 0).toBe(0) // Should have no associated labels
    })
  })

  it('creates test data for link button agent', () => {
    const nav = document.createElement('nav')
    const links = domFactories.linkButton.createNavigationLinks()

    links.forEach(link => nav.appendChild(link))
    document.body.appendChild(nav)

    const linkElements = document.querySelectorAll('a')
    expect(linkElements.length).toBeGreaterThan(0)

    // Should contain both accessible and generic links
    const hasGenericLinks = Array.from(linkElements).some(link =>
      link.textContent?.toLowerCase().includes('click here')
    )
    expect(hasGenericLinks).toBe(true)
  })

  it('creates test data for heading agent', () => {
    const headings = domFactories.heading.createHeadingHierarchyIssues()

    headings.forEach(heading => document.body.appendChild(heading))

    const headingElements = document.querySelectorAll('h1, h2, h3, h4, h5, h6')
    expect(headingElements.length).toBe(5)

    // Should contain hierarchy issues
    const h3AfterH1 = Array.from(headingElements).some((heading, index) => {
      const prevHeading = headingElements[index - 1]
      return heading.tagName === 'H3' && prevHeading?.tagName === 'H1'
    })
    expect(h3AfterH1).toBe(true)
  })
})

describe('Realistic Test Scenarios', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('creates a realistic e-commerce product page', () => {
    // Create product page structure
    const productPage = domFactories.scenario.createComprehensiveTestPage()

    // Parse and add to document
    const tempDiv = document.createElement('div')
    tempDiv.innerHTML = productPage

    // Extract elements from the parsed HTML
    const parser = new DOMParser()
    const doc = parser.parseFromString(productPage, 'text/html')
    const pageBody = doc.body

    if (pageBody) {
      while (pageBody.firstChild) {
        document.body.appendChild(pageBody.firstChild)
      }
    }

    // Verify realistic page structure
    expect(document.querySelector('main')).toBeTruthy()
    expect(document.querySelector('nav')).toBeTruthy()
    expect(document.querySelector('img')).toBeTruthy()
    expect(document.querySelector('form')).toBeTruthy()

    // Check for accessibility issues
    const images = document.querySelectorAll('img')
    const hasMissingAlt = Array.from(images).some(img => !img.hasAttribute('alt'))
    expect(hasMissingAlt).toBe(true)
  })

  it('creates a blog article with heading issues', () => {
    const article = document.createElement('article')
    const headings = domFactories.heading.createDocumentWithMissingHeadings()

    headings.forEach(section => article.appendChild(section))

    // Add some visual headings
    const visualHeadings = domFactories.heading.createVisualHeadings()
    visualHeadings.forEach(heading => article.appendChild(heading))

    document.body.appendChild(article)

    // Verify structure
    const sections = document.querySelectorAll('section')
    expect(sections.length).toBeGreaterThan(0)

    // Check for missing semantic headings
    const sectionsWithoutH2 = Array.from(sections).filter(section => {
      const h2Elements = section.querySelectorAll('h2')
      return h2Elements.length === 0
    })
    expect(sectionsWithoutH2.length).toBeGreaterThan(0)
  })
})