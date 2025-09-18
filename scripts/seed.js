const path = require('path')
const dotenv = require('dotenv')
dotenv.config({ path: path.join(__dirname, '..', '.env') }) // charge backend/.env

const mongoose = require('mongoose')
const Project = require('../src/models/Project')

async function run() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/dembeni'
  if (!uri) {
    console.error('❌ MONGODB_URI manquant. Ajoute-le dans backend/.env')
    process.exit(1)
  }
  console.log('ℹ️  Connexion MongoDB…')
  await mongoose.connect(uri)

  await Project.deleteMany({})
  await Project.insertMany([
    { title: 'SécuriDem', body: 'Projet citoyen à Dembeni', status: 'En cours' },
    { title: 'Culture & Paix', body: 'Ateliers et médiations', status: 'Planifié' },
    { title: 'Jeunesse & Sport', body: 'Tournoi local', status: 'Terminé' },
  ])
  console.log('✅ Seed ok')
  await mongoose.disconnect()
}

run().catch(err => {
  console.error('❌ Seed error:', err)
  process.exit(1)
})
