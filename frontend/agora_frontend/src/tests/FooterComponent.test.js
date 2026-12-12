import { describe, expect, test, vi, beforeEach, afterEach } from 'vitest'
import { mount, RouterLinkStub } from '@vue/test-utils'
import { ref } from 'vue'
import FooterComponent from '@/components/FooterComponent.vue'
import DocumentationModal from '@/components/DocumentationModal.vue'
import { toEmbeddedGoogleDocUrl } from '@/utils/documentation'
import { useAuthStore } from '@/stores/auth'

let mockRole = null
let mockIsAuthenticated = ref(false)
let mockToken = ref(null)

vi.mock('@/stores/auth', () => ({
  useAuthStore: vi.fn(),
}))

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    useRoute: () => ({ path: '/' }),
    RouterLink: RouterLinkStub,
  }
})

describe('documentation.js', () => {
  test('toEmbeddedGoogleDocUrl ajoute ?embedded=true à une URL Google Docs', () => {
    const url = 'https://docs.google.com/document/d/e/ABC123/pub'
    expect(toEmbeddedGoogleDocUrl(url)).toBe(
      'https://docs.google.com/document/d/e/ABC123/pub?embedded=true',
    )
  })

  test('toEmbeddedGoogleDocUrl conserve les autres paramètres et évite les doublons', () => {
    const url = 'https://docs.google.com/document/d/e/ABC123/pub?foo=bar&embedded=true'
    expect(toEmbeddedGoogleDocUrl(url)).toBe(
      'https://docs.google.com/document/d/e/ABC123/pub?foo=bar&embedded=true',
    )
  })

  test('toEmbeddedGoogleDocUrl retourne une chaîne vide si aucune URL', () => {
    expect(toEmbeddedGoogleDocUrl('')).toBe('')
  })
})

