import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  experimental: {
    // O servidor de desenvolvimento aplica este teto a todo envio com arquivo; no padrão (1 MB)
    // ele recusava com 413 fotos que a versão publicada aceita. Cada rota tem o seu limite.
    serverActions: { bodySizeLimit: '26mb' },
  },
};

export default nextConfig;
