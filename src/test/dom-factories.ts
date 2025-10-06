/**
 * DOM Element Factories and Test Data Generators for Accessibility Testing
 *
 * This module provides comprehensive factories for creating DOM elements with various
 * accessibility states for testing the Magic ARIA extension agents.
 */

import { JSDOM } from 'jsdom'

// ============================================================================
// Types for DOM Factories
// ============================================================================

export interface ElementFactoryOptions {
  /** Base attributes to apply to the element */
  attributes?: Record<string, string>
  /** CSS classes to add */
  classes?: string[]
  /** Inner HTML content */
  content?: string
  /** Text content */
  textContent?: string
  /** Child elements */
  children?: Element[]
  /** Custom styles */
  styles?: Record<string, string>
  /** Element ID */
  id?: string
  /** Accessibility attributes */
  accessibility?: AccessibilityAttributes
}

export interface AccessibilityAttributes {
  /** ARIA label */
  ariaLabel?: string
  /** ARIA labelledby reference */
  ariaLabelledBy?: string
  /** ARIA describedby reference */
  ariaDescribedBy?: string
  /** ARIA role */
  role?: string
  /** Alt text for images */
  alt?: string
  /** Tab index */
  tabIndex?: number
  /** Hidden state */
  hidden?: boolean
  /** Title attribute */
  title?: string
}

export interface AccessibilityIssueConfig {
  /** Type of issue to introduce */
  issueType: AccessibilityIssueType
  /** Severity level */
  severity?: 'low' | 'medium' | 'high'
  /** Whether to include remediation suggestion */
  includeSuggestion?: boolean
  /** Custom issue description */
  description?: string
}

export type AccessibilityIssueType =
  | 'missing-alt'
  | 'empty-alt'
  | 'generic-alt'
  | 'missing-label'
  | 'generic-link-text'
  | 'missing-heading'
  | 'heading-hierarchy'
  | 'color-contrast'
  | 'missing-skip-link'
  | 'focus-management'
  | 'form-validation'

// ============================================================================
// Base DOM Factory Infrastructure
// ============================================================================

/**
 * Base class for all DOM element factories
 */
export abstract class BaseElementFactory {
  protected dom: JSDOM
  protected document: Document

  constructor() {
    this.dom = new JSDOM('<!DOCTYPE html><html><body></body></html>')
    this.document = this.dom.window.document
  }

  /**
   * Create a DOM element with specified options
   */
  protected createElement(tagName: string, options: ElementFactoryOptions = {}): Element {
    const element = this.document.createElement(tagName)

    // Set attributes
    if (options.attributes) {
      Object.entries(options.attributes).forEach(([key, value]) => {
        element.setAttribute(key, value)
      })
    }

    // Set ID
    if (options.id) {
      element.id = options.id
    }

    // Set classes
    if (options.classes) {
      element.className = options.classes.join(' ')
    }

    // Set content
    if (options.content) {
      element.innerHTML = options.content
    } else if (options.textContent) {
      element.textContent = options.textContent
    }

    // Set styles
    if (options.styles) {
      Object.entries(options.styles).forEach(([property, value]) => {
        (element as any).style[property] = value
      })
    }

    // Set accessibility attributes
    if (options.accessibility) {
      this.applyAccessibilityAttributes(element, options.accessibility)
    }

    // Add children
    if (options.children) {
      options.children.forEach(child => {
        element.appendChild(child)
      })
    }

    return element
  }

  /**
   * Apply accessibility attributes to an element
   */
  protected applyAccessibilityAttributes(element: Element, attrs: AccessibilityAttributes): void {
    if (attrs.ariaLabel) {
      element.setAttribute('aria-label', attrs.ariaLabel)
    }
    if (attrs.ariaLabelledBy) {
      element.setAttribute('aria-labelledby', attrs.ariaLabelledBy)
    }
    if (attrs.ariaDescribedBy) {
      element.setAttribute('aria-describedby', attrs.ariaDescribedBy)
    }
    if (attrs.role) {
      element.setAttribute('role', attrs.role)
    }
    if (attrs.alt !== undefined) {
      element.setAttribute('alt', attrs.alt)
    }
    if (attrs.tabIndex !== undefined) {
      element.setAttribute('tabindex', attrs.tabIndex.toString())
    }
    if (attrs.hidden) {
      element.setAttribute('aria-hidden', 'true')
    }
    if (attrs.title) {
      element.setAttribute('title', attrs.title)
    }
  }

