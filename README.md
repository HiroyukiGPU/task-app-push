# タスクアプリ：リマインダー通知の送信

タスクアプリ（https://task-app-69055.web.app）のリマインダーを、アプリを閉じていてもプッシュ通知で届けるための小さなプログラムです。
GitHub Actions が 5 分おきに `send.mjs` を動かし、Firestore の `pushSchedules` を見て、時刻になったものを Firebase Cloud Messaging で送ります。

このリポジトリにはアプリ本体のコードも鍵も入っていません。鍵は Settings → Secrets and variables → Actions の `FIREBASE_SERVICE_ACCOUNT` に入れます（サービスアカウント鍵 JSON の中身）。

手元で試す：Firestore エミュレーターを起動して `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node send.mjs`（送信はせず、送る予定だけ表示）
