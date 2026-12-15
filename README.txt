医薬品リスト v1.2.8
=====================

このフォルダーがアプリ一式です。index.html を HTTPS または localhost で開いてください。
PWAのインストールとオフライン利用には HTTPS / localhost が必要です。

v1.2.8 の変更
-------------
- 両モードで入力済みデータ件数を強調表示し、取り込み元ファイル名を表示します。
- CSV / XLSX / PDF の複数ファイルを同時に取り込みできます。
- 取り込み候補・入力済みデータはチェックボックスで選択できます。
- 使用するデータセットをファイル単位で切り替え、削除対象を複数選択して削除できます。
- 旧版に保存されていた単一の入力データは「ファイル名不明（旧版から引き継ぎ）」として移行します。
- クイズ・暗記カードの中断状態に、出題内容と進捗の概要を表示します。
- 中断データを各モードから削除できます。
- 一時中断と途中終了を別操作にし、モード選択へ戻る操作を履歴依存にしないよう修正しました。
- v1.2.7 / revision 9 の学習履歴・ブックマーク・誤答・設定の保存キーは維持しています。

revision 9 緊急復旧互換ファイル
--------------------------------
maintenance.json と maintenance.html は、古い revision 8 Service Worker が
maintenance.json を取得できない場合に起動を遮断する問題への互換ファイルです。
maintenance.json の enabled は false のままにしてください。
旧 Service Worker が残る端末の互換性のため、公開ディレクトリ直下に置いてください。

Push通知の設定
--------------
- data/config.js / data/config.local.js の OneSignal App ID 設定が必要です。
- GitHub Secrets に ONESIGNAL_APP_ID と ONESIGNAL_REST_API_KEY を設定してください。
- GitHub Pagesの公開先がリポジトリ名と異なる場合、Actions Variables に APP_URL
  （末尾 / 付きの公開URL）を設定してください。

注意
----
- .github/notify-onesignal-on-push.yml は指定された配置制約に従い .github 直下に置いています。
  GitHub Actions の標準実行場所は .github/workflows/ です。GitHub Actionsで自動実行する場合は、
  利用環境の制約が解消された段階で workflows フォルダー内へ配置してください。
- tests/ は回帰確認用として残しています。
- 外部同期は行わず、学習データはブラウザーの端末内ストレージに保存します。
