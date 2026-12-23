import type { NextConfig } from 'next';

/** Cabeçalhos de proteção das páginas (Fase 9). A câmera fica liberada só para o próprio site (leitor de QR). */
const SECURITY_HEADERS = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=()' },
];

const nextConfig: NextConfig = {
  // Permite validar `next build` em pasta separada sem interferir no `next dev` em execução.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  reactStrictMode: true,
  devIndicators: false,
  poweredByHeader: false,
  transpilePackages: ['@shapeiro/contracts', '@shapeiro/ui'],
  async headers() {
    return [{ source: '/:path*', headers: SECURITY_HEADERS }];
  },
  /**
   * Tela hospedada longe da API (ex.: Vercel com a API numa VPS): com `API_PROXY_TARGET`
   * (ex.: https://3-23-23-88.sslip.io), `/api/*` é repassado para lá. O navegador vê um site só,
   * então os cookies de login continuam do próprio site. Use junto com NEXT_PUBLIC_API_URL=/api/v1.
   */
  async rewrites() {
    const target = process.env.API_PROXY_TARGET?.replace(/\/+$/, '');
    return target ? [{ source: '/api/:path*', destination: `${target}/api/:path*` }] : [];
  },
};

export default nextConfig;
