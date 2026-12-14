/**
 * Import unique du classement "temps regardé" (global) de l'ancien système (streaming.lv)
 * dans les stats du bot : les minutes sont AJOUTÉES à celles déjà enregistrées par le bot.
 * Les données viennent de data/legacy-uptime-global.json. Exécuté une seule fois (trace en base).
 */
const path = require('path');
const UserStats = require('../models/UserStats');
const Migration = require('../models/Migration');

const MIGRATION_NAME = 'legacy-uptime-global-2026-12';

/** Construit les opérations MongoDB (une par viewer). Fonction pure, testable sans base. */
function buildOps(channel, entries) {
  return entries
    .filter((e) => e.username && Number.isFinite(e.minutes) && e.minutes > 0)
    .map((e) => ({
      updateOne: {
        filter: { channel: channel.toLowerCase(), username: e.username.toLowerCase() },
        update: { $inc: { allTimeMinutes: e.minutes } },
        upsert: true,
        setDefaultsOnInsert: true
      }
    }));
}

async function importLegacyUptime(channel) {
  console.log('[Migration] Vérification de l\'import du temps regardé…');
  const done = await Migration.findOne({ name: MIGRATION_NAME });
  if (done) {
    console.log(`[Migration] Temps regardé déjà importé le ${done.createdAt ? new Date(done.createdAt).toLocaleString('fr-FR') : '?'} : rien à faire.`);
    console.log('[Migration] Détails enregistrés :', JSON.stringify(done.details || {}));
    const entries = require(path.join('..', '..', 'data', 'legacy-uptime-global.json'));
    for (const e of entries.slice(0, 3)) {
      const st = await UserStats.findOne({ channel: channel.toLowerCase(), username: e.username.toLowerCase() }).lean();
      console.log(`[Migration] Contrôle ${e.username} : ancien=${e.minutes} min, en base=${st ? st.allTimeMinutes : 'absent'} min`);
    }
    console.log(`[Migration] Viewers en base pour "${channel.toLowerCase()}" : ${await UserStats.countDocuments({ channel: channel.toLowerCase() })}`);
    return;
  }

  const entries = require(path.join('..', '..', 'data', 'legacy-uptime-global.json'));
  const ops = buildOps(channel, entries);
  if (!ops.length) { console.log('[Migration] Aucune donnée à importer.'); return; }

  const res = await UserStats.bulkWrite(ops, { ordered: false });
  const totalMinutes = entries.reduce((sum, e) => sum + e.minutes, 0);
  await Migration.create({
    name: MIGRATION_NAME,
    details: { viewers: ops.length, totalMinutes, matched: res.matchedCount, created: res.upsertedCount }
  });
  console.log(`[Migration] Temps regardé importé : ${ops.length} viewers (${res.matchedCount} existants mis à jour, ${res.upsertedCount} créés), ${Math.round(totalMinutes / 60)} h au total.`);
}

module.exports = { importLegacyUptime, buildOps };
