const mongoose = require('mongoose');

// Trace des migrations de données déjà exécutées (évite de les rejouer à chaque démarrage)
const migrationSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  doneAt: { type: Date, default: Date.now },
  details: { type: Object, default: {} }
});

module.exports = mongoose.model('Migration', migrationSchema);
