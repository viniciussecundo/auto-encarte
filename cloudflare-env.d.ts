declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    /** E-mails autorizados, separados por vírgula. */
    AUTHORIZED_EMAILS?: string;
    /** Gemini permanece indisponível até habilitação explícita no runtime. */
    GEMINI_ENABLED?: string;
    /** Chave configurada futuramente como secret do Worker. */
    GEMINI_API_KEY?: string;
    GEMINI_MODEL?: string;
    /** Canva permanece desativado até configuração explícita e consentimento OAuth. */
    CANVA_ENABLED?: string;
    CANVA_CLIENT_ID?: string;
    CANVA_CLIENT_SECRET?: string;
    CANVA_REDIRECT_URI?: string;
    /** Chave base64url de 32 bytes para cifrar tokens e PKCE no D1. */
    CANVA_TOKEN_ENCRYPTION_KEY?: string;
    /** Design de origem opcional para a prova de conceito. */
    CANVA_DESIGN_ID?: string;
  }
}
