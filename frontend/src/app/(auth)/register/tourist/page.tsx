import { AuthCardLayout } from "@/components/auth/AuthCardLayout";
import { RoleRegistrationForm } from "@/components/auth/RoleRegistrationForm";
import { Badge } from "@/components/ui/badge";

export default function TouristRegisterPage() {
  return (
    <AuthCardLayout
      maxWidth="lg"
      badge={<Badge variant="forest">Tourist Registration</Badge>}
      title="Create a Tourist Account"
      titleKn="ಪ್ರವಾಸಿ ಖಾತೆ ನೋಂದಣಿ"
      subtitle="Sign up to explore verified Karnataka local tourism stays, guides, culture, and regional cuisine."
    >
      <RoleRegistrationForm role="tourist" />
    </AuthCardLayout>
  );
}
