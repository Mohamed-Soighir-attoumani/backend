const mongoose = require('mongoose')

function slugify(text = '') {
  return String(text)
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, '-')
    .replace(/[^\w-]+/g, '')
    .replace(/--+/g, '-')
    .replace(/^-+|-+$/g, '')
}

const PartnerSchema = new mongoose.Schema(
  {
    name:    { type: String, default: '' },
    url:     { type: String, default: '' },
    logoUrl: { type: String, default: '' }, // URL publique du logo (optionnel)
  },
  { _id: false }
)

const ProjectSchema = new mongoose.Schema(
  {
    title:       { type: String, required: true, trim: true },
    body:        { type: String, default: '' },      // compat admin
    description: { type: String, default: '' },      // optionnel (public)
    status:      { type: String, default: 'En cours' },
    imageUrl:    { type: String, default: '' },
    gallery:     { type: [String], default: [] },    // ⬅️ NOUVEAU : galerie d'images
    slug:        { type: String, unique: true, index: true },
    partners:    { type: [PartnerSchema], default: [] }
  },
  { timestamps: true }
)

// Génère un slug unique basé sur le titre
ProjectSchema.pre('validate', async function (next) {
  if (!this.isModified('title') && this.slug) return next()

  const base = slugify(this.title || '')
  if (!base) {
    this.slug = undefined
    return next()
  }

  let candidate = base
  let i = 2
  while (await this.constructor.exists({ slug: candidate, _id: { $ne: this._id } })) {
    candidate = `${base}-${i++}`
  }
  this.slug = candidate
  next()
})

module.exports = mongoose.model('Project', ProjectSchema)
