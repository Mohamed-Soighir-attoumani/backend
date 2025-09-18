const path = require('path')
const fs = require('fs')
const Project = require('../models/Project')

// helper pour construire une URL absolue vers /uploads/...
const fileUrl = (req, filename) =>
  `${req.protocol}://${req.get('host')}/uploads/${filename}`

exports.list = async (_req, res, next) => {
  try {
    const projects = await Project.find().sort({ createdAt: -1 })
    res.json(projects) // ton front accepte array direct
  } catch (e) { next(e) }
}

exports.getOne = async (req, res, next) => {
  try {
    const p = await Project.findById(req.params.id)
    if (!p) return res.status(404).json({ message: 'Not found' })
    res.json(p)
  } catch (e) { next(e) }
}

exports.create = async (req, res, next) => {
  try {
    const { title, body = '', status = 'En cours', createdAt } = req.body
    if (!title || !title.trim()) return res.status(400).json({ message: 'Titre requis' })

    const payload = { title: title.trim(), body, status }
    if (createdAt) payload.createdAt = new Date(createdAt)

    if (req.file) {
      payload.imageUrl = fileUrl(req, req.file.filename)
    }

    const saved = await Project.create(payload)
    res.status(201).json(saved)
  } catch (e) { next(e) }
}

exports.update = async (req, res, next) => {
  try {
    const p = await Project.findById(req.params.id)
    if (!p) return res.status(404).json({ message: 'Not found' })

    const { title, body, status } = req.body
    if (title !== undefined) p.title = title
    if (body !== undefined)  p.body = body
    if (status !== undefined) p.status = status

    // si nouvelle image → remplace
    if (req.file) {
      // supprimer l’ancienne image (si locale)
      if (p.imageUrl && p.imageUrl.includes('/uploads/')) {
        const oldName = p.imageUrl.split('/uploads/')[1]
        const oldPath = path.join(__dirname, '..', '..', 'uploads', oldName || '')
        if (oldName && fs.existsSync(oldPath)) {
          try { fs.unlinkSync(oldPath) } catch {}
        }
      }
      p.imageUrl = fileUrl(req, req.file.filename)
    }

    await p.save()
    res.json(p)
  } catch (e) { next(e) }
}

exports.remove = async (req, res, next) => {
  try {
    const p = await Project.findById(req.params.id)
    if (!p) return res.status(404).json({ message: 'Not found' })

    // supprimer fichier image
    if (p.imageUrl && p.imageUrl.includes('/uploads/')) {
      const filename = p.imageUrl.split('/uploads/')[1]
      const filePath = path.join(__dirname, '..', '..', 'uploads', filename || '')
      if (filename && fs.existsSync(filePath)) {
        try { fs.unlinkSync(filePath) } catch {}
      }
    }

    await p.deleteOne()
    res.json({ ok: true })
  } catch (e) { next(e) }
}