  /**
   * Create a complete HTML document from elements
   */
  protected createDocument(elements: Element[], title: string = 'Test Page'): string {
    // Clear existing body content
    this.document.head.innerHTML = ''
    this.document.body.innerHTML = ''

    // Add title
    const titleElement = this.document.createElement('title')
    titleElement.textContent = title
    this.document.head.appendChild(titleElement)

    // Add elements to body
    elements.forEach(element => {
      this.document.body.appendChild(element)
    })

    return '<!DOCTYPE html>\n' + this.document.documentElement.outerHTML
  }

  /**
   * Introduce accessibility issues into an element
   */
  protected introduceAccessibilityIssue(element: Element, config: AccessibilityIssueConfig): Element {
    switch (config.issueType) {
      case 'missing-alt':
        if (element.tagName === 'IMG') {
          element.removeAttribute('alt')
        }
        break
      case 'empty-alt':
        if (element.tagName === 'IMG') {
          element.setAttribute('alt', '')
        }
        break
      case 'generic-alt':
        if (element.tagName === 'IMG') {
          element.setAttribute('alt', 'image')
        }
        break
      case 'missing-label':
        // Remove associated labels or aria-label
        if (element.hasAttribute('aria-label')) {
          element.removeAttribute('aria-label')
        }
        break
      case 'generic-link-text':
        if (element.tagName === 'A' || element.tagName === 'BUTTON') {
          element.textContent = 'Click here'
        }
        break
    }

    return element
  }
}

// ============================================================================
// Image Element Factory
// ============================================================================

export class ImageFactory extends BaseElementFactory {
  /**
   * Create an image with good accessibility
   */
  createAccessibleImage(options: Partial<ElementFactoryOptions> = {}): HTMLImageElement {
    const defaultOptions: ElementFactoryOptions = {
      attributes: {
        src: 'https://example.com/image.jpg',
        width: '300',
        height: '200'
      },
      accessibility: {
        alt: 'A beautiful sunset over mountains with orange and pink colors in the sky'
      }
    }

    return this.createElement('img', { ...defaultOptions, ...options }) as HTMLImageElement
  }

  /**
   * Create an image with missing alt text
   */
  createImageWithoutAlt(options: Partial<ElementFactoryOptions> = {}): HTMLImageElement {
    const element = this.createAccessibleImage(options)
    element.removeAttribute('alt')
    return element
  }

  /**
   * Create an image with empty alt text
   */
  createImageWithEmptyAlt(options: Partial<ElementFactoryOptions> = {}): HTMLImageElement {
    const element = this.createAccessibleImage(options)
    element.setAttribute('alt', '')
    return element
  }

  /**
   * Create an image with generic alt text
   */
  createImageWithGenericAlt(options: Partial<ElementFactoryOptions> = {}): HTMLImageElement {
    const element = this.createAccessibleImage(options)
    element.setAttribute('alt', 'image')
    return element
  }

  /**
   * Create a decorative image
   */
  createDecorativeImage(options: Partial<ElementFactoryOptions> = {}): HTMLImageElement {
    const element = this.createElement('img', {
      attributes: {
        src: 'https://example.com/decorative.png',
        width: '16',
        height: '16'
      },
      accessibility: {
        alt: '',
        role: 'presentation'
      },
      ...options
    }) as HTMLImageElement

    return element
  }

  /**
   * Create an image with contextual alt text issues
   */
  createContextualImageScenarios(): HTMLImageElement[] {
    return [
      this.createAccessibleImage({
        attributes: { src: 'https://example.com/logo.png' },
        accessibility: { alt: 'Company Logo' }
      }),
      this.createImageWithoutAlt({
        attributes: { src: 'https://example.com/photo.jpg' }
      }),
      this.createImageWithEmptyAlt({
        attributes: { src: 'https://example.com/icon.png' }
      }),
      this.createImageWithGenericAlt({
        attributes: { src: 'https://example.com/diagram.png' }
      })
    ]
  }
}

