const router = require('express').Router()
const multer = require('multer')
const path = require('path')
const fs = require('fs')
const Project = require('../models/Project')

/* =========================
   Helpers
   ========================= */
const isEmpty = (v) =>
  v === undefined ||
  v === null ||
  (typeof v === 'string' && v.trim() === '')

const normalizeStatus = (s) => {
  if (isEmpty(s)) return ''
  const map = { 'en cours': 'En cours', 'planifié': 'Planifié', 'terminé': 'Terminé' }
  const low = String(s).trim().toLowerCase()
  return map[low] || s
}

const slugify = (text = '') =>
  String(text)
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, '-')
    .replace(/[^\w-]+/g, '')
    .replace(/--+/g, '-')
    .replace(/^-+|-+$/g, '')

async function uniqueSlugFor(title, currentId = null) {
  const base = slugify(title || '')
  if (!base) return ''
  let candidate = base
  let i = 2
  while (await Project.exists({ slug: candidate, ...(currentId ? { _id: { $ne: currentId } } : {}) })) {
    candidate = `${base}-${i++}`
  }
  return candidate
}

const toPublicUrl = (filename) => `/uploads/${filename}`

/* =========================
   Uploads
   ========================= */
// Dossier uploads : ENV prioritaire sinon fallback local
const uploadDir =
  process.env.UPLOADS_DIR
    ? path.resolve(process.env.UPLOADS_DIR)
    : path.join(__dirname, '../../uploads')

if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true })

// Filtre: images — plus tolérant (HEIC/AVIF, octet-stream, etc.)
const allowedExt = new Set([
  '.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg', '.svgz', '.heic', '.heif', '.avif'
])
const fileFilter = (_req, file, cb) => {
  const mimetype = String(file.mimetype || '').toLowerCase()
  const ext = path.extname(file.originalname || '').toLowerCase()

  const mimeOk =
    /^image\/(png|jpe?g|webp|gif|bmp|svg\+xml|svg|heic|heif|avif)$/i.test(mimetype) ||
    mimetype === 'application/octet-stream' // certains navigateurs
  const extOk = allowedExt.has(ext)

  if (mimeOk || extOk) return cb(null, true)
  return cb(new Error('Type de fichier non supporté (image requise).'))
}

// Multer storage + limites
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = (path.extname(file.originalname) || '.jpg').toLowerCase()
    cb(null, `project_${Date.now()}_${Math.random().toString(36).slice(2)}${ext}`)
  },
})

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 8 * 1024 * 1024 }, // 8 Mo / fichier
})

// 👇 Accepter tous les champs fichier (évite “Unexpected field”)
const uploadAny = upload.any()

// Petites aides pour récupérer les fichiers quelque soit le nom envoyé
const isName = (name, ...cands) =>
  cands.includes(name) || (/\[\d+\]$/.test(name) && cands.some(c => name.startsWith(c)))

const pickFiles = (files, ...names) =>
  (files || []).filter(f => isName(f.fieldname, ...names))

const pickOne = (files, ...names) =>
  (files || []).find(f => isName(f.fieldname, ...names))

/* =========================
   ROUTES PUBLIC/ADMIN
   ========================= */

// GET tous les projets (PUBLIC)
router.get('/', async (_req, res, next) => {
  try {
    const items = await Project.find().sort({ createdAt: -1 })
    res.json(items)
  } catch (e) {
    next(e)
  }
})

// GET un projet par slug (PUBLIC)
router.get('/slug/:slug', async (req, res, next) => {
  try {
    const doc = await Project.findOne({ slug: req.params.slug })
    if (!doc) return res.status(404).json({ message: 'Projet introuvable' })
    res.json(doc)
  } catch (e) {
    next(e)
  }
})

// GET un projet par id (PUBLIC)
router.get('/:id', async (req, res, next) => {
  try {
    const doc = await Project.findById(req.params.id)
    if (!doc) return res.status(404).json({ message: 'Projet introuvable' })
    res.json(doc)
  } catch (e) {
    next(e)
  }
})

