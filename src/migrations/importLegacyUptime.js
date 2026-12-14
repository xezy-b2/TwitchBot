/**
 * Import du classement "temps regardé" (global) de l'ancien système (streaming.lv).
 * Les minutes sont AJOUTÉES à celles du bot, une seule fois par viewer : chaque viewer importé
 * reçoit le marqueur `legacyImported`, donc relancer l'import ne compte jamais deux fois.
 * Données : data/legacy-uptime-global.json.
 */
const path = require('path');
const UserStats = require('../models/UserStats');

function cleanEntries(entries) {
  return entries.filter((e) => e.username && Number.isFinite(e.minutes) && e.minutes > 0);
}

/** Opérations MongoDB (fonction pure) : créer la ligne si besoin, puis ajouter les minutes une seule fois. */
function buildOps(channel, entries) {
  const ch = channel.toLowerCase();
  const create = [];
  const add = [];
  for (const e of cleanEntries(entries)) {
    const username = e.username.toLowerCase();
    create.push({ updateOne: { filter: { channel: ch, username }, update: { $setOnInsert: { channel: ch, username } }, upsert: true } });
    add.push({ updateOne: { filter: { channel: ch, username, legacyImported: { $ne: true } }, update: { $inc: { allTimeMinutes: e.minutes }, $set: { legacyImported: true } } } });
  }
  return { create, add };
}

async function importLegacyUptime(channel) {
  const ch = channel.toLowerCase();
  const entries = cleanEntries(require(path.join('..', '..', 'data', 'legacy-uptime-global.json')));
  const pending = await UserStats.countDocuments({ channel: ch, legacyImported: true });
  console.log(`[Migration] Import du temps regardé : ${pending}/${entries.length} viewers déjà importés.`);
  if (pending >= entries.length) return;

  const { create, add } = buildOps(ch, entries);
  const r1 = await UserStats.bulkWrite(create, { ordered: false });
  const r2 = await UserStats.bulkWrite(add, { ordered: false });
  const total = await UserStats.countDocuments({ channel: ch, legacyImported: true });
  console.log(`[Migration] Temps regardé importé : ${r1.upsertedCount} viewers créés, ${r2.modifiedCount} mis à jour, ${total}/${entries.length} marqués.`);
  for (const e of entries.slice(0, 3)) {
    const st = await UserStats.findOne({ channel: ch, username: e.username.toLowerCase() }).lean();
    console.log(`[Migration] Contrôle ${e.username} : ancien=${e.minutes} min, en base=${st ? st.allTimeMinutes : 'absent'} min`);
  }
  console.log(`[Migration] Viewers en base pour "${ch}" : ${await UserStats.countDocuments({ channel: ch })}`);
}

module.exports = { importLegacyUptime, buildOps };
