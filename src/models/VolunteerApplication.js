const mongoose = require('mongoose')

const VolunteerApplicationSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, index: true },
  phone: String,
  motivation: String,
  status: { type: String, default: 'En attente' }, // En attente | Approuvée | Refusée
  photoUrl: String, // /uploads/volunteers/xxx.jpg
}, { timestamps: true })

module.exports = mongoose.model('VolunteerApplication', VolunteerApplicationSchema)
