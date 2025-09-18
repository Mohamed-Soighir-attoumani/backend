const mongoose = require('mongoose')

const VolunteerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, index: true, unique: true },
    phone: { type: String, default: '' },
    motivation: { type: String, default: '' },
    status: { type: String, default: 'Actif' }, // Actif | Inactif
    volunteerNumber: { type: String, default: '' },
    photoUrl: { type: String, default: '' }, // /uploads/volunteers/xxx.jpg
  },
  { timestamps: true }
)

module.exports = mongoose.model('Volunteer', VolunteerSchema)
