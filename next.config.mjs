/** @type {import('next').NextConfig} */
const nextConfig = {
  // Vercel Cron isteklerinin route handler'lara ulaşabilmesi için dış erişime açıktır;
  // güvenlik CRON_SECRET kontrolüyle sağlanır (bkz. app/api/cron/...).
};

export default nextConfig;