describe('FooterComponent.vue', () => {
  const wrappers = []

  function setupAuth({ authenticated = false, role = null } = {}) {
    mockRole = role
    mockIsAuthenticated = ref(authenticated)
    mockToken = ref(authenticated ? 'fake-jwt-token' : null)

    useAuthStore.mockReturnValue({
      token: mockToken,
      isAuthenticated: mockIsAuthenticated,
      getRole: () => mockRole,
      getToken: () => mockToken.value,
    })
  }

  function mountFooter() {
    const wrapper = mount(FooterComponent, {
      global: {
        stubs: {
          RouterLink: RouterLinkStub,
          Teleport: true,
        },
      },
    })
    wrappers.push(wrapper)
    return wrapper
  }

  beforeEach(() => {
    setupAuth({ authenticated: false, role: null })
  })

  afterEach(() => {
    while (wrappers.length > 0) {
      wrappers.pop().unmount()
    }
    vi.clearAllMocks()
  })

  test('affiche les informations habituelles du pied de page et masque le footer à l’impression', () => {
    const wrapper = mountFooter()
    const currentYear = new Date().getFullYear().toString()

    expect(wrapper.find('footer').classes()).toContain('d-print-none')
    expect(wrapper.text()).toContain('AgoraTask')
    expect(wrapper.text()).toContain(currentYear)
    expect(wrapper.text()).toContain('Tous droits réservés')
    expect(wrapper.text()).toContain('Accueil')
    expect(wrapper.text()).toContain('À propos')
    expect(wrapper.text()).toContain('Se connecter')

    const homeLink = wrapper.findComponent(RouterLinkStub)
    expect(homeLink.props('to')).toBe('/login')
  })

  test('le lien Accueil redirige vers /employe pour un employé et /admin pour un administrateur', () => {
    setupAuth({ authenticated: true, role: 'personnel_de_terrain' })
    const empWrapper = mountFooter()
    expect(empWrapper.findComponent(RouterLinkStub).props('to')).toBe('/employe')

    setupAuth({ authenticated: true, role: 'administrateur' })
    const adminWrapper = mountFooter()
    expect(adminWrapper.findComponent(RouterLinkStub).props('to')).toBe('/admin')
  })

  test('un employé voit la documentation employé mais pas la documentation administrateur', () => {
    setupAuth({ authenticated: true, role: 'personnel_de_terrain' })
    const wrapper = mountFooter()

    const empLink = wrapper.find('[data-testid="doc-employee-external-link"]')
    const empIcon = wrapper.find('[data-testid="doc-employee-external-icon"]')
    expect(empLink.exists()).toBe(true)
    expect(empLink.attributes('target')).toBe('_blank')
    expect(empLink.attributes('rel')).toContain('noopener')
    expect(empLink.attributes('href')).toContain('https://docs.google.com/document/d/')
    expect(empIcon.exists()).toBe(true)
    expect(empIcon.attributes('target')).toBe('_blank')
    expect(empIcon.attributes('href')).toBe(empLink.attributes('href'))
    expect(empIcon.find('i.bi-box-arrow-up-right').exists()).toBe(true)

    expect(wrapper.find('[data-testid="doc-admin-item"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="doc-admin-external-link"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Portail employé')
  })

  test('un coordonnateur voit la documentation employé mais pas la documentation administrateur', () => {
    setupAuth({ authenticated: true, role: 'coordonnateur' })
    const wrapper = mountFooter()

    expect(wrapper.find('[data-testid="doc-employee-external-link"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="doc-admin-item"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Portail coordonnateur')
  })

  test('un administrateur voit à la fois la documentation employé et la documentation administrateur', () => {
    setupAuth({ authenticated: true, role: 'administrateur' })
    const wrapper = mountFooter()

    const empLink = wrapper.find('[data-testid="doc-employee-external-link"]')
    const adminLink = wrapper.find('[data-testid="doc-admin-external-link"]')
    const adminIcon = wrapper.find('[data-testid="doc-admin-external-icon"]')

    expect(empLink.exists()).toBe(true)
    expect(adminLink.exists()).toBe(true)
    expect(adminLink.attributes('target')).toBe('_blank')
    expect(adminLink.attributes('href')).toContain('https://docs.google.com/document/d/')
    expect(adminIcon.exists()).toBe(true)
    expect(adminIcon.attributes('target')).toBe('_blank')
    expect(adminIcon.attributes('href')).toBe(adminLink.attributes('href'))
    expect(adminIcon.find('i.bi-box-arrow-up-right').exists()).toBe(true)
    expect(wrapper.text()).toContain('Portail administrateur')
  })

  test("ouvre le modal avec l'iFrame Google Docs intégrée (embedded=true) pour la documentation employé", async () => {
    setupAuth({ authenticated: true, role: 'personnel_de_terrain' })
    const wrapper = mountFooter()

    expect(wrapper.find('iframe').exists()).toBe(false)

    await wrapper.find('[data-testid="doc-employee-modal-btn"]').trigger('click')

    const modal = wrapper.findComponent(DocumentationModal)
    expect(modal.exists()).toBe(true)
    expect(modal.props('isOpen')).toBe(true)

    const iframe = wrapper.find('iframe')
    expect(iframe.exists()).toBe(true)
    expect(iframe.attributes('src')).toContain('https://docs.google.com/document/d/')
    expect(iframe.attributes('src')).toContain('embedded=true')
  })

  test("permet à un administrateur d'ouvrir la documentation administrateur dans l'iFrame et de fermer le modal", async () => {
    setupAuth({ authenticated: true, role: 'administrateur' })
    const wrapper = mountFooter()

    await wrapper.find('[data-testid="doc-admin-modal-btn"]').trigger('click')

    const iframe = wrapper.find('iframe')
    expect(iframe.exists()).toBe(true)
    expect(iframe.attributes('src')).toContain('embedded=true')
    expect(iframe.attributes('title')).toBe('Documentation administrateur')

    await wrapper.find('#documentationModal .btn-close').trigger('click')
    expect(wrapper.find('iframe').exists()).toBe(false)
  })
})
