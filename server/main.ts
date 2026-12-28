import path from 'node:path'
import { createApp } from './app.ts'
import { adminStatus } from './admin.ts'
import { config } from './config.ts'
import { sweep } from './game.ts'
import { sweepPool } from './pool.ts'
import { sweepChat } from './chat.ts'
import { sweepRooms } from './rooms.ts'
import { importPendingBatches } from './questions.ts'
import { importPendingEstimates } from './estimates.ts'
import { loadWordlists, sweepShares, wordlePushTick } from './wordle.ts'
import { autoRun } from './ai.ts'
import { sweepProfiles } from './erase.ts'
import { finishRestore } from './backup.ts'
import { resumeLive, sweepLive } from './live.ts'
import { missingSettings } from './privacy.ts'

finishRestore()
importPendingBatches(config.batchDir)
importPendingEstimates(path.join(config.batchDir, 'estimates'))
loadWordlists()
resumeLive()
setInterval(() => { try { sweepPool() } catch (e) { console.error('pool', e) } }, 60_000).unref()
setInterval(() => { try { wordlePushTick() } catch (e) { console.error('wordle push', e) } }, 60_000).unref()
setInterval(() => { try { sweep(); sweepRooms(); sweepProfiles(); sweepLive(); sweepShares(); sweepChat() } catch (e) { console.error('sweep', e) } }, 30 * 60_000).unref()

// KI-Auto-Lauf (nur mit ANTHROPIC_API_KEY und AI_AUTO=1 bzw. im Admin eingeschaltet): neue Fragen landen immer in der Moderation
setInterval(() => { autoRun().catch((e) => console.error('ai auto', e?.message ?? e)) }, 60 * 60_000).unref()

const miss = missingSettings()
if (miss.length) console.warn(`Datenschutz: Pflichtangaben fehlen (${miss.join(', ')}) – die Erklärung zeigt Platzhalter. Bitte als Umgebungsvariablen setzen.`)

const server = createApp()
server.listen(config.port, '0.0.0.0', () => {
  console.log(`Quissel läuft auf http://0.0.0.0:${config.port} (Admin: ${adminStatus()})`)
})
const stop = () => server.close(() => process.exit(0))
process.on('SIGTERM', stop)
process.on('SIGINT', stop)
