export default function BrandWordmark({ className = '' }: { className?: string }) {
  return <img className={`brand-wordmark ${className}`} src={`${import.meta.env.BASE_URL}branding/demo-wordmark.svg`} width="400" height="120" alt="Patel Optics - Demo" decoding="async" />;
}
