import { AuthCard } from "@/components/auth-card";

export default function HomePage() {
  return <AuthCard demoEnabled={!process.env.DATABASE_URL} />;
}