// ============================================================================
// Form Element Factory
// ============================================================================

export class FormFactory extends BaseElementFactory {
  /**
   * Create an accessible form input with label
   */
  createAccessibleInput(options: {
    type?: string
    name?: string
    id?: string
    label?: string
    required?: boolean
  } = {}): { label: HTMLLabelElement; input: HTMLInputElement } {
    const inputId = options.id || `input-${Math.random().toString(36).substr(2, 9)}`

    const input = this.createElement('input', {
      attributes: {
        type: options.type || 'text',
        name: options.name || 'accessible-input',
        id: inputId,
        ...(options.required && { required: 'true' })
      },
      accessibility: {
        ariaLabel: options.label || 'Accessible input field'
      }
    }) as HTMLInputElement

    const label = this.createElement('label', {
      attributes: { for: inputId },
      textContent: options.label || 'Accessible Input Field'
    }) as HTMLLabelElement

    return { label, input }
  }

  /**
   * Create an input without proper label
   */
  createUnlabeledInput(options: Partial<ElementFactoryOptions> = {}): HTMLInputElement {
    return this.createElement('input', {
      attributes: {
        type: 'text',
        name: 'unlabeled-input',
        placeholder: 'Enter your name'
      },
      ...options
    }) as HTMLInputElement
  }

  /**
   * Create a form with multiple unlabeled inputs
   */
  createFormWithUnlabeledInputs(): { form: HTMLFormElement; inputs: HTMLInputElement[] } {
    const form = this.createElement('form') as HTMLFormElement

    const inputs = [
      this.createUnlabeledInput({
        attributes: { type: 'text', name: 'firstName', placeholder: 'First name' }
      }),
      this.createUnlabeledInput({
        attributes: { type: 'email', name: 'email', placeholder: 'Email address' }
      }),
      this.createUnlabeledInput({
        attributes: { type: 'tel', name: 'phone', placeholder: 'Phone number' }
      })
    ]

    inputs.forEach(input => form.appendChild(input))

    return { form, inputs }
  }

  /**
   * Create a complex form with various accessibility issues
   */
  createComplexForm(): HTMLFormElement {
    const form = this.createElement('form', {
      attributes: { action: '/submit', method: 'post' }
    }) as HTMLFormElement

    // Accessible input
    const accessibleInput = this.createAccessibleInput({
      type: 'text',
      name: 'name',
      label: 'Full Name',
      required: true
    })

    // Unlabeled inputs
    const unlabeledEmail = this.createUnlabeledInput({
      attributes: { type: 'email', name: 'email', placeholder: 'your@email.com' }
    })

    const unlabeledPhone = this.createUnlabeledInput({
      attributes: { type: 'tel', name: 'phone', placeholder: '(555) 123-4567' }
    })

    // Input with only placeholder (not accessible)
    const placeholderOnly = this.createElement('input', {
      attributes: {
        type: 'text',
        name: 'company',
        placeholder: 'Company name (accessibility issue)'
      }
    }) as HTMLInputElement

    // Append all elements
    form.appendChild(accessibleInput.label)
    form.appendChild(accessibleInput.input)
    form.appendChild(unlabeledEmail)
    form.appendChild(unlabeledPhone)
    form.appendChild(placeholderOnly)

    return form
  }
}

// ============================================================================
// Link and Button Factory
// ============================================================================

export class LinkButtonFactory extends BaseElementFactory {
  /**
   * Create an accessible link with descriptive text
   */
  createAccessibleLink(options: Partial<ElementFactoryOptions> = {}): HTMLAnchorElement {
    return this.createElement('a', {
      attributes: { href: 'https://example.com/page' },
      textContent: 'Learn more about our services',
      accessibility: {
        ariaLabel: 'Learn more about our services'
      },
      ...options
    }) as HTMLAnchorElement
  }

