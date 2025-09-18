const User = require('../models/User')

async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL || 'admin@bellevue.fr'
  const password = process.env.ADMIN_PASSWORD || 'admin1234'
  const exists = await User.findOne({ email })
  if (!exists) {
    await User.create({ name: 'Admin', email, password, role: 'admin' })
    console.log(`👑 Admin créé: ${email} / ${password}`)
  } else {
    console.log('👑 Admin déjà présent')
  }
}
module.exports = seedAdmin
