/**
 * Effectue une requête vers une url avec d'une méthoode et des options définies par l'utilisateur,
 * tout cela en utilisant la clé d'api pour le projet.
 *
 * @export
 * @async
 * @param {*} path L'url où envoyer une requête.
 * @param {{}} [options={}] Les options à envoyer, tels que le type de méthode utilisée, et des paramètres supplémentaires si nécessaire.
 * @returns {unknown} La réponse retournée par le serveur en cas de succès, le code d'erreur de celle-ci autrement. Si le code d'erreur
 * est 204, cette fonction retourne null.
 */
export async function apiFetch(path, options = {}) {
  const token = localStorage.getItem('jwt')
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }
  console.log(`${import.meta.env.VITE_API_BASE}${path}`)
  const res = await fetch(`${import.meta.env.VITE_API_BASE}${path}`, { ...options, headers })
  if (res.status === 204) return null
  const jsonResponse = await res.json()
  return jsonResponse
}

export async function apiFetchFormData(path, options = {}) {
  const token = localStorage.getItem('jwt')
  const headers = { ...options.headers }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  const res = await fetch(`${import.meta.env.VITE_API_BASE}${path}`, { ...options, headers })
  if (!res.ok) {
    return res.status
  }

  if (res.status === 204) return null
  const jsonResponse = await res.json()
  return jsonResponse
}

export async function apiFetchPdf(path) {
  const token = localStorage.getItem('jwt')
  const headers = {}
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }
  const res = await fetch(`${import.meta.env.VITE_API_BASE}${path}`, { headers })
  if (!res.ok) {
    let message = `Erreur HTTP ${res.status}`
    try {
      const errJson = await res.json()
      message = errJson.message || message
    } catch {
      // ignore non-json
    }
    throw new Error(message)
  }
  const blob = await res.blob()
  const formCode = res.headers.get('X-Form-Code') || 'formulaire'
  return { blob, formCode }
}

export function apiUploadWithProgress(path, formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${import.meta.env.VITE_API_BASE}${path}`)
    const token = localStorage.getItem('jwt')
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    }
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && typeof onProgress === 'function') {
        onProgress(Math.round((event.loaded / event.total) * 100))
      }
    }
    xhr.onload = () => {
      try {
        const json = JSON.parse(xhr.responseText || '{}')
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(json)
        } else {
          reject(new Error(json.message || `Erreur HTTP ${xhr.status}`))
        }
      } catch {
        reject(new Error(`Erreur HTTP ${xhr.status}`))
      }
    }
    xhr.onerror = () => reject(new Error('Erreur réseau lors du téléversement.'))
    xhr.onabort = () => reject(new Error('Téléversement interrompu.'))
    xhr.send(formData)
  })
}
