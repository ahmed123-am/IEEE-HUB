export function getAppUrl() {
  const configured = process.env.NEXT_PUBLIC_APP_URL ?? process.env.BETTER_AUTH_URL;
  if (configured) return configured.replace(/\/+$/, "");

  const deploymentHost = process.env.VERCEL_URL;
  return deploymentHost ? `https://${deploymentHost}` : "http://localhost:3000";
}

