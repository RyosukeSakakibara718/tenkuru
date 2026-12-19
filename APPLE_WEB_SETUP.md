# Web用Appleログインの追加設定

確認時点: 2026-12-20。SupabaseのApple Providerは有効ですが、Client IDsはiOS Bundle ID `com.tenkainote.ios` のみで、OAuth Secret Keyは未設定です。iOSのログインを止めず、以下を追加します。

1. Apple DeveloperのIdentifiersで、Web用Services ID（例: `com.tenkainote.web`）を登録。Sign in with Appleを有効にし、既存iOS App IDに紐づける。
2. Web Domainに `ryosukesakakibara718.github.io`、Return URLに `https://rkqylpefkzdzrvhkutny.supabase.co/auth/v1/callback` を設定。
3. Sign in with Apple用のキーを所有者が作成・保管し、Apple / Supabaseの公式手順に従いOAuthクライアントシークレットを作る。秘密鍵をGitやチャットに貼り付けない。
4. Supabase Authentication → Providers → Appleで、Web Services IDとOAuth Secret Keyを設定。iOS Bundle IDも許可リストに保持する。Webで使うServices IDをOAuth用の先頭にする。
5. Authentication → URL ConfigurationでSite URLと許可するRedirect URLを `https://ryosukesakakibara718.github.io/tenkuru/` に設定。既存のiOS用リダイレクトは保持する。
6. `.env.local` に `VITE_APPLE_WEB_ENABLED=true` を追加して再ビルド。これは公開フラグであり、秘密鍵をVITE変数へ入れない。
7. Web上でAppleの認証を行い、iOSと同一ユーザーIDのライブラリが読めることを確認。その後、検証用ノートで保存・他端末読み込み・公開 / 非公開を確認。

OAuth Secret Keyは定期更新が必要です（Appleの上限は6か月）。所有者の運用として更新期限を管理してください。

公式手順: https://supabase.com/docs/guides/auth/social-sign-in/auth-apple

一般利用者に管理権限を与えたり、RLSを解除する必要はありません。秘密鍵の登録前に `VITE_APPLE_WEB_ENABLED` を有効にしないでください。