// POST créer projet (ADMIN) — JSON OU multipart
router.post('/', uploadAny, async (req, res, next) => {
  try {
    const payload = req.body || {}

    const title = String(payload.title || '').trim()
    if (!title) return res.status(400).json({ message: 'Le titre est requis.' })

    const body = isEmpty(payload.body) ? (payload.description ?? '') : payload.body
    const status = normalizeStatus(payload.status)

    // Fichiers
    const imageFile  = pickOne(req.files, 'image')
    const logoFiles  = pickFiles(req.files, 'partnerLogos', 'partnerLogos[]')
    const galFiles   = pickFiles(req.files, 'gallery', 'gallery[]')

    // image principale
    let imageUrl = ''
    if (imageFile) imageUrl = toPublicUrl(imageFile.filename)
    else if (!isEmpty(payload.imageUrl)) imageUrl = String(payload.imageUrl).trim()

    // partners (JSON ou tableau)
    let partners = []
    if (payload.partners !== undefined) {
      try {
        partners = Array.isArray(payload.partners) ? payload.partners : JSON.parse(payload.partners)
      } catch {
        partners = []
      }
    }

    // Logos partenaires (ordre)
    let logoIdx = 0
    partners = (partners || []).map((p) => {
      const clean = {
        name: (p?.name || '').trim(),
        url: (p?.url || '').trim(),
        logoUrl: (p?.logoUrl || '').trim(), // si vide + fichier dispo -> on remplace
      }
      if (!clean.logoUrl && logoIdx < logoFiles.length) {
        clean.logoUrl = toPublicUrl(logoFiles[logoIdx++].filename)
      }
      return (clean.name || clean.url || clean.logoUrl) ? clean : null
    }).filter(Boolean)

    // galerie
    let gallery = []
    if (galFiles.length) {
      gallery = galFiles.map(f => toPublicUrl(f.filename))
    } else if (Array.isArray(payload.gallery)) {
      gallery = payload.gallery.filter(Boolean)
    }

    const slug = await uniqueSlugFor(title)
    const doc = await Project.create({
      title,
      body,
      description: body,     // synchro public
      status,
      imageUrl,
      gallery,
      slug,
      partners
    })
    res.status(201).json(doc)
  } catch (e) {
    next(e)
  }
})

// PATCH modifier projet (ADMIN) — JSON OU multipart
router.patch('/:id', uploadAny, async (req, res, next) => {
  try {
    const { id } = req.params
    const doc = await Project.findById(id)
    if (!doc) return res.status(404).json({ message: 'Projet introuvable' })

    const payload = req.body || {}
    const update = {}

    // Fichiers
    const imageFile  = pickOne(req.files, 'image')
    const logoFiles  = pickFiles(req.files, 'partnerLogos', 'partnerLogos[]')
    const galFiles   = pickFiles(req.files, 'gallery', 'gallery[]')

    // titre / slug
    if (!isEmpty(payload.title)) {
      const cleanTitle = String(payload.title).trim()
      if (cleanTitle !== doc.title) {
        update.title = cleanTitle
        update.slug = await uniqueSlugFor(cleanTitle, doc._id)
      }
    }

    // body / description (synchro)
    if (!isEmpty(payload.body) || !isEmpty(payload.description)) {
      const newBody = isEmpty(payload.body) ? (payload.description ?? '') : payload.body
      update.body = newBody
      update.description = newBody
    }

    // statut
    if (!isEmpty(payload.status)) {
      update.status = normalizeStatus(payload.status)
    }

    // image principale
    if (imageFile) {
      update.imageUrl = toPublicUrl(imageFile.filename)
    } else if (!isEmpty(payload.imageUrl)) {
      update.imageUrl = String(payload.imageUrl).trim()
    }

    // partners (+ logos)
    if (payload.partners !== undefined) {
      let partners = []
      try {
        partners = Array.isArray(payload.partners) ? payload.partners : JSON.parse(payload.partners)
      } catch {
        partners = []
      }
      let logoIdx = 0
      update.partners = (partners || []).map((p) => {
        const clean = {
          name: (p?.name || '').trim(),
          url: (p?.url || '').trim(),
          logoUrl: (p?.logoUrl || '').trim(),
        }
        if (!clean.logoUrl && logoIdx < logoFiles.length) {
          clean.logoUrl = toPublicUrl(logoFiles[logoIdx++].filename)
        }
        return (clean.name || clean.url || clean.logoUrl) ? clean : null
      }).filter(Boolean)
    }

    // galerie : ajout des nouvelles images, possibilité de vider
    if (galFiles.length) {
      const uploaded = galFiles.map(f => toPublicUrl(f.filename))
      update.gallery = [ ...(doc.gallery || []), ...uploaded ]
    } else if (payload.gallery === '[]') {
      update.gallery = []
    }

    Object.assign(doc, update)
    await doc.save()
    res.json(doc)
  } catch (e) {
    next(e)
  }
})

// DELETE projet (ADMIN)
router.delete('/:id', async (req, res, next) => {
  try {
    const { id } = req.params
    const doc = await Project.findByIdAndDelete(id)
    if (!doc) return res.status(404).json({ message: 'Projet introuvable' })

    if (process.env.DELETE_OLD_UPLOADS === '1') {
      const urls = []
      if (doc.imageUrl?.startsWith('/uploads/')) urls.push(doc.imageUrl)
      ;(doc.gallery || []).forEach(u => { if (u?.startsWith('/uploads/')) urls.push(u) })
      ;(doc.partners || []).forEach(p => { if (p.logoUrl?.startsWith('/uploads/')) urls.push(p.logoUrl) })
      for (const u of urls) {
        try { fs.unlinkSync(path.join(uploadDir, path.basename(u))) } catch {}
      }
    }

    res.json({ ok: true })
  } catch (e) {
    next(e)
  }
})

module.exports = router
