declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    /** E-mails autorizados, separados por vírgula. */
    AUTHORIZED_EMAILS?: string;
  }
}
