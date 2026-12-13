/*
 * みんなの生成AI 教材アプリ — 設定
 * ------------------------------------------------------------
 * supabaseUrl / supabaseAnonKey を入れると「本番モード」になり、
 * 生徒のタブレットの回答が先生の画面に集まります（設定手順は README.md）。
 * 空のままだと「体験モード」（このブラウザの中だけで動作）です。
 * ※ anon キーは公開して問題ない種類のキーです。service_role キーは絶対に入れないでください。
 */
window.AIBO_APP_CONFIG = {
  supabaseUrl: '',
  supabaseAnonKey: '',
  // LP（教師ID発行の案内ページ）
  lpUrl: '../landing.html',
  contactName: 'JTB教育事業部',
  // Gemini API の初期モデル（接続テストで、学校のキーで使えるモデルから選び直せます）
  gemini: { textModel: 'gemini-3.5-flash', imageModel: 'gemini-3.1-flash-image' }
};