  /**
   * Create a link with generic text
   */
  createGenericLink(options: Partial<ElementFactoryOptions> = {}): HTMLAnchorElement {
    return this.createElement('a', {
      attributes: { href: 'https://example.com/page' },
      textContent: 'Click here',
      ...options
    }) as HTMLAnchorElement
  }

  /**
   * Create a button with generic text
   */
  createGenericButton(options: Partial<ElementFactoryOptions> = {}): HTMLButtonElement {
    return this.createElement('button', {
      textContent: 'Read more',
      ...options
    }) as HTMLButtonElement
  }

  /**
   * Create an accessible button
   */
  createAccessibleButton(options: Partial<ElementFactoryOptions> = {}): HTMLButtonElement {
    return this.createElement('button', {
      textContent: 'Submit Application Form',
      accessibility: {
        ariaLabel: 'Submit your completed application form'
      },
      ...options
    }) as HTMLButtonElement
  }

  /**
   * Create a set of navigation links with various accessibility states
   */
  createNavigationLinks(): HTMLAnchorElement[] {
    const nav = this.createElement('nav') as HTMLElement
    nav.appendChild(this.createElement('h2', { textContent: 'Main Navigation' }))

    const links = [
      this.createAccessibleLink({
        attributes: { href: '/home' },
        textContent: 'Home'
      }),
      this.createAccessibleLink({
        attributes: { href: '/about' },
        textContent: 'About Us'
      }),
      this.createGenericLink({
        attributes: { href: '/services' },
        textContent: 'Click here'
      }),
      this.createAccessibleLink({
        attributes: { href: '/contact' },
        textContent: 'Contact Information'
      })
    ]

    links.forEach(link => nav.appendChild(link))
    return links
  }
}

// ============================================================================
// Heading Factory
// ============================================================================

export class HeadingFactory extends BaseElementFactory {
  /**
   * Create a proper heading hierarchy
   */
  createProperHeadingHierarchy(): HTMLHeadingElement[] {
    const headings = [
      this.createElement('h1', { textContent: 'Main Page Title' }),
      this.createElement('h2', { textContent: 'Section One' }),
      this.createElement('h3', { textContent: 'Subsection 1.1' }),
      this.createElement('h3', { textContent: 'Subsection 1.2' }),
      this.createElement('h2', { textContent: 'Section Two' }),
      this.createElement('h3', { textContent: 'Subsection 2.1' })
    ] as HTMLHeadingElement[]

    return headings
  }

  /**
   * Create headings with hierarchy issues
   */
  createHeadingHierarchyIssues(): HTMLHeadingElement[] {
    return [
      this.createElement('h1', { textContent: 'Page Title' }),
      this.createElement('h3', { textContent: 'Should be H2' }), // Skipped level
      this.createElement('h4', { textContent: 'Should be H3' }), // Skipped level
      this.createElement('h2', { textContent: 'Another H2' }), // Multiple H1 equivalent
      this.createElement('h5', { textContent: 'Deep nesting' })
    ] as HTMLHeadingElement[]
  }

  /**
   * Create visual headings (styled divs that should be semantic headings)
   */
  createVisualHeadings(): Element[] {
    return [
      this.createElement('div', {
        textContent: 'Visual H1 (font-size: 2em)',
        styles: {
          fontSize: '2em',
          fontWeight: 'bold',
          marginBottom: '1em'
        }
      }),
      this.createElement('div', {
        textContent: 'Visual H2 (font-size: 1.5em)',
        styles: {
          fontSize: '1.5em',
          fontWeight: 'bold',
          marginBottom: '0.8em'
        }
      })
    ]
  }

  /**
   * Create a document outline with missing headings
   */
  createDocumentWithMissingHeadings(): Element[] {
    const sections = [
      this.createElement('section', {
        children: [
          this.createElement('h1', { textContent: 'Page Title' }),
          this.createElement('p', { textContent: 'Introduction paragraph' })
        ]
      }),
      this.createElement('section', { // Missing H2
        children: [
          this.createElement('p', { textContent: 'This section needs a heading' }),
          this.createElement('p', { textContent: 'More content without structure' })
        ]
      }),
      this.createElement('section', { // Missing H2
        children: [
          this.createElement('p', { textContent: 'Another section without heading' })
        ]
      })
    ]

    return sections
  }
}

