const express = require('express')
const path = require('path')
const fs = require('fs')
const multer = require('multer')
const Volunteer = require('../models/Volunteer')
const VolunteerApplication = require('../models/VolunteerApplication')

const router = express.Router()

// --------- uploads config ----------
const uploadsRoot = path.join(__dirname, '..', '..', 'uploads', 'volunteers')
fs.mkdirSync(uploadsRoot, { recursive: true })

const storage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, uploadsRoot),
  filename: (_, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg'
    const name = `${Date.now()}_${Math.random().toString(36).slice(2)}${ext}`
    cb(null, name)
  }
})
const upload = multer({ storage })

function publicPath(fileName) {
  return `/uploads/volunteers/${fileName}`
}

// ============ APPLICATIONS ============

// GET /api/volunteers/applications
router.get('/applications', async (_req, res) => {
  const apps = await VolunteerApplication.find().sort({ createdAt: -1 }).lean()
  res.json({ applications: apps })
})

// POST /api/volunteers/applications
// accepte: multipart (photo) ou JSON (photoDataUrl non obligatoire)
router.post('/applications', upload.single('photo'), async (req, res) => {
  try {
    const { name, email, phone = '', motivation = '' } = req.body
    if (!name || !email) return res.status(400).json({ error: 'name & email requis' })

    let photoUrl = ''
    if (req.file) {
      photoUrl = publicPath(req.file.filename)
    }

    const app = await VolunteerApplication.create({
      name, email, phone, motivation, status: 'En attente', photoUrl
    })

    res.status(201).json({ application: app })
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: 'create_application_failed' })
  }
})

// PATCH /api/volunteers/applications/:id  (ex: { status: "Approuvée" })
router.patch('/applications/:id', async (req, res) => {
  const { id } = req.params
  const { status } = req.body
  const okStatuses = ['En attente', 'Approuvée', 'Refusée']
  if (status && !okStatuses.includes(status)) {
    return res.status(400).json({ error: 'invalid_status' })
  }
  const updated = await VolunteerApplication.findByIdAndUpdate(
    id, { $set: { ...(status ? { status } : {}) } }, { new: true }
  )
  if (!updated) return res.status(404).json({ error: 'not_found' })
  res.json({ application: updated })
})

// ============== VOLUNTEERS ==============

// GET /api/volunteers
router.get('/', async (_req, res) => {
  const vols = await Volunteer.find().sort({ createdAt: -1 }).lean()
  res.json({ volunteers: vols })
})

// POST /api/volunteers (création depuis admin: approbation OU ajout manuel)
router.post('/', upload.single('photo'), async (req, res) => {
  try {
    const {
      volunteerNumber = '',
      name, email, phone = '', motivation = '', status = 'Actif'
    } = req.body
    if (!name || !email) return res.status(400).json({ error: 'name & email requis' })

    let photoUrl = ''
    if (req.file) photoUrl = publicPath(req.file.filename)

    const vol = await Volunteer.create({
      volunteerNumber, name, email, phone, motivation, status, photoUrl
    })
    res.status(201).json({ volunteer: vol })
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: 'create_volunteer_failed' })
  }
})

// PATCH /api/volunteers/:id (JSON ou multipart si nouvelle photo)
router.patch('/:id', upload.single('photo'), async (req, res) => {
  try {
    const { id } = req.params
    const patch = { ...req.body }
    if (req.file) patch.photoUrl = publicPath(req.file.filename)
    const vol = await Volunteer.findByIdAndUpdate(id, patch, { new: true })
    if (!vol) return res.status(404).json({ error: 'not_found' })
    res.json({ volunteer: vol })
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: 'update_volunteer_failed' })
  }
})

// DELETE /api/volunteers/:id
router.delete('/:id', async (req, res) => {
  const { id } = req.params
  const vol = await Volunteer.findByIdAndDelete(id)
  if (!vol) return res.status(404).json({ error: 'not_found' })
  res.json({ ok: true })
})

module.exports = router
