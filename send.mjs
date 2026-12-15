// リマインダーのプッシュ通知を送る。GitHub Actions が数分おきに実行する。
// 必要な環境変数：FIREBASE_SERVICE_ACCOUNT（Firebase のサービスアカウント鍵 JSON の中身）
import { cert, initializeApp } from 'firebase-admin/app'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'

const NEVER = 9_999_999_999_999
/** これより古い（送り損ねた）ものは送らない */
const STALE = 60 * 60 * 1000
const APP_URL = process.env.APP_URL || 'https://task-app-69055.web.app'

const raw = process.env.FIREBASE_SERVICE_ACCOUNT
if (process.env.FIRESTORE_EMULATOR_HOST) {
  // 手元のエミュレーターで試すとき（送信は行わない）
  initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'task-app-69055' })
} else if (!raw) {
  console.error('FIREBASE_SERVICE_ACCOUNT が設定されていません')
  process.exit(1)
} else {
  initializeApp({ credential: cert(JSON.parse(raw)) })
}
const DRY = Boolean(process.env.FIRESTORE_EMULATOR_HOST)
const db = getFirestore()
const fcm = getMessaging()

const now = Date.now()
// 送る時刻が来ているユーザーだけ読む（読み取り回数の節約）
const due = await db.collection('pushSchedules').where('nextAt', '<=', now).get()
let sent = 0

for (const snap of due.docs) {
  const d = snap.data()
  const tokens = d.tokens ?? []
  const sentUntil = d.sentUntil ?? 0
  const entries = (d.entries ?? []).filter((e) => e.at > sentUntil && e.at <= now && now - e.at < STALE)
  const bad = new Set()
  if (d.enabled !== false && tokens.length) {
    for (const e of entries) {
      if (DRY) {
        console.log('[試し] 送る予定:', e.title, '/', e.body, '→', tokens.length, '台')
        continue
      }
      const res = await fcm.sendEachForMulticast({
        tokens,
        data: { title: String(e.title), body: String(e.body), url: '/#/today', tag: `${e.title}|${e.at}` },
        webpush: { headers: { Urgency: 'high', TTL: '3600' }, fcmOptions: { link: `${APP_URL}/#/today` } },
      })
      res.responses.forEach((r, i) => {
        if (r.success) sent++
        const code = r.error?.code ?? ''
        if (code.includes('registration-token-not-registered') || code.includes('invalid-argument')) bad.add(tokens[i])
        else if (r.error) console.warn('送信エラー', code)
      })
    }
  }
  const next = (d.entries ?? []).find((e) => e.at > now)?.at ?? NEVER
  await snap.ref.update({
    sentUntil: now,
    nextAt: next,
    ...(bad.size ? { tokens: FieldValue.arrayRemove(...bad) } : {}),
  })
}
console.log(`対象 ${due.size} 人・送信 ${sent} 件`)
