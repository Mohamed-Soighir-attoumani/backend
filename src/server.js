const express = require('express')
const mongoose = require('mongoose')
const cors = require('cors')
const morgan = require('morgan')
const helmet = require('helmet')
const compression = require('compression')
const path = require('path')
const fs = require('fs')
const dotenv = require('dotenv')

dotenv.config()

const app = express()

/* =========================
   Paramètres / Env
   ========================= */
const NODE_ENV = process.env.NODE_ENV || 'development'
const IS_PROD = NODE_ENV === 'production'

// Ports / DB
const PORT = process.env.PORT || 4000
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/dembeni'

// CORS: origines autorisées
const rawOrigins = (process.env.CLIENT_ORIGIN || '').trim()
// Valeurs par défaut (5174 / 5173 pour Vite)
const fallbackDevOrigins = [
  'http://localhost:5174',
  'http://127.0.0.1:5174',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]
const allowedOrigins = [
  ...rawOrigins.split(',').map((s) => s.trim()).filter(Boolean),
  ...(!rawOrigins ? fallbackDevOrigins : []),
]

/* =========================
   Sécurité / middlewares
   ========================= */
app.disable('x-powered-by')

if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1)

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
  })
)

app.use(compression())

if (!IS_PROD) {
  morgan.token('rid', () => Math.random().toString(36).slice(2, 8))
  app.use(morgan(':rid :method :url :status :res[content-length] - :response-time ms'))
}

app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true, limit: '10mb' }))

app.use((err, _req, res, next) => {
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ message: 'JSON invalide' })
  }
  next(err)
})

/* =========================
   CORS
   ========================= */
const corsOptions = {
  origin: allowedOrigins.length
    ? function (origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) return callback(null, true)
        return callback(new Error(`Origine non autorisée par CORS: ${origin}`))
      }
    : '*',
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: false,
  optionsSuccessStatus: 204,
}
app.use(cors(corsOptions))
app.options('*', cors(corsOptions))

/* =========================
   Fichiers statiques (images)
   ========================= */
const resolvedUploadsDir =
  process.env.UPLOADS_DIR
    ? path.resolve(process.env.UPLOADS_DIR)
    : fs.existsSync(path.join(__dirname, '..', 'uploads'))
      ? path.join(__dirname, '..', 'uploads') // cas src/server.js
      : path.join(__dirname, 'uploads')       // cas server.js à la racine

fs.mkdirSync(resolvedUploadsDir, { recursive: true })
app.use('/uploads', express.static(resolvedUploadsDir, { maxAge: IS_PROD ? '7d' : 0, etag: true }))

try {
  const serveIndex = require('serve-index')
  if (process.env.ENABLE_UPLOADS_INDEX === '1') {
    app.use('/uploads', serveIndex(resolvedUploadsDir, { icons: true }))
  }
} catch {}

/* =========================
   Health / Meta
   ========================= */
app.get('/api/health', (_req, res) =>
  res.json({
    ok: true,
    env: NODE_ENV,
    mongo: mongoose.connection.readyState,
    uptime: process.uptime(),
    version: process.env.APP_VERSION || '0.1.0',
  })
)

app.get('/api/ready', (_req, res) => {
  const mongoReady = mongoose.connection.readyState === 1
  if (!mongoReady) return res.status(503).json({ ok: false, reason: 'mongo_not_ready' })
  return res.json({ ok: true })
})

/* =========================
   Routes
   ========================= */
// ⬇️ Garde bien ce chemin : le fichier s’appelle “projects.routes.js”
const projectRoutes = require('./routes/projects.routes')
app.use('/api/projects', projectRoutes)

// (Optionnel) Auth & bénévoles
try {
  const volunteerRoutes = require('./routes/volunteers.routes')
  app.use('/api/volunteers', volunteerRoutes)
} catch (e) {
  if (!IS_PROD) console.warn('ℹ️  Routes bénévoles non montées (fichier manquant ?)', e.message)
}
try {
  const authRoutes = require('./routes/auth.routes')
  app.use('/api/auth', authRoutes)
} catch (e) {
  if (!IS_PROD) {
    console.warn('ℹ️  Route auth non montée (fichier manquant ?)', e.message)
    app.post('/api/auth/login', (req, res) => {
      const { email, password } = req.body || {}
      if (!email || !password) {
        return res.status(400).json({ message: 'Email et mot de passe requis' })
      }
      if (!String(email).startsWith('admin@')) {
        return res.status(401).json({ message: 'Identifiants invalides' })
      }
      return res.json({
        token: 'fake-dev-token',
        user: { id: 'u1', name: 'Admin', email, role: 'admin' },
      })
    })
  }
}

/* =========================
   404 API & erreurs
   ========================= */
app.use((req, res, next) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ message: 'Route API introuvable' })
  }
  next()
})

app.use((err, _req, res, _next) => {
  if (!IS_PROD) console.error('❌ Erreur serveur:', err)
  const status = err.status || 500
  res.status(status).json({
    message: err.message || 'Erreur interne du serveur',
    ...(IS_PROD ? {} : { stack: err.stack }),
  })
})

/* =========================
   Démarrage serveur + Mongo
   ========================= */
mongoose.set('strictQuery', true)

let server

mongoose
  .connect(MONGODB_URI)
  .then(() => {
    console.log('✅ MongoDB connecté')
    server = app.listen(PORT, () => {
      console.log(`🚀 API prête sur http://localhost:${PORT}`)
      console.log(`📁 Uploads servis depuis: ${resolvedUploadsDir}`)
      if (allowedOrigins.length) {
        console.log('🌍 CORS origins:', allowedOrigins.join(', '))
      } else {
        console.log('🌍 CORS: * (toutes origines)')
      }
    })
  })
  .catch((err) => {
    console.error('❌ MongoDB erreur:', err.message)
    process.exit(1)
  })

function gracefulShutdown(signal) {
  console.log(`\n${signal} reçu — arrêt en cours…`)
  if (server) {
    server.close(() => {
      console.log('🛑 HTTP server fermé.')
      mongoose.connection.close(false).then(() => {
        console.log('🗄️  Connexion Mongo fermée.')
        process.exit(0)
      })
    })
    setTimeout(() => {
      console.warn('⏳ Arrêt forcé.')
      process.exit(1)
    }, 8000).unref()
  } else {
    process.exit(0)
  }
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'))
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'))
process.on('unhandledRejection', (r) => console.error('UnhandledRejection:', r))
process.on('uncaughtException', (e) => console.error('UncaughtException:', e))
