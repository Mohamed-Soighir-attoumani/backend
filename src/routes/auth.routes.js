const express = require('express')
const router = express.Router()
const ctrl = require('../controllers/auth.controller')
const requireAuth = require('../middlewares/requireAuth')

router.post('/login', ctrl.login)
router.post('/register', ctrl.register)   // optionnel pour créer des comptes
router.get('/me', requireAuth, ctrl.me)   // vérifier un token

module.exports = router
