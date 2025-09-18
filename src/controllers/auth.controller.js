const jwt = require('jsonwebtoken')
const User = require('../models/User')

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret'
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d'

function signToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), role: user.role, email: user.email },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  )
}

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body || {}
    if (!email || !password) {
      return res.status(400).json({
        message: 'Champs manquants',
        errors: [
          !email && { path: 'email', msg: 'Email requis' },
          !password && { path: 'password', msg: 'Mot de passe requis' },
        ].filter(Boolean),
      })
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password')
    if (!user) return res.status(401).json({ message: 'Identifiants invalides' })

    const ok = await user.comparePassword(password)
    if (!ok) return res.status(401).json({ message: 'Identifiants invalides' })

    const token = signToken(user)
    const safeUser = { id: user._id, name: user.name, email: user.email, role: user.role }
    return res.json({ token, user: safeUser })
  } catch (e) {
    next(e)
  }
}

exports.register = async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body || {}
    if (!email || !password) {
      return res.status(400).json({ message: 'Email et mot de passe requis' })
    }
    const exists = await User.findOne({ email: email.toLowerCase().trim() })
    if (exists) return res.status(409).json({ message: 'Email déjà utilisé' })

    const user = await User.create({ name, email, password, role: role || 'viewer' })
    const token = signToken(user)
    const safeUser = { id: user._id, name: user.name, email: user.email, role: user.role }
    return res.status(201).json({ token, user: safeUser })
  } catch (e) {
    next(e)
  }
}

exports.me = async (req, res) => {
  res.json({ ok: true, user: req.user })
}