// ============================================================================
// Complex Page Scenario Generators
// ============================================================================

export class TestScenarioGenerator extends BaseElementFactory {
  /**
   * Create a complete page with multiple accessibility issues
   */
  createComprehensiveTestPage(): string {
    const elements: Element[] = []

    // Header with navigation
    const header = this.createElement('header')
    const nav = this.createElement('nav', {
      children: [
        this.createElement('h1', { textContent: 'Test Site' }),
        ...new LinkButtonFactory().createNavigationLinks()
      ]
    })
    header.appendChild(nav)
    elements.push(header)

    // Main content area
    const main = this.createElement('main') as HTMLElement

    // Image gallery with mixed accessibility
    const imageSection = this.createElement('section', {
      children: [
        this.createElement('h2', { textContent: 'Image Gallery' }),
        ...new ImageFactory().createContextualImageScenarios()
      ]
    })
    main.appendChild(imageSection)

    // Form section with issues
    const formSection = this.createElement('section', {
      children: [
        this.createElement('h2', { textContent: 'Contact Form' }),
        new FormFactory().createComplexForm()
      ]
    })
    main.appendChild(formSection)

    // Content with heading issues
    const contentSection = this.createElement('section', {
      children: [
        ...new HeadingFactory().createDocumentWithMissingHeadings()
      ]
    })
    main.appendChild(contentSection)

    elements.push(main)

    // Footer
    const footer = this.createElement('footer', {
      textContent: '© 2024 Test Company'
    })
    elements.push(footer)

    return this.createDocument(elements, 'Comprehensive Accessibility Test Page')
  }

  /**
   * Create a simple page for specific agent testing
   */
  createSimpleTestPage(agentType: 'images' | 'forms' | 'links' | 'headings'): string {
    switch (agentType) {
      case 'images':
        return this.createImageFocusedTestPage()
      case 'forms':
        return this.createFormFocusedTestPage()
      case 'links':
        return this.createLinkFocusedTestPage()
      case 'headings':
        return this.createHeadingFocusedTestPage()
      default:
        return this.createComprehensiveTestPage()
    }
  }

  private createImageFocusedTestPage(): string {
    const elements = [
      this.createElement('h1', { textContent: 'Image Accessibility Test' }),
      ...new ImageFactory().createContextualImageScenarios(),
      new ImageFactory().createDecorativeImage({
        attributes: { src: 'https://example.com/spacer.gif' }
      })
    ]

    return this.createDocument(elements, 'Image Accessibility Test')
  }

  private createFormFocusedTestPage(): string {
    const elements = [
      this.createElement('h1', { textContent: 'Form Accessibility Test' }),
      new FormFactory().createComplexForm()
    ]

    return this.createDocument(elements, 'Form Accessibility Test')
  }

  private createLinkFocusedTestPage(): string {
    const nav = this.createElement('nav', {
      children: [
        this.createElement('h2', { textContent: 'Navigation' }),
        ...new LinkButtonFactory().createNavigationLinks()
      ]
    })

    const elements = [
      this.createElement('h1', { textContent: 'Link Accessibility Test' }),
      nav,
      new LinkButtonFactory().createGenericButton({
        attributes: { onclick: 'alert("button clicked")' }
      })
    ]

    return this.createDocument(elements, 'Link Accessibility Test')
  }

  private createHeadingFocusedTestPage(): string {
    const elements = [
      ...new HeadingFactory().createHeadingHierarchyIssues(),
      ...new HeadingFactory().createVisualHeadings()
    ]

    return this.createDocument(elements, 'Heading Accessibility Test')
  }
}

// ============================================================================
// Accessibility Issue Generators
// ============================================================================

