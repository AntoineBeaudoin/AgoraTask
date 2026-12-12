import { describe, expect, test, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import FormScanView from '@/views/FormScanView.vue'
import { useScanStore } from '@/stores/scanStore'
import { useTaskStore } from '@/stores/taskStore'

vi.mock('@/utils/api', () => ({
  apiFetch: vi.fn(),
  apiFetchPdf: vi.fn(),
  apiUploadWithProgress: vi.fn(),
}))

vi.mock('@/stores/taskStore', () => ({
  useTaskStore: vi.fn(() => ({
    loadEmployeeInterface: vi.fn(),
  })),
}))

const SEL = {
  retirerPhoto: '.photo-tile__remove, .remove-photo-btn',
  corpsMasque: '.panel-body[style*="display: none"], .card-body[style*="display: none"]',
}

describe('FormScanView.vue & scanStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  function mountView() {
    return mount(FormScanView, {
      global: {
        stubs: {
          RouterLink: {
            template: '<a><slot /></a>',
            props: ['to'],
          },
        },
      },
    })
  }

  function trouverBoutonPage(wrapper) {
    return wrapper.findAll('button').find((b) => /Fermer|Ouvrir/.test(b.text()))
  }

  test('validates file types and allows adding and removing multiple photos', async () => {
    const scanStore = useScanStore()
    const wrapper = mountView()

    const badFile = new File(['abc'], 'doc.pdf', { type: 'application/pdf' })
    scanStore.addFiles([badFile])
    expect(scanStore.error).toMatch(/Format non supporté/i)
    expect(scanStore.selectedFiles).toHaveLength(0)

    const img1 = new File(['img1'], 'page1.jpg', { type: 'image/jpeg' })
    const img2 = new File(['img2'], 'page2.png', { type: 'image/png' })
    scanStore.addFiles([img1, img2])
    await nextTick()

    expect(scanStore.selectedFiles).toHaveLength(2)
    expect(wrapper.find('#btn-submit-scan').text()).toContain('Analyser 2 page(s)')

    await wrapper.find(SEL.retirerPhoto).trigger('click')
    await nextTick()
    expect(scanStore.selectedFiles).toHaveLength(1)
  })

  test('displays multi-page review results in logical page order with uncertain highlights', async () => {
    const scanStore = useScanStore()
    scanStore.scanSession = {
      scanId: 15,
      status: 'review_required',
      expectedPageCount: 2,
      missingPages: [2],
    }
    scanStore.pages = [
      { id: 2, pageNumber: 2, uploadOrder: 1, status: 'failed', errorMessage: 'QR illisible' },
      { id: 1, pageNumber: 1, uploadOrder: 2, status: 'processed', originalImageUrl: 'https://example.com/p1.png' },
    ]
    scanStore.results = [
      {
        id: 101,
        formScanPageId: 1,
        pageNumber: 1,
        entityType: 'work_day_task',
        entityId: 10,
        elementType: 'checkbox',
        label: 'Nettoyer la salle',
        recognizedChecked: null,
        checkboxStatus: 'uncertain',
        confidence: 0.54,
        needsReview: true,
        isModifiedByUser: false,
      },
      {
        id: 102,
        formScanPageId: 1,
        pageNumber: 1,
        entityType: 'work_day_task',
        entityId: 10,
        elementType: 'comment',
        label: 'Commentaire – Nettoyer la salle',
        recognizedComment: 'Fait au complet',
        ocrStatus: 'recognized',
        confidence: 0.93,
        needsReview: false,
        isModifiedByUser: false,
      },
    ]

    const wrapper = mountView()
    await nextTick()

    expect(wrapper.text()).toContain('Pages manquantes détectées')
    expect(wrapper.text()).toContain('Incertain (à vérifier)')
    expect(wrapper.text()).toContain('Nettoyer la salle')
    expect(wrapper.find('textarea').element.value).toBe('Fait au complet')

    const { apiFetch } = await import('@/utils/api')
    apiFetch.mockResolvedValue({ status: 200, message: 'Confirmé' })

    await wrapper.find('#btn-confirm-scan').trigger('click')
    await nextTick()

    expect(apiFetch).toHaveBeenCalledWith('/forms/scan/15/confirm', { method: 'POST' })
    expect(useTaskStore).toHaveBeenCalled()
  })

  test('allows collapsing and reopening page sections, adding extra photos, and navigating back to tasks', async () => {
    const scanStore = useScanStore()
    scanStore.scanSession = {
      scanId: 22,
      status: 'review_required',
      expectedPageCount: 2,
      missingPages: [2],
    }
    scanStore.pages = [
      { id: 1, pageNumber: 1, uploadOrder: 1, status: 'processed' },
    ]
    scanStore.results = [
      {
        id: 201,
        formScanPageId: 1,
        pageNumber: 1,
        entityType: 'work_day_task',
        entityId: 10,
        elementType: 'checkbox',
        label: 'Tâche claire',
        recognizedChecked: true,
        checkboxStatus: 'checked',
        confidence: 0.96,
        needsReview: false,
        isModifiedByUser: false,
      },
    ]

    const wrapper = mountView()
    await nextTick()

    expect(wrapper.find('#btn-voir-taches-bottom').exists()).toBe(true)

    const extraImg = new File(['img2'], 'page2.jpg', { type: 'image/jpeg' })
    scanStore.addFiles([extraImg])
    await nextTick()
    expect(wrapper.find('#btn-submit-scan').text()).toContain('Ajouter et analyser 1 page(s)')

    const collapseBtn = trouverBoutonPage(wrapper)
    expect(collapseBtn.text()).toContain('Fermer')
    await collapseBtn.trigger('click')
    await nextTick()
    expect(collapseBtn.text()).toContain('Ouvrir')
    expect(wrapper.find(SEL.corpsMasque).exists()).toBe(true)

    await collapseBtn.trigger('click')
    await nextTick()
    expect(collapseBtn.text()).toContain('Fermer')
  })
})