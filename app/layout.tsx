import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'SMC Agent — Bot de trading Smart Money Concepts',
  description: 'Dashboard de análisis SMC (BOS, CHoCH, Order Blocks, FVG, Liquidez) con agente de auto-ejecución en cuenta de simulación.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