export class AccessibilityIssueGenerator {
  /**
   * Generate various types of accessibility issues for an element
   */
  static generateIssues(element: Element, issueTypes: AccessibilityIssueType[]): Element {

    issueTypes.forEach(issueType => {
      switch (issueType) {
        case 'missing-alt':
          if (element.tagName === 'IMG') {
            element.removeAttribute('alt')
          }
          break
        case 'empty-alt':
          if (element.tagName === 'IMG') {
            element.setAttribute('alt', '')
          }
          break
        case 'generic-alt':
          if (element.tagName === 'IMG') {
            element.setAttribute('alt', 'image')
          }
          break
        case 'missing-label':
          if (element.tagName === 'INPUT') {
            element.removeAttribute('aria-label')
          }
          break
        case 'generic-link-text':
          if (element.tagName === 'A' || element.tagName === 'BUTTON') {
            element.textContent = 'Click here'
          }
          break
      }
    })

    return element
  }

  /**
   * Create a batch of elements with specific issue patterns
   */
  static createIssueBatch(issueType: AccessibilityIssueType, count: number = 5): Element[] {
    const elements: Element[] = []

    for (let i = 0; i < count; i++) {
      let element: Element

      switch (issueType) {
        case 'missing-alt':
          element = new ImageFactory().createImageWithoutAlt({
            attributes: { src: `https://example.com/image${i}.jpg` }
          })
          break
        case 'empty-alt':
          element = new ImageFactory().createImageWithEmptyAlt({
            attributes: { src: `https://example.com/image${i}.jpg` }
          })
          break
        case 'missing-label':
          element = new FormFactory().createUnlabeledInput({
            attributes: {
              name: `input${i}`,
              placeholder: `Input ${i}`
            }
          })
          break
        case 'generic-link-text':
          element = new LinkButtonFactory().createGenericLink({
            attributes: { href: `https://example.com/page${i}` },
            textContent: `Click here ${i}`
          })
          break
        default:
          element = new ImageFactory().createAccessibleImage()
      }

      elements.push(element)
    }

    return elements
  }
}

// ============================================================================
// Additional Accessibility Factories
// ============================================================================

export class ColorContrastFactory extends BaseElementFactory {
  /**
   * Create text with insufficient color contrast
   */
  createLowContrastText(options: Partial<ElementFactoryOptions> = {}): HTMLElement {
    return this.createElement('p', {
      textContent: 'This text has low contrast and is hard to read',
      styles: {
        color: '#cccccc', // Light gray on white background
        backgroundColor: '#ffffff',
        fontSize: '14px',
        padding: '10px'
      },
      ...options
    }) as HTMLElement
  }

  /**
   * Create text with good color contrast
   */
  createHighContrastText(options: Partial<ElementFactoryOptions> = {}): HTMLElement {
    return this.createElement('p', {
      textContent: 'This text has high contrast and is easy to read',
      styles: {
        color: '#000000', // Black on white background
        backgroundColor: '#ffffff',
        fontSize: '14px',
        padding: '10px'
      },
      ...options
    }) as HTMLElement
  }

  /**
   * Create a section with mixed contrast issues
   */
  createContrastTestSection(): HTMLElement {
    const section = this.createElement('section') as HTMLElement

    // Good contrast
    const goodContrast = this.createHighContrastText({
      textContent: 'Good contrast (black on white)'
    })

    // Poor contrast
    const poorContrast = this.createLowContrastText({
      textContent: 'Poor contrast (light gray on white)'
    })

    // Very poor contrast
    const veryPoorContrast = this.createElement('p', {
      textContent: 'Very poor contrast (light yellow on white)',
      styles: {
        color: '#ffffcc',
        backgroundColor: '#ffffff',
        fontSize: '14px',
        padding: '10px'
      }
    }) as HTMLElement

    section.appendChild(goodContrast)
    section.appendChild(poorContrast)
    section.appendChild(veryPoorContrast)

    return section
  }
}

export class SkipLinkFactory extends BaseElementFactory {
  /**
   * Create a proper skip link
   */
  createAccessibleSkipLink(options: Partial<ElementFactoryOptions> = {}): HTMLAnchorElement {
    return this.createElement('a', {
      attributes: {
        href: '#main-content',
        class: 'skip-link'
      },
      textContent: 'Skip to main content',
      styles: {
        position: 'absolute',
        top: '-40px',
        left: '6px',
        background: '#000',
        color: '#fff',
        padding: '8px',
        textDecoration: 'none',
        zIndex: '1000'
      },
      accessibility: {
        ariaLabel: 'Skip to main content'
      },
      ...options
    }) as HTMLAnchorElement
  }

