// Declaraciones mínimas de Google Identity Services (token client).
declare namespace google.accounts.oauth2 {
  interface TokenResponse {
    access_token: string
    expires_in: number | string
    error?: string
    error_description?: string
  }
  interface ClientConfigError {
    type: 'popup_failed_to_open' | 'popup_closed' | 'unknown'
    message: string
  }
  interface TokenClientConfig {
    client_id: string
    scope: string
    callback: (resp: TokenResponse) => void
    error_callback?: (err: ClientConfigError) => void
    prompt?: string
  }
  interface TokenClient {
    requestAccessToken(overrides?: { prompt?: string }): void
  }
  function initTokenClient(config: TokenClientConfig): TokenClient
  function revoke(token: string, done: () => void): void
}

interface Window {
  google?: { accounts?: { oauth2?: unknown } }
}

interface ImportMetaEnv {
  readonly VITE_GOOGLE_CLIENT_ID?: string
}
