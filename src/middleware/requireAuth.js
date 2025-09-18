const jwt = require('jsonwebtoken')
const User = require('../models/User')

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret'

module.exports = async function requireAuth(req, res, next) {
  try {
    const auth = req.headers.authorization || ''
    const [, token] = auth.split(' ')
    if (!token) return res.status(401).json({ message: 'Non authentifié' })

    const payload = jwt.verify(token, JWT_SECRET)
    const user = await User.findById(payload.sub).select('_id name email role')
    if (!user) return res.status(401).json({ message: 'Utilisateur introuvable' })

    req.user = { id: user._id, name: user.name, email: user.email, role: user.role }
    next()
  } catch (e) {
    return res.status(401).json({ message: 'Jeton invalide' })
  }
}