  /**
   * Create a page with missing skip links
   */
  createPageWithoutSkipLinks(): string {
    const elements = [
      this.createElement('nav', {
        attributes: { 'aria-label': 'Main navigation' },
        children: [
          this.createElement('ul', {
            children: [
              this.createElement('li', {
                children: [this.createElement('a', {
                  attributes: { href: '/' },
                  textContent: 'Home'
                })]
              }),
              this.createElement('li', {
                children: [this.createElement('a', {
                  attributes: { href: '/about' },
                  textContent: 'About'
                })]
              }),
              this.createElement('li', {
                children: [this.createElement('a', {
                  attributes: { href: '/contact' },
                  textContent: 'Contact'
                })]
              })
            ]
          })
        ]
      }),
      this.createElement('main', {
        attributes: { id: 'main-content' },
        children: [
          this.createElement('h1', { textContent: 'Page Content' }),
          this.createElement('p', { textContent: 'This is the main content' })
        ]
      })
    ]

    return this.createDocument(elements, 'Page Without Skip Links')
  }
}

export class FocusManagementFactory extends BaseElementFactory {
  /**
   * Create focusable elements with proper tab order
   */
  createProperTabOrder(): HTMLElement[] {
    return [
      this.createElement('button', {
        textContent: 'First Button',
        accessibility: { tabIndex: 0 }
      }) as HTMLElement,
      this.createElement('input', {
        attributes: { type: 'text', placeholder: 'Text input' },
        accessibility: { tabIndex: 0 }
      }) as HTMLElement,
      this.createElement('button', {
        textContent: 'Second Button',
        accessibility: { tabIndex: 0 }
      }) as HTMLElement
    ]
  }

  /**
   * Create elements with incorrect tab order
   */
  createIncorrectTabOrder(): HTMLElement[] {
    return [
      this.createElement('button', {
        textContent: 'Third Button (wrong order)',
        accessibility: { tabIndex: 1 }
      }) as HTMLElement,
      this.createElement('input', {
        attributes: { type: 'text', placeholder: 'Text input' },
        accessibility: { tabIndex: 3 }
      }) as HTMLElement,
      this.createElement('button', {
        textContent: 'First Button (wrong order)',
        accessibility: { tabIndex: 2 }
      }) as HTMLElement
    ]
  }

  /**
   * Create a focus trap scenario
   */
  createFocusTrap(): HTMLElement {
    const modal = this.createElement('div', {
      attributes: {
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': 'modal-title'
      },
      styles: {
        position: 'fixed',
        top: '0',
        left: '0',
        width: '100%',
        height: '100%',
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: '1000'
      }
    }) as HTMLElement

    const modalContent = this.createElement('div', {
      styles: {
        backgroundColor: '#fff',
        padding: '20px',
        borderRadius: '8px',
        maxWidth: '400px',
        width: '100%'
      },
      children: [
        this.createElement('h2', {
          attributes: { id: 'modal-title' },
          textContent: 'Modal Dialog'
        }),
        this.createElement('p', { textContent: 'This is a modal dialog' }),
        this.createElement('button', {
          textContent: 'Close Modal',
          styles: { marginRight: '10px' }
        }),
        this.createElement('button', {
          textContent: 'Action Button'
        })
      ]
    }) as HTMLElement

    modal.appendChild(modalContent)
    return modal
  }
}

// ============================================================================
// Export all factories and utilities
// ============================================================================

export const domFactories = {
  image: new ImageFactory(),
  form: new FormFactory(),
  linkButton: new LinkButtonFactory(),
  heading: new HeadingFactory(),
  scenario: new TestScenarioGenerator(),
  issueGenerator: AccessibilityIssueGenerator,
  colorContrast: new ColorContrastFactory(),
  skipLink: new SkipLinkFactory(),
  focusManagement: new FocusManagementFactory()
}

export default domFactories